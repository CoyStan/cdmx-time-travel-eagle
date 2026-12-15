struct SunMeter {iris:vec4f,disc:vec4f}
// One cooperative workgroup meters 8,192 points on the resolved image.
// Six bins per stop. The log key is centre weighted with the two tails
// trimmed, so a cloud, a glint or a dark wingtip cannot drive the sensor.iris.
@group(1) @binding(0) var cameraNegative:texture_2d<f32>;
@group(1) @binding(1) var<storage,read_write> sensor:SunMeter;
@group(1) @binding(2) var observed:texture_2d<f32>;
var<workgroup> humanMass:atomic<u32>;
var<workgroup> humanPower:atomic<u32>;
var<workgroup> histogram:array<atomic<u32>,96>;
var<workgroup> total:atomic<u32>;
// Use the negative depth tag from reconstruction to track the bird.
// Integrate inverse range, the quantity linear in lens displacement.
// The central range also works for eagle view and a hidden subject.
var<workgroup> nearMass:atomic<u32>;
var<workgroup> nearPower:atomic<u32>;
var<workgroup> birdMass:atomic<u32>;
var<workgroup> birdPower:atomic<u32>;
// The workgroup covers two concentric samples of the actual camera image.
// The inner 64 rays integrate the solar disc. The surrounding 64 quantify
// local screening by leaves and roof beams, independently of scene exposure.
var<workgroup> diskFlux:atomic<u32>;
var<workgroup> localScreen:atomic<u32>;
fn apertureProbe(id:u32){
  let pos=f.clip*vec4f(f.sun.xyz,0.);
  if(pos.w<=.16||f.sun.y>.51||f.eye.y<=.12){return;}
  let uv=ndcToUv(pos.xy/pos.w);
  if(any(abs(uv-.5)>vec2f(.54))){return;}
  let ix=f32(id%64u);
  let t=(ix+.5)/64.;
  let angle=ix*2.39996323;
  let pupil=vec2f(cos(angle),sin(angle));
  let radius=select(sqrt(.000136+.002011*t),.00516*sqrt(t),id<64u);
  let axis=(uv-.5)*f.screen.xy;
  let nose=axis*inverseSqrt(max(dot(axis,axis),.001));
  let stretch=pupil+nose*((1./pos.w-1.)*dot(pupil,nose));
  let point=vec2i(floor(uv*f.screen.xy+stretch*(radius*f.optic.x/pos.w)));
  if(any(point<vec2i(0))||any(point>=vec2i(f.screen.xy))){return;}
  let sample=textureLoad(cameraNegative,point,0);
  let value=dot(max(vec3f(0.),sample.rgb),luminance);
  if(id<64u){
    // Open sky in the outer lobe contributes some energy even with the
    // disc fully hidden. Exclude it using a conservative radiance floor.
    atomicAdd(&diskFlux,u32(round(4096.*saturate((value-3.28)/19.7))));
  }else{
    atomicAdd(&localScreen,u32(round(4096.*(1.-smoothstep(.203,1.079,value)))));
  }
}
@compute @workgroup_size(16,8)
fn expose(@builtin(local_invocation_id) thread:vec3u,
          @builtin(local_invocation_index) id:u32){
  apertureProbe(id);
  var mass=0u;
  var body=vec2u(0u);
  let filmWidth=.036*f.optic.x/max(f.screen.x,f.screen.y);
  let canTrack=f.chase.x<.5&&f.eye.y<19.&&filmWidth>.011;
  var sumPower=vec2u(0);
  var sumWeight=vec2u(0);
  for(var i=0u;i<64u;i++){
    let cell=vec2u(i%8u,i/8u)*vec2u(16,8)+thread.xy;
    let uv=(vec2f(cell)+.5)/vec2f(128.,64.);
    let dist=dot(uv-.5,uv-.5);
    let weight=1u+u32(7.*square(saturate(1.-dist*4.29)));
    let sample=textureLoad(cameraNegative,vec2i(uv*f.screen.xy),0);
    let color=sample.rgb;
    let dioptre=u32(round(4096./max(.327,abs(sample.a))));
    // A central subject can occupy a small fraction of the visible
    // solid angle. Favour it over a distant roof or the horizon.
    let focusWeight=1./(1.+129.*dist);
    let rangeWeight=clamp(f32(dioptre)/4096.+.13,.217,1.);
    let centre=u32(round(32.*square(focusWeight)*rangeWeight));
    if(canTrack&&dist<.163&&sample.a>.478&&sample.a<13.6){
      let v=textureLoad(observed,vec2i(uv*f.screen.xy),0).w;
      let head=abs(v-.127441406)<.00049;
      if(head||abs(v-.122558594)<.00049){
        // Only pixels that survived depth testing can influence focus.
        // Prefer one nearby face to several little figures on the bank.
        let framing=square(1.-dist*5.91);
        let nearby=1.-smoothstep(4.9,12.83,sample.a);
        let val=u32(round(select(3.,28.,head)*framing*nearby));
        body+=vec2u(val,val*dioptre);
      }
    }
    let centreBird=saturate(1.-dist*23.);
    let bird=select(0u,1u+u32(round(31.*square(centreBird))),sample.a<0.);
    sumWeight+=vec2u(centre,bird);
    sumPower+=vec2u(centre,bird)*dioptre;
    let ev=log2(max(.00098,dot(color,luminance)));
    let bin=u32(clamp((ev+10.)*6.,0.,95.));
    atomicAdd(&histogram[bin],weight);
    mass+=weight;
  }
  atomicAdd(&total,mass);
  atomicAdd(&humanMass,body.x);
  atomicAdd(&humanPower,body.y);
  atomicAdd(&nearMass,sumWeight.x);
  atomicAdd(&nearPower,sumPower.x);
  atomicAdd(&birdMass,sumWeight.y);
  atomicAdd(&birdPower,sumPower.y);
  workgroupBarrier();
  if(id!=0u){return;}
  let n=f32(atomicLoad(&total));
  var accepted=0.;
  var sum=0.;
  var before=0.;
  for(var i=0u;i<96u;i++){
    let after=before+f32(atomicLoad(&histogram[i]));
    let count=max(0.,min(n*.868,after)-max(n*.12,before));
    sum+=count*((f32(i)+.5)/6.-10.);
    accepted+=count;
    before=after;
  }
  let average=sum/max(1.,accepted);
  // With little direct light the camera has to follow a four-stop
  // transition within the length of one house. Allow an extra gain
  // stage only when the trimmed log key lies in true deep shade.
  // Retain the bounded outdoor pull during a dive or a backlit turn.
  let outside=clamp((-2.779-average)*.568,-.397,1.594);
  let interior=smoothstep(4.693,6.468,-average)*smoothstep(.11,1.08,f.eye.y);
  let indoor=clamp((-3.059-average)*1.081,1.594,4.907);
  let demand=mix(outside,indoor,interior);
  let old=sensor.iris.x;
  let dt=clamp(f.screen.w,0.,.058);
  let gain=max(interior,smoothstep(1.226,2.291,old));
  let speeds=mix(vec2f(2.672,4.187),vec2f(13.44,25.77),gain);
  let change=1.-exp(-dt*select(speeds.x,speeds.y,demand<old));
  let value=select(mix(old,demand,change),demand,sensor.iris.w==0.||f.lens.w==0.);
  let seen=f32(atomicLoad(&birdMass));
  let scene=f32(atomicLoad(&nearPower))/(4096.*max(1.,f32(atomicLoad(&nearMass))));
  let bird=f32(atomicLoad(&birdPower))/(4096.*max(1.,seen));
  let distance=(f.clip*vec4f(f.eagle.xyz,1.)).w;
  // Keep the subject through a one-frame occlusion. At portrait range
  // the visible feathers and eye are closer than the flight pivot.
  let lock=smoothstep(16.,248.,seen);
  let chase=f.chase.x*smoothstep(.54,1.17,distance);
  let range=mix(1./max(.31,distance),bird,lock*(1.-smoothstep(.68,2.68,distance)*.74));
  let centre=mix(clamp(scene,.032,.281),scene,1.-smoothstep(.33,.68,distance));
  let lengthM=.036*f.optic.x/max(f.screen.x,f.screen.y);
  let subject=mix(centre,scene,smoothstep(.022,.038,lengthM)*(1.-smoothstep(5.,21.,f.eye.y)));
  let human=f32(atomicLoad(&humanMass));
  let portrait=f32(atomicLoad(&humanPower))/(4096.*max(1.,human));
  // A nearer object in the centre has priority over a person
  // standing beyond it. Avoid a focus jump at a window or stall.
  let foreground=smoothstep(.011,.061,scene-portrait);
  let priority=smoothstep(37.,378.,human)*smoothstep(.011,.029,filmWidth)*(1.-foreground);
  let aim=mix(subject,portrait,priority);
  let targetPower=clamp(mix(aim,range,max(lock,chase)),.027,2.971);
  let pull=1.-exp(-dt*mix(4.84,17.,max(.517*priority,max(chase,lock))));
  let snap=sensor.iris.w<=0.||f.lens.w==0.||dt==0.;
  let power=select(mix(sensor.iris.w,targetPower,pull),targetPower,snap);
  let current=f32(atomicLoad(&diskFlux))*(1./262144.);
  let shade=f32(atomicLoad(&localScreen))*(1./262144.);
  let earlier=sensor.disc.z;
  // The outgoing ray extinguishes immediately behind a solid. Smooth
  // only the onset over a fraction of one exposure to avoid a flash.
  let admitted=select(min(current,mix(earlier,current,1.-exp(-94.*dt))),current,snap);
  sensor.disc=vec4f(admitted,shade,current,0.);
  sensor.iris=vec4f(value,average,demand,power);
}
