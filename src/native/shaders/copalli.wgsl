// Cook fires and copal. The bounds are projected in the vertex stage,
// but there is no flat image in the plume. The visible length of a ray
// changes continuously when it crosses a wall or the plume itself.
@group(1) @binding(2) var billows:texture_3d<f32>;
@group(1) @binding(3) var eddyFilter:sampler;

// The fire phase occupies less than 64 units in the source record.
// The remaining bits identify incense, domestic wood, an oven or a
// tall stack. Dense exhaust absorbs blue light, unlike boiling water.
fn exhaustMass(family:f32,phase:f32)->f32{
  let kind=select(.237,.573,family>=2.);
  let maxLoad=select(kind,.914,family>=3.);
  let draw=.5+.5*sin(.179+phase*3.481);
  return (.28+.72*smoothstep(.167,.951,draw))*maxLoad;
}
fn smokeAxis(kick:vec2f,wind:vec2f,height:f32,rise:f32)->vec2f{
  return kick*(1.-exp(-5.7*height))+wind*height*(.489+.511*height/rise);
}
fn plumeBounds(p:Particle,corner:vec2f)->Air{
  var out:Air;
  out.h=vec4f(-2.,-2.,0.,1.);
  let d=length(f.eye.xyz-p.p.xyz);
  let far=mix(404.,809.,smoothstep(.493,.871,p.style.x));
  if(d>far){return out;}
  let seed=p.style.z%64.;
  let t=f.eye.w;
  let heat=p.p.w;
  let rise=p.v.y;
  let kick=p.v.xz;
  let phase=t*.29-dot(p.p.xz,vec2f(.071,.049));
  let drift=vec2f(.84,.518)+vec2f(.073*sin(phase),.134*cos(.57*phase+seed*.39));
  let wind=drift*p.v.w;
  let scale=p.style.x;
  let project=2.*f.optic.x/f.screen.xy;
  var lower=vec2f(2.);
  var upper=vec2f(-2.);
  var frontZ=f.optic.z;
  var backZ=0.;
  // Bound the accelerated arc in two pieces. Half-way between a pair
  // of points the departure from a chord is at most |wind| * H / 31.
  for(var j=0u;j<4u;j++){
    let height=array<f32,4>(0.,min(.627,.126*rise),.483*rise,rise)[j];
    let axis=smokeAxis(kick,wind,height,rise);
    let delta=vec3f(axis.x,height,axis.y);
    let c=f.clip*vec4f(p.p.xyz+delta,1.);
    let w=.866*scale+.353*height+.057*rise*length(wind)+.384*length(kick);
    backZ=max(backZ,c.w+w);
    let near=max(f.optic.y,c.w-w);
    frontZ=min(frontZ,near);
    let farZ=max(near,c.w+w);
    let left=c.xy-w*project;
    let right=c.xy+w*project;
    lower=min(lower,min(left/near,left/farZ));
    upper=max(upper,max(right/near,right/farZ));
  }
  upper=min(upper,vec2f(1.));
  lower=max(lower,vec2f(-1.));
  if(backZ<=f.optic.y||any(upper<=lower)){return out;}
  let depth=f.optic.y*(f.optic.z-frontZ)/(frontZ*(f.optic.z-f.optic.y));
  out.h=vec4f(mix(lower,upper,corner*.5+.5),saturate(depth),1.);
  out.uv=kick;
  out.p=p.p.xyz;
  out.prior=vec4f(wind,rise,heat);
  out.style=vec4f(scale,p.style.y*(1.-smoothstep(far*.714,far,d)),p.style.z,1.);
  return out;
}

fn vortex(p:vec3f)->vec4f{
  return textureSampleLevel(billows,eddyFilter,p/64.,0.)-.5;
}
fn smokeLight(p:vec3f)->f32{
  let center=vec4f(p,1.);
  let near=(f.shadow[2]*center).xyz;
  let middle=(f.shadow[1]*center).xyz;
  let far=(f.shadow[0]*center).xyz;
  var value=1.;
  if(coverageWeight(far)>.0){
    value=textureSampleCompareLevel(fixedSun,lightFilter,ndcToUv(far.xy),0,far.z);
  }
  let weight=coverageWeight(middle);
  if(weight>0.){value=mix(value,visibility(midSun,middle,1.32),weight);}
  let close=coverageWeight(near);
  if(close>0.){value=mix(value,visibility(closeSun,near,2.19),close);}
  return value*sunThroughCloud(p);
}

