struct SunMeter {iris:vec4f,disc:vec4f}
@group(1) @binding(9) var calibration:texture_3d<f32>;
// Measurements of a synthetic spectrum in the reference camera. The
// centres of the 40 cells span sixteen stops of scene-linear radiance.
// Texture interpolation occurs in log-exposure space on all three axes.
fn recordedLight(light:vec3f)->vec3f{
  let shift=vec3f(1./1024.);
  let p=saturate((log2(light+shift)+10.)/16.);
  return textureSampleLevel(calibration,smoothTex,(39.*p+.5)/40.,0.).rgb;
}
@group(1) @binding(0) var linearFrame:texture_2d<f32>;
@group(1) @binding(1) var velocity:texture_2d<f32>;
@group(1) @binding(2) var smoothTex:sampler;
@group(1) @binding(3) var<storage,read> sensor:SunMeter;
@group(1) @binding(4) var tight:texture_2d<f32>;
@group(1) @binding(5) var mediumWide:texture_2d<f32>;
@group(1) @binding(6) var wide:texture_2d<f32>;
@group(1) @binding(7) var broad:texture_2d<f32>;
@group(1) @binding(8) var surfaceLevel:texture_3d<f32>;
// Adhesion at a moving contact line leaves a meniscus, then rivulets,
// then a few decaying lenses on the outside of the glass. Sample the
// real linear image behind them before veiling glare and exposure.
fn dropletImage(uv:vec2f,slant:vec2f,blur:f32)->vec3f{
  let shift=vec2f(f.screen.y/f.screen.x,1.)*slant;
  let at=clamp(uv+shift,vec2f(.0001),vec2f(.9999));
  let q=vec2f(.674,.738)*blur;
  let c=textureSampleLevel(linearFrame,smoothTex,at,0.).rgb;
  let r=textureSampleLevel(linearFrame,smoothTex,at+q+shift*.026,0.).rgb;
  let b=textureSampleLevel(linearFrame,smoothTex,at-q-shift*.026,0.).rgb;
  let diffuse=textureSampleLevel(tight,smoothTex,at,0.).rgb;
  return mix((c*2.+r+b+vec3f(r.r,c.g,b.b))*.2,diffuse,saturate(blur*142.));
}
// The height of a moving film and its two partial derivatives. Carry
// the slope through the same interpolation as the surface so its lens
// can reverse a reflection as a bead draws down into a thread.
fn wetSlope(p:vec2f)->vec3f{
  let i=floor(p);
  let k=fract(p);
  let u=k*k*(3.-2.*k);
  let du=6.*k*(1.-k);
  let a=hash(i);let b=hash(i+vec2f(1.,0.));
  let c=hash(i+vec2f(0.,1.));let d=hash(i+1.);
  let x=mix(a,b,u.x);let y=mix(c,d,u.x);
  return vec3f(mix(x,y,u.y),du*vec2f(mix(b-a,d-c,u.y),y-x));
}
// A pin line holds the trailing end of a drop while its centre falls.
// The compressed upper meniscus casts a thin shadow. The bright caustic
// at the foot samples the sky and scene above that particular drop.
fn filmBead(p:vec2f,scale:f32,age:f32)->vec4f{
  // Stagger paths across and down the glass. Variable slip speed
  // lets larger beads drag past pinning sites on their neighbours.
  let x=p.x*scale+.093*p.y;
  let slip=hash(vec2f(floor(x)+23.,23.41*scale));
  let grid=vec2f(x,p.y*scale-slip*(.927+.367*age*age*scale));
  let cell=floor(grid);
  let seed=hash(cell+47.);
  let place=vec2f(hash(cell.yx-67.),hash(cell-48.));
  let point=fract(grid)-.5-vec2f(.486,.358)*(place-.5);
  let size=hash(cell.yx+131.);
  let radius=(.044+.127*size*size)*max(.16,1.-age*(.41+.623*seed));
  let q=point/radius;
  let shear=(place.x-.5)*.35;
  let tip=saturate(-q.y);
  let belly=vec2f(q.x*(1.+tip*tip*.52)+q.y*(shear+.084*tip),q.y*(.863-.224*size+.193*age));
  let d=dot(belly,belly);
  let rim=smoothstep(.044,.858,d);
  let cover=(1.-smoothstep(.194,1.186,d))*smoothstep(.325+.718*age,.617+.784*age,seed);
  let lens=-belly*(.39+.61*rim)*cover;
  return vec4f(lens,cover,rim*cover*belly.y);
}
// Wet the housing only where the ballistic spray crosses the moving eye.
// Pinned beads drift slowly under gravity and the slipstream. The local
// light is sampled from the *current* untonemapped image under each one.
fn straysOnGlass(uv:vec2f,source:vec3f)->vec3f{
  let age=f.embers.y;
  let amount=f.embers.z;
  let t=min(age,.59);
  let fade=(1.-smoothstep(.148,.567,t))*smoothstep(-.006,.039,t);
  let aspect=f.screen.x/f.screen.y;
  let centre=(uv-.5)*vec2f(aspect,1.);
  let towardEdge=smoothstep(.037,.486,length(centre));
  let seed=f.embers.w;
  let up=f.clip*vec4f(0.,1.,0.,0.);
  let fall=unit(vec3f(-up.x*aspect,.141+up.y,.023)).xy;
  let q=centre*(1.-.109*t)+vec2f(.413*cos(seed),.473*sin(seed))-.179*t*t*fall;
  let coarse=filmBead(q,5.38,t*.91);
  let mist=filmBead(q*1.037+vec2f(.379,.229),13.17,t*1.15);
  let beads=coarse+.826*mist;
  let cover=saturate(beads.z)*fade*amount*(.138+.751*towardEdge);
  if(cover<.002){return source;}
  let shift=.104*beads.xy;
  let spot=dropletImage(uv,shift,.0028+.0094*beads.z);
  let sunward=textureSampleLevel(mediumWide,smoothTex,uv-.107*fall+shift*.91,0.).rgb;
  let edge=length(beads.xy);
  let glow=.071+max(0.,.49*beads.w)+.107*edge;
  let light=spot*(.918-.187*edge)+glow*sunward;
  return mix(source,light,cover);
}
fn onGlass(uv:vec2f,source:vec3f)->vec3f{
  let ray=unit(projectBack(uv,.013)-f.eye.xyz);
  let height=portDistance(surfaceLevel,smoothTex,ray);
  let abeam=1.-smoothstep(.0,.0185,abs(height));
  var result=source;
  if(abeam>.001){
    // The contact is fixed to the local wave on the curved housing.
    // Collimate the glint along it and turn the refraction at its lip.
    let q=(f.focus.xyz+PORT_RADIUS*ray).xz;
    // On a bank the lens normal follows the surface, not the rows
    // of the display. The broad slope gives the contact line its
    // orientation. Smaller ripples change the width of the reflection.
    let scale=vec2f(f.screen.y/f.screen.x,1.);
    let x=unit(projectBack(uv+vec2f(.009*scale.x,0.),.013)-f.eye.xyz);
    let y=unit(projectBack(uv+vec2f(.0,.009),.013)-f.eye.xyz);
    let gradient=vec2f(portDistance(surfaceLevel,smoothTex,x),portDistance(surfaceLevel,smoothTex,y))-height;
    let down=unit(vec3f(-gradient,.00017)).xy;
    let side=vec2f(down.y,-down.x);
    let p=vec2f(.817*q.x-.577*q.y,.577*q.x+.817*q.y);
    let curl=wetSlope(p*vec2f(43.7,58.13));
    let ripple=wetSlope((p+.00137*curl.yz)*vec2f(139.,103.));
    let crest=height+.00136*(curl.x-.5)+.00057*(ripple.x-.5);
    let rim=.0061+.0031*curl.x;
    let bend=crest/sqrt(crest*crest+rim*rim);
    let slant=abeam*(down*(.037*bend+.0041*curl.z+.0016*ripple.z)+side*(.003*curl.y+.002*ripple.y));
    let streak=dropletImage(uv,slant,.00211+.00373*abeam);
    let wideRay=textureSampleLevel(mediumWide,smoothTex,uv+.692*scale*slant,0.).rgb;
    let gleam=textureSampleLevel(mediumWide,smoothTex,uv-scale*down*(.048+.016*curl.x),0.).rgb;
    let line=exp2(-square((crest+.0022)/(.00147+.00126*curl.x)));
    let peel=smoothstep(-.0017,.0067,-crest);
    let focus=saturate(.493+.21*curl.y+.278*ripple.z+.392*curl.x);
    let water=mix(streak,wideRay,.331+.211*peel)*(.817+.07*bend)+gleam*(.077+(.142+.263*focus)*line);
    result=mix(source,water,abeam);
  }
  if(height<-.018||!(f.dive.w>0.||(f.chase.w>0.&&f.dive.x>.61))){return result;}
  // Anchor the seed to the actual release time. Before the exit event
  // the foam strength follows the rising crown even on a paused frame.
  let before=max(0.,.044+.104*(f.eagle.y-.236));
  let age=select(before,.044+(1.-f.dive.w)/1.62,f.dive.w>0.);
  let fade=1.-smoothstep(.217,.592,age);
  let aspect=f.screen.x/f.screen.y;
  let delta=(uv-.5)*vec2f(aspect,1.);
  let down=f.clip*vec4f(0.,-1.,0.,0.);
  let grav=unit(vec3f(down.x*aspect,.18-down.y,.013)).xy;
  let across=vec2f(grav.y,-grav.x);
  let exposed=max(.0,age-dot(delta,grav)*.041);
  let seed=f.eye.w-age;
  let pin=vec2f(sin(seed*.824),cos(seed*.711))*.817;
  let axis=vec2f(dot(delta,across),dot(delta,grav));
  let slide=exposed*exposed;
  // A faster ascent shears the water from the centre to the
  // rim. The pinned remnants then run at their own slip rates.
  let shear=.063*smoothstep(.008,.223,age);
  let p=axis*(1.-shear)+pin-vec2f(.017*age,.162*age+.32*slide);
  let wideLobe=wetSlope(6.27*p-vec2f(0.,.62)*age);
  let warp=vec2f(.084,.056)*(wideLobe.x-.5);
  let crest=wetSlope((p+warp)*vec2f(19.1,9.15)-vec2f(0.,2.16)*age);
  let fine=wetSlope((p+.42*warp)*vec2f(51.,24.8)+.561*crest.x);
  let body=.471*wideLobe+.369*crest+.16*fine;
  let offAxis=smoothstep(.058,.536,length(delta));
  let threshold=.247+.525*smoothstep(.019,.157,exposed)+.291*(1.-offAxis);
  let sheet=smoothstep(threshold-.051,threshold+.164,body.x);
  let rim=1.-smoothstep(.001,.099,abs(body.x-threshold-.024));
  let rivulet=filmBead(p+warp*.315,7.181,age);
  let pearls=filmBead(p+vec2f(.361,-.174+.209*slide),17.91,age);
  let bead=(rivulet+.682*pearls)*(.175+.754*offAxis);
  let cover=saturate((.351+.462*offAxis)*sheet+.136*rim+.771*bead.z);
  let strength=fade*cover*smoothstep(-.018,.024,height);
  if(strength>.003){
    let run=vec2f(.016,.028)*body.yz+vec2f(0.,.012*(body.x-.34));
    let slope=bead.xy*.061+run*(sheet+.572*rim);
    let slant=across*slope.x+grav*slope.y;
    let image=dropletImage(uv,slant,.00102+.0032*rim+.0067*bead.z+.014*length(slant));
    let light=textureSampleLevel(mediumWide,smoothTex,uv+slant*.5-grav*(.056+.045*offAxis),0.).rgb;
    let caustic=saturate(.32*bead.w-.044*rim*body.z);
    result=mix(result,image*(.958-.106*rim-.102*bead.z)+light*(.039+.037*rim+caustic),strength);
  }
  return result;
}
// A close pass puts most of the angular motion in the outer field.
// Extend the exposure there only for foreground scenery in a manual
// chase. Use the actual vector of the occluder, including in a turn.
// Keep the tracked bird, passersby and the distant opening clear.
fn slipstream(uv:vec2f,z:f32,tag:f32)->f32{
  if(f.chase.x<.5||z<=0.||z>=9.5||tag>.725||abs(tag-.125)<.004||abs(tag-.0625)<.003){return 0.;}
  let corner=(uv-.5)*vec2f(2.,1.62);
  let edge=smoothstep(.093,.883,dot(corner,corner));
  let near=1.-smoothstep(2.6,9.5,z);
  let rush=smoothstep(9.4,23.,f.params.w);
  return edge*near*rush*smoothstep(.0032,.0109,f.screen.w);
}
fn shutter(uv:vec2f,center:vec3f,z:f32)->vec3f{
  if(f.post.z<.0001||f.screen.w<.001||f.optic.w==0.){return center;}
  let size=f.screen.xy;
  let site=uv*size;
  let flow=textureLoad(velocity,vec2i(site),0);
  let feather=abs(flow.w-.0625)<.003;
  let actor=abs(flow.w-.125)<.004;
  let water=flow.w>.725;
  let vector=(flow.xy+f.jitter.xy)*size;
  // Expose the current instant symmetrically. At longer frame times
  // keep a fixed open duration, at high refresh limit it to part of
  // one frame. The subject stays sharp during a tracking pan.
  // In daylight a short exposure resolves the thin moving silhouette
  // of a hand against the wall behind it. Keep the original timing of
  // the tracked subject.
  let bright=smoothstep(-5.,-1.46,sensor.iris.y);
  // Shorten integration as the illuminated hemisphere fills the
  // meter. The maximum exposure interval at noon corresponds to a
  // fast photographic shutter. Keep the surface spray continuous.
  let survey=select(1.,.772,f.sun.y>.6);
  let response=smoothstep(-5.97,-2.867,sensor.iris.y);
  let exposure=mix(.747,.364*survey,max(bright,response));
  // A daylight exposure should not integrate a full second pixel
  // footprint over a specular image already convolved by the rough
  // surface. Retain a longer exposure for airborne spray.
  let lake=abs(flow.w-.91)<.003;
  let wetTime=select(1.,mix(.917,.573,response),lake);
  let duration=select(exposure,wetTime,feather||water);
  let rush=slipstream(uv,z,flow.w);
  let opening=(f.post.z*(duration+2.41*rush))/max(1.,60.*f.screen.w);
  let fraction=select(select(1.,.615,water),.918,feather);
  let lengthPx=length(vector)*opening*fraction;
  if(lengthPx<.712){return center;}
  let scale=clamp(size.y/1080.,.647,1.84);
  let cap=(select(select(select(8.13,4.26,water),7.83,actor),4.07,feather)+18.47*rush)*scale;
  let extent=min(cap,lengthPx);
  let line=vector*(extent/max(.01,length(vector)));
  let shift=.161*(ig(site)-.5);
  let samples=select(select(select(4,6,extent>3.56),8,extent>6.48),12,extent>12.4);
  let inv=1./max(.031,abs(z)*select(.023,.013,feather));
  var sum=.267*center;
  var mass=.267;
  for(var j=0;j<samples;j++){
    let time=(f32(j)+.5+shift)/f32(samples)-.5;
    let offset=time*line;
    let q=clamp(site+offset,vec2f(.501),size-.501);
    let tap=textureSampleLevel(linearFrame,smoothTex,q/size,0.);
    let gap=(tap.a-z)*inv;
    var coverage=1./(1.+1.741*gap*gap);
    // Surfaces at different depths often cross the sensor together.
    // A silhouette only contributes if its own motion can cover us.
    // Reject mixtures next to a locked wing. The historical depth is
    // signed by the resolved plumage, even where it meets the water.
    if(abs(gap)>.783&&!feather&&tap.a>.0){
      let neighbour=textureLoad(velocity,vec2i(q),0);
      let ray=(neighbour.xy+f.jitter.xy)*size*opening;
      let radius=max(.0001,dot(ray,ray));
      let at=dot(ray,offset)/radius;
      let dist=length(offset-at*ray);
      let crossing=(1.-smoothstep(.491,.634,abs(at)))*(1.-smoothstep(.242,.973,dist));
      let surface=select(.927,.994,tap.a<z);
      let depths=textureGather(3,linearFrame,smoothTex,q/size);
      if(all(depths>=vec4f(0.))){coverage=max(coverage,crossing*surface);}
      else{coverage=0.;}
    }
    let w=coverage*(1.-.246*time*time);
    sum+=tap.rgb*w;mass+=w;
  }
  return mix(center,sum/mass,smoothstep(.712,1.589,lengthPx));
}
// Finite aperture in sensor space. Depth is signed in the history
// surface so the silhouette of the bird is available at no extra cost.
// The fixed pattern is paired about the optical axis. Each pair spans
// opposite halves of the shutter, at the actual velocity of this pixel.
fn lensRadius(z:f32)->f32{
  let focal=f.optic.x;
  let lengthM=.036*focal/max(f.screen.x,f.screen.y);
  let focus=sensor.iris.w;
  // Stop down for an expansive flight view. Keep the closer long
  // lens open. The exposure control operates independently in EV.
  let flight=1.-smoothstep(.26,.58,focus);
  let stop=mix(2.68,6.11,smoothstep(.39,1.42,focus))+1.331*flight;
  let survey=smoothstep(9.,37.,f.eye.y)*smoothstep(7.,43.,z);
  let daylight=smoothstep(-5.78,-2.542,sensor.iris.y);
  // At 37–40 mm, daylight protection comes from exposure time. Leave the
  // entrance pupil open for a human-scale subject and stop down gradually
  // for a wide, fast flight or distant architecture.
  let framing=smoothstep(.019,.0365,lengthM);
  let portrait=framing*(1.-smoothstep(5.,28.,f.eye.y));
  let medium=2.69+.761*smoothstep(.469,1.233,focus);
  let working=mix(stop+1.594*daylight,medium,portrait);
  let irisStop=select(working+survey*3.29,stop,z<.0);
  let coefficient=.5*focal*lengthM/(irisStop*max(.64,1.-focus*lengthM));
  let defocus=max(0.,abs(1./max(.18,abs(z))-focus)-.003-.019*focus);
  let r=coefficient*defocus;
  // A close pass can bring the camera within the feather envelope.
  // Preserve the nearby wing and protect the flight path at such times.
  let limit=select(9.35,1.047,z<0.)*(f.screen.y/1080.);
  let roll=max(0.,r-.58*limit);
  return min(r,.58*limit)+roll/(1.+roll/(.42*limit));
}
fn aperture(uv:vec2f,src:vec4f,exposed:vec3f,r:f32)->vec3f{
  if(r<=.354||f.focus.w<.5){return exposed;}
  let z=abs(src.w);
  let bird=src.w<0.;
  let size=f.screen.xy;
  let flow=textureLoad(velocity,vec2i(uv*size),0);
  var line=(flow.xy+f.jitter.xy)*size*f.post.z/max(1.,60.*f.screen.w);
  let speed=length(line);
  let surface=flow.w>.725;
  let rush=slipstream(uv,src.w,flow.w);
  let cap=(select(select(7.26,3.8,surface),3.57,bird)+18.47*rush)*size.y/1080.;
  let open=select(.0,1.,f.screen.w>.001&&f.optic.w>.0);
  let day=smoothstep(-5.97,-2.867,sensor.iris.y);
  let wetTime=select(1.,mix(.917,.573,day),abs(flow.w-.91)<.003);
  let shutterScale=select(mix(.747,select(.364,.281,f.sun.y>.6),day),wetTime,bird||surface);
  line*=open*min(shutterScale+2.41*rush,cap/max(.001,speed))*select(1.,.62,surface);
  let slow=1.-smoothstep(.9,4.8,speed);
  let count=select(select(4,7,r>1.73),13,r>3.41);
  let rate=1./f32(count);
  let step=mat2x2f(-.73736888,.67549029,-.67549029,-.73736888);
  // Offset sub-pixel discs by the sensor response that is already in
  // the resolved image. Do not integrate the same footprint twice.
  // For a wide defocus disk let each quadrature site integrate over
  // an area of the image instead of resolving all the way to a pixel.
  let wide=smoothstep(3.02,6.62,r);
  let span=sqrt(max(.016,r*r-.117-4.61*wide));
  var axis=vec2f(.95949297,.28173256);
  var energy=exposed;
  var mass=1.;
  for(var k=0;k<count;k++){
    let j=(f32(k)+.657)*rate;
    let blade=axis*(span*sqrt(j));
    let time=fract(f32(k)*.38196601+.13)-.5;
    let pos=(blade+line*time)/size;
    axis=step*axis;
    for(var sign=-1;sign<=1;sign+=2){
      let q=uv+f32(sign)*pos;
      let tap=textureSampleLevel(linearFrame,smoothTex,q,0.);
      if((tap.w<0.)!=bird){continue;}
      let candidate=abs(tap.w);
      let gap=(candidate-z)/max(.05,z);
      var w=1.;
      if(abs(gap)>.061){
        // A near tap covers this ray only when its own footprint
        // reaches us. Far light cannot cross a focused foreground.
        let rt=lensRadius(tap.w);
        let reach=smoothstep(-.51,.59,rt-span*sqrt(j));
        let visible=smoothstep(.36,1.33,r);
        let support=select(.12+.88*visible,reach,gap<0.);
        w=mix(1.,support,smoothstep(.061,.29,abs(gap)));
      }
      var value=tap.rgb;
      if(wide>.0&&!bird){
        let mip=textureSampleLevel(tight,smoothTex,q,0.);
        let same=smoothstep(.0,.264,mip.w/max(.37,candidate));
        value=mix(value,mip.rgb,wide*same);
      }
      energy+=w*value;
      mass+=w;
    }
  }
  let strength=smoothstep(.402,1.33,r)*mix(.498+.292*slow,1.,smoothstep(1.07,2.376,r));
  return mix(exposed,energy/mass,strength);
}
fn spreadLight(uv:vec2f)->vec3f{
  let a=textureSampleLevel(tight,smoothTex,uv,0.).rgb;
  let b=textureSampleLevel(mediumWide,smoothTex,uv,0.).rgb;
  let c=textureSampleLevel(wide,smoothTex,uv,0.).rgb;
  let d=textureSampleLevel(broad,smoothTex,uv,0.).rgb;
  return a*.345+b*.345+c*.197+d*.113;
}
fn opticalEnergy(p:vec2f,c:vec3f)->vec3f{
  let a=textureSampleLevel(tight,smoothTex,p,0.).rgb;
  let b=textureSampleLevel(mediumWide,smoothTex,p,0.).rgb;
  let e=textureSampleLevel(wide,smoothTex,p,0.).rgb;
  let g=textureSampleLevel(broad,smoothTex,p,0.).rgb;
  // Higher short-wave scatter in the broad tail. Long-wave light
  // spreads slightly farther in the short-distance sensor response.
  let spread=a*vec3f(.424,.368,.343)+b*.254+e*.217+g*vec3f(.105,.161,.186);
  let subject=dot(c,luminance);
  let neighbour=dot(a*.723+b*.277,luminance);
  let local=clamp((subject-neighbour)/(.047+subject+neighbour),-.44,.533);
  let gain=1.+.128*local*(1.-smoothstep(.312,.825,abs(local)));
  return mix(c*gain,spread,f.post.w);
}
fn oldPrint(c:vec3f)->vec3f{
  let y=dot(c,luminance);
  var col=c*mix(vec3f(.94,.99,1.062),vec3f(1.023,.986,.942),smoothstep(.066,.62,y));
  col=(col*(2.28*col+.116))/(col*(2.17*col+.928)+.188);
  return col+vec3f(.0015,.0035,.005)*exp(-8.*y);
}
fn negative(light:vec3f)->vec3f{
  let y=dot(light,luminance);
  let col=light*mix(vec3f(.961,.993,1.064),vec3f(1.018,.993,.967),smoothstep(.039,.54,y));
  // Thin tails of the other two emulsion layers see each wavelength.
  // Undo this crosstalk after mapping exposure to density, holding
  // the colour of small, strongly saturated highlights on the shoulder.
  let contact=mix(col,vec3f(dot(col,luminance)),.22);
  let density=(contact*(1.93*contact+.233))/(contact*(1.898*contact+.821)+.205);
  let l=dot(density,luminance);
  let result=mix(vec3f(l),density,1.305-.159*smoothstep(.42,.92,l));
  return max(vec3f(0.),result)+vec3f(.0014,.00248,.0036)*exp(-10.*y);
}
// The colour filters on a camera sensor overlap. Let the exposures in
// each pair of neighbouring bands share the shoulder before returning
// to display primaries. This keeps ochres and the sunlit edge of a
// cloud in gamut through a wider range of exposure.
fn daylightResponse(light:vec3f)->vec3f{
  let l=dot(light,luminance);
  let white=mix(vec3f(1.003,1.,1.027),vec3f(.986,.998,1.058),smoothstep(.026,.617,l));
  let response=mat3x3f(vec3f(.768,.112,.036),vec3f(.189,.789,.168),vec3f(.043,.099,.796));
  let toDisplay=mat3x3f(vec3f(1.289,-.131,-.021),vec3f(-.249,1.238,-.218),vec3f(-.04,-.107,1.239));
  let x=response*(light*white);
  let density=(x*(x+.181))/(x*(x+.523)+.182);
  let toe=(1.-exp(-x*76.))*exp(-x*10.6);
  let exposure=toDisplay*(density+.0034*toe);
  let grainFloor=vec3f(.00108,.00147,.00193)*exp(-5.43*l);
  let y=dot(exposure,luminance);
  let purity=1.-.174*smoothstep(.517,.972,y);
  return max(vec3f(0.),mix(vec3f(y),exposure,purity))+grainFloor;
}
// Share headroom between the channels of strongly coloured objects.
// When red starts to saturate, keep some contrast in the red channel
// instead of forcing yellow into sunlit cloth, clay and skin.
fn chromaticResponse(light:vec3f)->vec3f{
  let sensor=light*vec3f(.994,.998,1.047);
  let y=dot(sensor,luminance);
  let key=(y*(y+.239))/(y*(y+.528)+.203);
  let chroma=(sensor-vec3f(y))*(key/max(.00001,y));
  let high=max(chroma.x,max(chroma.y,chroma.z));
  let cap=max(.0001,1.-key);
  let u=max(.0,high/cap-.674);
  let compress=(.674+u/(1.+3.07*u))/(.674+u);
  let full=key+chroma*compress*(.897+.024*smoothstep(.014,.21,y));
  let crosstalk=daylightResponse(light);
  let reflected=vec3f(.00167,.00231,.00302)*exp(-8.*y);
  return mix(crosstalk,full+reflected,.579+.26*smoothstep(.32,.963,key));
}
// The sensor first integrates over the imperfect focal spot. Its narrow
// core retains fine veins. The low-amplitude tail reaches well beyond a
// dark eave, carrying a little more red near the source than far from it.
fn lensFlux(p:vec2f,c:vec3f)->vec3f{
  let a=textureSampleLevel(tight,smoothTex,p,0.).rgb;
  let b=textureSampleLevel(mediumWide,smoothTex,p,0.).rgb;
  let e=textureSampleLevel(wide,smoothTex,p,0.).rgb;
  let g=textureSampleLevel(broad,smoothTex,p,0.).rgb;
  let spread=a*vec3f(.392,.353,.293)+b*.26+e*.188+g*vec3f(.16,.199,.259);
  let core=dot(c,luminance);
  let field=dot(a*.785+b*.215,luminance);
  let distant=dot(g,luminance);
  let fine=(core-field)/(.019+core+field);
  let separation=(field-distant)/(.141+field+distant);
  // Restore contrast over a few pixels instead of amplifying an
  // isolated bright shaft or the gaps between hairs. Use the integral
  // already computed for the first two scattering widths.
  let middle=(.082+1.231*f.post.y)*(1.-smoothstep(.239,.742,abs(fine)));
  let gain=1.+middle*fine+.119*separation;
  return mix(c*gain,spread,f.post.w);
}
fn captureResponse(light:vec3f)->vec3f{
  let low=f.sun.y<.6;
  let balance=select(vec3f(.956,1.009,1.058),vec3f(.941,1.003,1.112),low);
  // The two gains share the exposure. Blend the higher gain into
  // the foot of the curve. Roll off at black and near middle grey.
  let raw=balance*light;
  let level=dot(raw,luminance);
  let shadow=smoothstep(.0013,.031,level);
  let lifted=1.+select(.235,.187,low)*shadow/(1.+square(13.68*level));
  let daylight=raw*lifted;
  let y=max(.00001,dot(daylight,luminance));
  // Broad colour sensitivities in the raw mosaic. Mix a little more
  // between channels near saturation. The density curve has a long
  // shoulder for the sun, wet shafts and reflections in open water.
  let mosaic=mat3x3f(vec3f(.724,.113,.056),vec3f(.231,.785,.176),vec3f(.045,.102,.768));
  let exposed=mosaic*daylight;
  let shoulder=smoothstep(.432,2.43,y);
  let x=mix(exposed,vec3f(y),.163*shoulder);
  let density=(x*(x+.104))/(x*(x+.292)+.177);
  let dye=mat3x3f(vec3f(1.359,-.171,-.048),vec3f(-.323,1.324,-.253),vec3f(-.036,-.153,1.301));
  let relative=dye*density;
  let grey=dot(relative,luminance);
  let colour=relative-grey;
  let extent=max(colour.x,max(colour.y,colour.z));
  let spread=max(.0001,grey-min(relative.x,min(relative.y,relative.z)));
  let saturation=extent/(.014+grey);
  let hold=1.-.178*smoothstep(.628,1.57,saturation);
  let rebuild=.792+.166*smoothstep(.014,.24,y);
  let scalar=y*(y+.104)/(y*(y+.292)+.177);
  let residual=(daylight-y)*(scalar/y);
  let film=mix(colour,residual,.188+.18*smoothstep(.128,.737,y));
  let toe=exp(-32.*y);
  let key=mix(grey,scalar,.326);
  let headroom=1.-key;
  let boost=min(1.12,key/spread);
  let peak=max(film.x,max(film.y,film.z))*hold;
  let over=max(.0,peak-.708*headroom);
  let compress=over/(max(.0001,.292*headroom)+over);
  let limiter=1.-over*compress/max(.0001,peak);
  let chroma=film*(hold*limiter*rebuild*boost);
  let floorColour=vec3f(.00067,.00112,.00155);
  return max(vec3f(0.),key+chroma)+toe*floorColour;
}
@fragment fn finish(v:Screen)->@location(0) vec4f{
  let px=vec2i(v.h.xy);
  let finalPixel=vec2i(f.screen.xy)-1;
  let src=textureLoad(linearFrame,px,0);
  let c1=textureLoad(linearFrame,max(vec2i(0),px-vec2i(1,0)),0).rgb;
  let c2=textureLoad(linearFrame,min(finalPixel,px+vec2i(1,0)),0).rgb;
  let c3=textureLoad(linearFrame,max(vec2i(0),px-vec2i(0,1)),0).rgb;
  let c4=textureLoad(linearFrame,min(finalPixel,px+vec2i(0,1)),0).rgb;
  let exposure=shutter(v.uv,src.rgb,src.a);
  let motion=dot(abs(src.rgb-exposure),luminance)/(.006+dot(src.rgb+exposure,luminance));
  let circle=select(0.,lensRadius(src.w),f.focus.w>=.5&&f.air.w>3.5);
  var col=aperture(v.uv,src,exposure,circle);
  if(f.rift.y>0.){
    let uv=v.uv-vec2f(.5,.59);
    let radius=length(uv*f.screen.xy/f.screen.y);
    let t=1.-f.rift.y;
    let wave=radius-(.04+1.24*t);
    let edge=exp(-abs(wave)*35.);
    let shift=uv*f.rift.y*(.052+.13*edge);
    let red=textureSampleLevel(linearFrame,smoothTex,v.uv+shift,0.).r;
    let blue=textureSampleLevel(linearFrame,smoothTex,v.uv-shift,0.).b;
    let tint=mix(vec3f(3.,1.43,.12),vec3f(.04,2.42,2.88),smoothstep(.09,.48,t));
    col=mix(col,vec3f(red,col.g,blue),.83)+tint*f.rift.y*(.96*edge+.104+.177*exp(-wave*wave*44.));
  }
  col*=mix(vec3f(1.),vec3f(1.31,.88,.67),f.rift.z);
  let sampleLens=smoothstep(1.,2.,f.air.w);
  let glass=f.air.w>3.5;
  if(glass){
    // Transfer energy through the narrow core of the lens separately
    // along each axis. The radiance exchanged across two neighbouring
    // photosites depends on the same two levels in both directions.
    // Preserve the modulation within a weave or feather even along a
    // sharp silhouette, where the edge normal is already well defined.
    let levels=vec4f(dot(c1,luminance),dot(c2,luminance),dot(c3,luminance),dot(c4,luminance));
    let centre=dot(src.rgb,luminance);
    let ratio=abs(levels-centre)/(.016+centre+levels);
    let stop=smoothstep(vec4f(.132),vec4f(.471),ratio);
    let daylight=select(smoothstep(-6.,-2.62,sensor.iris.y),.0,src.w<.0);
    let strength=(1.-smoothstep(.027,.182+.067*daylight,motion))*
      (1.-smoothstep(.48+.114*daylight,1.39+daylight*.23,circle));
    let original=.083*stop-.242*f.post.y*(1.-stop);
    // Restore attenuated subject frequencies across the exposure
    // path. Preserve measured integration *along* that path. A strong
    // isolated step receives no inverse filter, to avoid ringing.
    let flow=textureLoad(velocity,px,0);
    let pixels=(flow.xy+f.jitter.xy)*f.screen.xy;
    let travel=square(length(pixels));
    let axis=pixels*pixels/(4.+travel);
    let impulse=abs(levels-levels.yxwz)/(.021+levels+levels.yxwz);
    let shape=1.-smoothstep(vec4f(.313),vec4f(.628),impulse);
    let across=1.-.64*axis.xxyy;
    let exposed=1.-smoothstep(.91,2.76,circle);
    let contrast=.918+.461*smoothstep(.0038,.12,centre);
    let hand=abs(flow.w-.125)<.004;
    // Opposing sensor samples of an edge rise on one side and
    // fall on the other. A lone bright mineral or a flickering wire
    // has a large Laplacian but almost no gradient. Recover only
    // attenuated, oriented contrast at the limit of the lens.
    let rise=abs(levels-levels.yxwz);
    let curvePower=abs(levels+levels.yxwz-2.*centre);
    let single=curvePower/(.0011+curvePower+rise);
    let compensation=select(.553,.891,hand)-select(.451,.331,hand)*smoothstep(vec4f(.34),vec4f(.864),single);
    let recovery=f.post.y*across*compensation*shape*contrast*exposed;
    let terrestrial=src.w>0.&&src.w<173.&&flow.w<.495;
    let inverse=select(vec4f(.388*f.post.y),recovery,terrestrial);
    // At a distance a repeating stepped roof or row of stems can beat
    // against the sampling grid. Slightly broaden the core, retaining
    // unit energy in a flat patch. Close carving keeps its full relief.
    let farField=smoothstep(22.,159.,src.w);
    let footprint=mix(.018,.103,farField)*(1.-.211*stop);
    let curve=select(.052*stop+footprint-inverse*(1.-stop),original,src.w<.0);
    let shift=(c1-src.rgb)*curve.x+(c2-src.rgb)*curve.y+
              (c3-src.rgb)*curve.z+(c4-src.rgb)*curve.w;
    col+=strength*clamp(shift,-.114*src.rgb,.664*src.rgb+.047);
    // Residual lateral colour in the outer field, in fractions of a
    // display pixel. Use the existing sampling footprint and limit the
    // differential at the edge of the silhouette of a bright cloud.
    let r=v.uv-.5;
    let grad=(c2-c1)*r.x+(c4-c3)*r.y;
    let lateral=grad*(.076+.213*dot(r,r))*vec3f(.63,0.,-.87);
    col+=clamp(lateral,-.093*col,.117*col)*(1.-smoothstep(.59,1.82,circle));
  }else{
    // Recover mid-tone texture on both sides of motion, with a rolloff
    // across silhouettes. A black gap in a line of reeds should never
    // draw a white line just outside it, even backlit by the sky.
    let bottom=min(min(c1,c2),min(c3,c4));
    let top=max(max(c1,c2),max(c3,c4));
    let modulation=dot(top-bottom,luminance)/(.021+dot(top+bottom,luminance));
    let gain=f.post.y*(1.-.837*smoothstep(.349,.913,modulation));
    let dev=4.*src.rgb-(c1+c2+c3+c4);
    let detail=clamp(dev,-.737*src.rgb,.821*src.rgb);
    col=exposure+detail*gain*(1.-smoothstep(.019,.162,motion));
  }
  if(abs(f.eye.y)<.36||f.dive.w>.0||(f.dive.z>.987&&f.dive.x>.78)){
    col=onGlass(v.uv,col);
  }
  if(f.embers.z>.0001&&f.eye.y>.026){col=straysOnGlass(v.uv,col);}
  if(f.post.w>.0001){
    if(glass){col=lensFlux(v.uv,col);}
    else if(sampleLens>.001){col=opticalEnergy(v.uv,col);}
    else{col=mix(col,spreadLight(v.uv),f.post.w);}
  }
  // The solar halo is driven by radiance in the image. A walk
  // behind a beam or wall blocks the disc in the optics as well.
  if(glass){
    let projected=f.clip*vec4f(f.sun.xyz,0.);
    let at=ndcToUv(projected.xy/max(.001,projected.w));
    let reach=max(abs(at.x-.5),abs(at.y-.5));
    if(reach<.5){
      let incident=textureSampleLevel(mediumWide,smoothTex,at,0.).rgb;
      // The small-angle point spread of a partly obscured source fades
      // with the actual energy still reaching the pupil. Integrating in
      // scene space preserves colour on the bright edge of a black leaf.
      let dawn=(1.-smoothstep(.213,.5,f.sun.y))*smoothstep(.12,.71,f.eye.y);
      let reading=sensor.disc;
      let open=reading.x*dawn;
      let leaf=reading.y;
      let light=mix(saturate((dot(incident,luminance)-2.1)*.106),
        .24*saturate((dot(incident,luminance)-1.77)*.146)+.87*reading.x,dawn);
      let boundary=1.-smoothstep(.475,.5,reach);
      let offset=(v.uv-at)*f.screen.xy/f.optic.x;
      let radius=dot(offset,offset);
      let tint=mix(vec3f(1.),sunSpectrum()/sunSpectrum().y,.592);
      let veil=light*(.000175/(radius+.000213)+.00295/(radius+.01973));
      let warmth=vec3f(1.162,.959,.659);
      // Small amounts of forward scatter survive as a wide shoulder.
      // Restrict the core to a narrow angle around the solar direction.
      let corona=open*(.374+1.39*leaf)*.00217/(.00335+radius);
      var stop=0.;
      if(radius<.033&&open>.001){
        // Six blade pairs. Distances to the aperture axes in radians.
        // A finite angular disc keeps the lobe width above pixel pitch.
        let p=mat2x2f(.979,.204,-.204,.979)*offset;
        let d=abs(vec3f(p.y,.5*p.y+.8660254*p.x,.5*p.y-.8660254*p.x));
        let g=abs(vec3f(p.x,.5*p.x+.8660254*p.y,.5*p.x-.8660254*p.y));
        let narrow=min(d,g);
        let width=.00216+.0109*sqrt(radius);
        let ray=saturate(1.-min(narrow.x,min(narrow.y,narrow.z))/width);
        stop=(.077+.251*leaf)*ray*ray*(.000781/(radius+.000398))*(1.-smoothstep(.006,.032,radius));
      }
      col+=boundary*(tint*veil*(.784+.216*(1.-smoothstep(.0,.61,radius)))+warmth*(corona+stop*open));
    }
  }
  let vignette=1.-f.lens.y*dot(v.uv-.5,v.uv-.5);
  col*=f.params.x*exp2(f.lens.x*sensor.iris.x)*vignette;
  col=max(vec3f(0.),col);
  let city=glass&&src.w>0.;
  let inSun=f.sun.y>.6;
  let photon=select(1.133,1.068,inSun);
  // Keep the exterior f-stop anchored on the illuminated world.
  // A dark object in front of the lens should not make the sky pulse.
  // Let the meter take over in a real deep shadow or during a plunge.
  let dark=smoothstep(.66,1.57,sensor.iris.x);
  let water=1.-smoothstep(-.15,.41,f.eye.y);
  let iso=select(.559,.184,inSun);
  let adaptation=mix(iso,1.,max(water,dark*(.691+.309*smoothstep(1.59,3.446,sensor.iris.x))));
  let drift=f.lens.x*max(.0,sensor.iris.x+.397);
  let corrected=exp2((adaptation-1.)*drift);
  // The broad exterior field uses a common exposure with the
  // reference camera. Keep the fast pull entering an interior,
  // and the separately metered underwater range.
  let dayGate=(1.-smoothstep(.198,.597,f.sun.y))*(1.-water)*(1.-dark);
  let factor=photon*(1.+.179*dayGate);
  let incident=col*(factor*corrected)/mix(1.,vignette,.674);
  var srgb=vec3f(0.);
  if(city){
    // Positive depth on the world uses the measured 3D response.
    // The separate feather response is needed only at the bird.
    srgb=recordedLight(incident);
  }else{
    if(glass){col=captureResponse(col);}
    else if(f.air.w>2.5){col=chromaticResponse(col);}
    else if(sampleLens>0.){col=daylightResponse(col);}
    else{col=mix(oldPrint(col),negative(col),f.air.w);}
    srgb=select(col*12.92,1.055*pow(col,vec3f(1./2.4))-.055,col>vec3f(.0031308));
    if(glass&&sensor.iris.x>1.591){
      srgb=mix(srgb,recordedLight(incident),.774*smoothstep(1.591,3.357,sensor.iris.x));
    }
  }
  if(glass){
    let signal=saturate(dot(srgb,luminance));
    let seed=v.h.xy+vec2f(71.,191.)*(f.sun.w%128.);
    let shot=hash(seed)+hash(seed.yx+39.72)-1.;
    let read=ig(v.h.xy+seed.yx*.317)-.5;
    let grain=(shot*(1.282+1.493*signal)+read*.761)*(1.-smoothstep(.653,.993,signal));
    return vec4f(srgb+(grain*select(.628,1.,src.w<.0)+ig(v.h.xy)-.5)/255.,1.);
  }
  return vec4f(srgb+(ig(v.h.xy)-.5)/255.,1.);
}