// Rest coordinates of a parcel of smoke. The launch direction is set
// by the wall opening. Faster rising smoke remains near the centre. The
// offset bends as the plume entrains air, broadens and loses buoyancy.
fn parcel(radial:vec2f,h:f32,width:f32,rise:f32,rate:f32,seed:f32,t:f32,detail:f32)->vec2f{
  let lag=(1.+.48*h/rise)*h/rate;
  let age=lag-t;
  let drift=vec3f(radial.x*.86,age*.681,radial.y*.86);
  let wave=vortex(drift+seed);
  let pulse=vortex(vec3f(age*.896,seed*.26,t*.106)).xy;
  let flow=vec2f(sin(age*1.91+seed),cos(age*2.14-seed))*.319+wave.xz*1.09+pulse*.357;
  let center=radial-flow*width;
  let radius=length(center)/width;
  if(radius>1.586){return vec2f(0.);}
  // A roll near the head of each thermal displaces the core vertically
  // and pushes cooler wisps back down on the outside. Scale the smaller
  // vortices with the entrained column, keeping them fine near the stove.
  let vortexScale=1./(.287+width*.786);
  let cycle=sin(3.36*age+seed+wave.z*3.95);
  let local=spin(center,age*.371+t*.201+wave.x*1.488)*vortexScale;
  let v=age*.78+(.222*cycle-.34)*radius+.614*wave.w;
  let domain=vec3f(local.x,v,local.y);
  let turn=vortex(domain*1.866+wave.xyz*1.16+seed*.469);
  let small=vortex(domain.zyx*4.824+turn.yxw*1.218+wave.wxy+t*.123);
  var fibre=0.;
  if(detail>.01){
    let a=vortex(domain*9.21+small.xyz*.89+turn.wzy*1.031);
    let b=vortex(domain.yxz*18.15+small.ywx+turn.zxy+a.xzy*.886);
    fibre=(a.x*.333+b.w*.167)*detail;
  }
  let roll=radius+turn.x*.671+small.y*.309+fibre*.671;
  let body=1.-smoothstep(.074,.915,roll);
  let lace=1.-smoothstep(.018,.354,abs(roll-.804-.167*cycle));
  let c=wave.y*.627+wave.w*.271+turn.z*.724+small.x*mix(.098,.416,detail)+fibre;
  let cloud=smoothstep(-.036,.328,c);
  let mask=body+lace*.563;
  let density=mask*(.097+2.77*cloud)*(.893+.392*pulse.x);
  return vec2f(density,density*saturate(.582+.625*turn.y+.516*small.w+.361*wave.x));
}

fn incense(v:Air)->Mist{
  let uv=v.h.xy/f.screen.xy;
  let limit=textureLoad(front,vec2i(v.h.xy),0);
  let dir=unit(projectBack(uv,0.)-f.eye.xyz);
  let eye=f.eye.xyz-v.p;
  let scene=distance(projectBack(uv,limit),f.eye.xyz);
  let wind=v.prior.xy;
  let rise=v.prior.z;
  let rate=v.prior.w;
  let kick=v.uv;
  let k=v.style.x;
  let seed=v.style.z%64.;
  let family=floor(v.style.z/64.);
  let sootLoad=exhaustMass(family,seed);
  let t=f.eye.w;
  let d=length(eye);
  let detail=1.-smoothstep(23.,73.,d);
  let jitter=fract(ig(floor(v.h.xy))+.61803399*(f.sun.w%16.));
  let fire=select(1.,0.,family>=1.);
  let root=k*mix(.394,.241,fire);
  // Clip in a sheared space for each of three portions of the axis.
  // This keeps the step size proportional to the local width, including
  // sight lines along the plume and the narrow opening under an eave.
  let invY=select(-1.,1.,dir.y>=0.)/max(.000001,abs(dir.y));
  var start=0.;
  var tau=0.;
  var densityDepth=0.;
  var side=0.;
  for(var i=0u;i<3u;i++){
    let end=array<f32,3>(min(.627,.126*rise),.483*rise,rise)[i];
    let heights=(vec2f(start,end)-eye.y)*invY;
    let bottom=start;
    start=end;
    var near=max(0.,min(heights.x,heights.y));
    var far=min(scene,max(heights.x,heights.y));
    if(far<=near){continue;}
    let base=smokeAxis(kick,wind,bottom,rise);
    let cap=smokeAxis(kick,wind,end,rise);
    let delta=end-bottom;
    let slope=(cap-base)/delta;
    let radius=.174*end+root;
    let pad=.136*delta*delta/rise*length(wind)+select(.037,.414,i==0u)*length(kick);
    let width=radius*2.096+pad;
    let q=eye.xz-base-slope*(eye.y-bottom);
    let travel=dir.xz-slope*dir.y;
    let inv=select(vec2f(-1.),vec2f(1.),travel>=vec2f(0.))/max(vec2f(.000001),abs(travel));
    let a=(-width-q)*inv;
    let b=(width-q)*inv;
    let lo=min(a,b);
    let hi=max(a,b);
    near=max(near,max(lo.x,lo.y));
    far=min(far,min(hi.x,hi.y));
    if(far<=near){continue;}
    let maxSteps=mix(7.,26.,detail);
    let n=u32(ceil(clamp((far-near)*mix(2.079,7.147,detail)/radius,2.,maxSteps)));
    let step=(far-near)/f32(n);
    for(var j=0u;j<n;j++){
      let samplePhase=fract(jitter+.41421356*f32(j));
      let w=near+step*(f32(j)+.301+.398*samplePhase);
      let pos=eye+dir*w;
      let h=max(0.,pos.y);
      let u=h/rise;
      let offset=pos.xz-smokeAxis(kick,wind,h,rise);
      let span=root+.162*h;
      if(dot(offset,offset)>square(span*2.112)){continue;}
      let cloud=parcel(offset,h,span,rise,rate,seed,t,detail);
      let startH=k*mix(.068,.59,fire);
      let nozzle=smoothstep(startH,startH+k*.398,h);
      let fade=(1.-smoothstep(.207,1.,u))*nozzle;
      let mass=step*fade/(.256+span*1.387);
      tau+=cloud.x*mass;
      side+=cloud.y*mass;
      densityDepth+=w*cloud.x*mass;
    }
  }
  if(tau<.001){discard;}
  let center=f.eye.xyz+dir*(densityDepth/tau);
  let h=max(0.,center.y-v.p.y);
  let dt=f.screen.w;
  let u=h/rise;
  let speed=rate/(1.+u*.96);
  let lateral=wind*(.489+1.022*u)+5.7*kick*exp(-5.7*h);
  let old=center-vec3f(lateral.x,1.,lateral.y)*(speed*dt);
  let previous=f.previous*vec4f(old,1.);
  let motion=ndcToUv(previous.xy/max(.00001,previous.w))-uv;
  let light=smokeLight(center);
  let mu=dot(dir,f.sun.xyz);
  let aureole=.31/pow(max(.118,1.402-1.26*mu),1.43);
  let glint=side/tau;
  let phase=.042+.104*aureole+.03*mu*mu;
  let occluded=exp(-tau*.143);
  let diffuse=vec3f(.193,.254,.332)*(.7+.317*glint);
  let direct=sunColor()*phase*light*(.874+.352*glint);
  let ember=fire*vec3f(.672,.236,.056)*exp(-1.977*h/k);
  let back=pow(saturate(mu),7.);
  let albedo=vec3f(1.)-sootLoad*vec3f(.809,.853,.914);
  let primary=direct*mix(albedo,vec3f(.974,.89,.761),.54*back);
  let scatter=(diffuse*albedo+primary)*(.417+.573*occluded)+ember;
  let color=throughAir(scatter,uv,densityDepth/tau);
  let opacity=1.-exp(-tau*v.style.y*(.728+.364*sootLoad));
  if(opacity<.002){discard;}
  // Thin smoke crossing a moving wing must not reset its feather ID
  // or pull the history depth off an otherwise solid foreground edge.
  let weight=.487*smoothstep(.145,.613,opacity);
  let blend=select(min(weight,.049),weight,weight>.075);
  return Mist(vec4f(color,opacity),vec4f(motion,previous.w,blend));
}
