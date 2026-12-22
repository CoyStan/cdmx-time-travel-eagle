struct Frame {
  clip:mat4x4f,
  inv:mat4x4f,
  previous:mat4x4f,
  shadow:array<mat4x4f,4>,
  mirror:mat4x4f,
  eye:vec4f,       // view origin, time
  sun:vec4f,       // unit light direction, frame number
  screen:vec4f,    // current width, height, pass, seconds per frame
  focus:vec4f,     // actual camera, quality factor
  eagle:vec4f,     // bird centre and contact strength
  params:vec4f,    // exposure, direct, indirect, flight speed
  optic:vec4f,     // pixel focal length, near, far, valid history
  post:vec4f,      // occlusion, sharpness, shutter, bloom
  jitter:vec4f,    // camera sample offset since prior frame, current offset
  lightField:vec4f, // indirect mix, sky, bounce, hemisphere bias
  air:vec4f,        // apparent solar radius, shafts, aerosols, print
  lake:vec4f,       // slope, water turbidity, reflected radiance, fetch
  weather:vec4f,    // river mist, horizon, solar aureole, panorama
  valleySun:mat4x4f,
  shallows:vec4f, // refraction, wet surfaces, reflected beam and sky
  lens:vec4f,     // automatic exposure, vignette, site wear, continuous shot
  nearby:vec4f,   // local diffuse transfer, returned energy, thickness, diagnostics
  softness:vec4f, // screen contact, skin, fibre and limb curvature
  hearth:vec4f, // local lamp power, combustion, enclosed light and debug
  probes:vec4f, // precinct and market light fields
  foreground:mat4x4f,
  aperture:vec4f,
  paving:vec4f, // slab relief and deposition
  plumage:vec4f, // vane shading, sheen, forward transmission and flexibility
  oldEye:vec4f, // preceding optical centre and focal length in pixels
  oldBird:vec4f, // preceding bird position and airspeed
  contacts:array<vec4f,6>, // three pairs of position/time and direction/amplitude
  chase:vec4f, // chase visibility, centre and strength of exit foam
  dive:vec4f, // tuck into water, depth (metres), retained water, exit
  oldDive:vec4f,
  survey:vec4f, // heading, longitude concentration and fresh flag
  drift:vec4f, // displacement relative to cloud deck, survey index
  embers:vec4f, // smoke amplitude, spray age, density and seed
  beam:vec4f, // spectral irradiance of the sun
  bank:vec4f, // cloud origin and slope of the sun ray
  rift:vec4f,
}
@group(0) @binding(0) var<uniform> f:Frame;
@group(0) @binding(1) var atlas:texture_2d_array<f32>;
@group(0) @binding(2) var surface:texture_2d_array<f32>;
@group(0) @binding(3) var repeatTex:sampler;
@group(0) @binding(4) var panorama:texture_2d<f32>;
@group(0) @binding(5) var envFilter:sampler;
const PI=3.14159265;
const TAU=6.28318531;
// Integrate continuously to the far wall of the valley. The first
// steps are smaller than a hand, the last cross entire ridges.
const AIR_END=8184.;
const AIR_NEAR=8.;
const AIR_RATE=10.;  // log2(1 + AIR_END / AIR_NEAR)
fn airDistance(t:f32)->f32{return AIR_NEAR*(exp2(t*AIR_RATE)-1.);}
fn airSlice(s:f32)->f32{return log2(1.+min(AIR_END,s)/AIR_NEAR)/AIR_RATE;}
const luminance=vec3f(.2126,.7152,.0722);
fn sunSpectrum()->vec3f{
  return f.beam.xyz;
}
fn square(x:f32)->f32{return x*x;}
fn pow5(x:f32)->f32{let q=x*x;return q*q*x;}
fn unit(v:vec3f)->vec3f{return v*inverseSqrt(max(dot(v,v),1e-13));}
// Horizontal cells follow the transmitted solar ray. This keeps the narrow
// columns of focused light aligned between depth samples in a low sun.
fn submergedSun()->vec3f{
  let q=f.sun.xz*.75019;
  return vec3f(q.x,sqrt(max(.001,1.-dot(q,q))),q.y);
}
fn eagleSun()->vec3f{
  if(f.eagle.y>=.013){return f.sun.xyz;}
  return unit(mix(f.sun.xyz,submergedSun(),smoothstep(-.013,.339,-f.eagle.y)));
}
fn prismCentre(s:vec3f)->vec2f{
  let span=clamp(.56*(f.eagle.xz-f.focus.xz),vec2f(-2.1),vec2f(2.1));
  let middle=f.focus.xz+span+clamp(-.5*(f.focus.y+f.eagle.y),.89,2.687)*(s.xz/s.y);
  return floor(middle*16.+.5)/16.;
}
fn usePrism()->bool{
  return f.shallows.z>.001&&(f.focus.y<.36||(f.dive.x>.001&&f.eagle.y<1.32));
}
fn lakeSide(y:f32)->f32{return select(y+.03,.036-y,f.focus.y<-.014);}
const PORT_RADIUS=.229;
// A finite port intersects a crest at a different place for each ray.
// The camera centre alone would switch the whole field in one instant.
fn observedLevel(field:texture_3d<f32>,s:sampler,q:vec2f)->f32{
  if(!usePrism()){return 0.;}
  let xz=q-prismCentre(submergedSun());
  let k=1.-smoothstep(7.18,7.94,max(abs(xz.x),abs(xz.y)));
  let uv=vec3f((xz*16.+vec2f(128.,192.))/320.,.5/12.);
  return (textureSampleLevel(field,s,uv,0.).b-.5)*(.729927*k);
}
fn portDistance(field:texture_3d<f32>,s:sampler,ray:vec3f)->f32{
  let q=f.focus.xyz+PORT_RADIUS*ray;
  return q.y-observedLevel(field,s,q.xz);
}
// A vertical light plane carries both power and the first moment of
// the reflected elevation. Each half occupies twelve slices. Protect
// both sides of the atlas from cross-filtering at the folds.
fn reflectedSlice(field:texture_3d<f32>,s:sampler,x:f32,h:f32,z:f32)->vec2f{
  let k=select(z,z-12.,z>=12.);
  let uvw=vec3f(x+.5,clamp(10.*h,.5,63.5)/320.,(k+.5)/12.);
  let v=textureSampleLevel(field,s,uvw,0.);
  let m=select(v.rb,v.ga,z>=12.);
  return m*(m.x/.461);
}
// Resolve between the two planes that bracket the receiving surface,
// following the chief reflected ray. Interpolation at constant height
// double-images the narrow bright bands from moving wave fronts.
fn reflectedPower(field:texture_3d<f32>,s:sampler,q:vec2f,h:f32)->vec2f{
  let z=clamp(11.5+q.y*24.,.0,23.);
  let k=floor(z);
  let rise=1.5*f.sun.y/length(f.sun.xz);
  let dh=h-rise*fract(z);
  let a=reflectedSlice(field,s,q.x,dh,k);
  let b=reflectedSlice(field,s,q.x,dh+rise,min(k+1.,23.));
  let lo=1.-smoothstep(-.043,.094,dh);
  let hi=smoothstep(6.29,6.48,dh+rise);
  let power=mix(a,b,mix(mix(fract(z),1.,lo),.0,hi));
  return vec2f(power.x,clamp(power.y/max(.0001,power.x),.008,.999));
}
fn spin(v:vec2f,a:f32)->vec2f{
  let c=cos(a);let s=sin(a);return vec2f(c*v.x-s*v.y,s*v.x+c*v.y);
}
fn hash(p:vec2f)->f32{
  var a=fract(p.xyx*vec3f(.1031,.103,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
fn noise(p:vec2f)->f32{
  let i=floor(p);var a=fract(p);a=a*a*(3.-2.*a);
  return mix(mix(hash(i),hash(i+vec2f(1.,0.)),a.x),mix(hash(i+vec2f(0.,1.)),hash(i+1.),a.x),a.y);
}
fn ig(p:vec2f)->f32{return fract(52.982*fract(dot(p,vec2f(.06711056,.00583715))));}
fn canopyMaterial(id:u32)->bool{return id==25u||id==65u||id==70u;}
fn surfaceLayer(id:u32)->u32{
  // Layers are dense. Numbers 30..40 tag shading models on the geometry.
  if(id==70u){return 48u;}
  if(id==65u){return 45u;}
  if(id==66u){return 46u;}
  if(id==60u){return 44u;}
  if(id==55u){return 40u;}
  if(id>=56u||id==52u||id==53u||id==54u){return 0u;}
  if(id>=47u){return id-12u;}
  if(id==32u){return 2u;}
  if(id==46u){return 29u;}
  if(id>=41u && id<=45u){return id-11u;}
  if(id>=30u){return 0u;}
  return id;
}
fn reflectance(index:u32)->vec3f{
  if(index<=8u){
    let gain=array<f32,9>(1.,2.46,1.72,2.31,1.34,3.18,1.23,.94,1.);
    return vec3f(gain[index]);
  }
  if(index>=27u&&index<=34u){
    let scanned=array<vec3f,8>(vec3f(1.),vec3f(1.),vec3f(1.15,1.26,1.46),
      vec3f(2.13,3.02,4.53),vec3f(1.45,1.91,2.22),vec3f(1.14,1.23,1.52),
      vec3f(1.39,1.47,1.5),vec3f(2.79,3.09,3.64));
    return scanned[index-27u];
  }
  return vec3f(1.);
}
// A single projection has a one-pixel footprint. The display resolves
// several displaced samples, so leave a little more bandwidth for its
// reconstruction. The same footprint must drive cutout and colour.
fn paintWidth(id:u32,mode:u32)->f32{
  if(mode==1u){return .617;}
  if(id==16u||canopyMaterial(id)||id==40u||id==61u){return 1.;}
  // In the moving crowd, retain the shorter wavelength variation
  // of loom and hair resolved by the jittered raster. Skin and
  // coverage masks keep their original footprint.
  let weave=id==23u||id==51u||id==66u;
  let hair=id==52u;
  let width=select(.782,.743,mode==11u);
  return select(width,.584,weave||hair);
}
fn ndcToUv(p:vec2f)->vec2f{return p*vec2f(.5,-.5)+.5;}
fn viewDepth(depth:f32)->f32{
  return f.optic.y/(depth+(1.-depth)*f.optic.y/f.optic.z);
}
fn projectBack(uv:vec2f,z:f32)->vec3f{
  let p=f.inv*vec4f(uv*vec2f(2.,-2.)-vec2f(1.,-1.),z,1.);
  return p.xyz/p.w;
}
struct Screen { @builtin(position) h:vec4f, @location(0) uv:vec2f }
@vertex fn full(@builtin(vertex_index) i:u32)->Screen{
  let uv=vec2f(f32(i&1u)*2.,f32(i&2u));
  return Screen(vec4f(uv*vec2f(2.,-2.)-vec2f(1.,-1.),0.,1.),uv);
}
// The low cloud layer is in the same coordinate system as the city. A
// ray through a break in that layer lights the roofs, the lake, the bird
// and the intervening air. All four see the same advected coordinates.
// Keep the brighter upper air farther away than this first low bank.
fn upperWind(time:f32)->vec2f{
  let a=time*.0038;
  return vec2f(511.*sin(a),289.*(1.-cos(a)));
}
fn cloudHeight(ray:vec3f)->f32{
  let h=max(.0,ray.y-.17355);
  return 411.+1168.*h*h/(h+.123);
}
fn plateCoord(q:vec3f)->vec2f{
  let elevation=atan2(max(0.,q.y),max(.000001,length(q.xz)));
  // Preserve the vertical aspect of the lower clouds. Fog hides the
  // horizontal strip that falls below the photographic horizon.
  let altitude=max(.002,elevation-.07152805*(1.-smoothstep(.36,1.57,elevation)));
  return vec2f(.618652344+(atan2(q.x,-q.z)+.45992)/TAU,.5-altitude/PI);
}
fn skyPath(ray:vec3f,p:vec3f)->vec2f{
  let deck=cloudHeight(ray);
  let slope=max(.061*deck,deck-min(.86*deck,p.y));
  let q=ray.xz*slope+max(.0,ray.y)*(p.xz-upperWind(f.eye.w));
  return plateCoord(vec3f(q.x,ray.y*deck,q.y));
}
// A single sky survey does not extend indefinitely across the valley.
// Ease out the apparent parallax in the far districts to keep the cloud
// bank above the horizon. The light projection itself stays in metres.
fn skyStation(p:vec3f,t:f32)->vec3f{
  let wind=upperWind(t);
  let offset=p.xz-wind;
  let r=length(offset);
  let extension=max(0.,r-239.);
  let limited=min(r,239.)+extension/(1.+extension/173.);
  let q=wind+offset*(limited/max(1.e-5,r));
  return vec3f(q.x,min(78.,p.y),q.y);
}
// The same 3D cloud blocks the solar beam in the city, the mirror
// and the moving volume. The camera can pass through a shadow at a
// different time from the market below it. Coordinates are in metres.
const STORM_BASE=339.;
const STORM_DEPTH=216.;
const STORM_SPAN=1728.;
fn stormFlow(time:f32)->vec2f{return time*vec2f(4.271,-.133);}
fn stormCoordinate(xz:vec2f)->vec2f{
  return (xz+f.bank.xy-stormFlow(f.eye.w))/STORM_SPAN;
}
fn sunlightField(p:vec3f)->vec3f{
  let q=stormCoordinate(p.xz+f.bank.zw*(STORM_BASE-p.y));
  let uv=(vec2f(2050.,2562.)+fract(q)*384.)/vec2f(textureDimensions(panorama));
  return textureSampleLevel(panorama,envFilter,uv,0.).rgb;
}
// Four cumulative depths in a solar coordinate frame. Use the sun ray
// through the actual surface, even for water and reflected views.
// The shadow atlas follows the eye in multiples of 16 full texels.
 // Light stays fixed in world coordinates through every recenter. The
 // water camera has the same horizontal station as the direct view.
fn smokeOrigin()->vec2f{
  return floor(f.eye.xz*(7./160.)+.5)*(160./7.);
}
fn smokeWindow(p:vec3f)->f32{
  if(p.y>48.||f.embers.x<=0.){return 1.;}
  let q=p.xz-f.bank.zw*p.y-smokeOrigin();
  let radius=max(abs(q.x),abs(q.y));
  if(radius>=638.){return 1.;}
  let uv=(vec2f(1632.,3008.)+896.*(q/1280.+.5))/vec2f(textureDimensions(panorama));
  let field=textureSampleLevel(panorama,envFilter,uv,0.);
  let w=saturate((p.y-vec4f(1.,8.,17.,29.))/vec4f(7.,9.,12.,19.));
  let mass=dot(field,vec4f(1.,w.xyz)-w);
  return exp(-mass*(1.-smoothstep(572.,637.,radius)));
}
fn sunThroughCloud(p:vec3f)->f32{
  let fields=sunlightField(p);
  let insolation=fields.x;
  let strength=1.-smoothstep(272.,539.,p.y);
  // Forward scattering from the bright fringe slightly lifts the
  // incident illumination at a sun break. A dense bank extinguishes
  // the shaft before it reaches the lower haze.
  let covered=insolation*(.527+.473*insolation);
  return mix(1.,.027+.973*covered,f.weather.w*strength*select(1.,.366,f.sun.y>.6))*smokeWindow(p);
}
// A continuous angular warp concentrates samples in the forward field
// and near the ridge line. Derive the heading from the homogeneous row
// shared by the eye, reflection and the weather compute pass. The roll
// of the camera never tips the real cloud bank or its shadow.
fn skyHeading(camera:mat4x4f)->vec3f{
  let axis=vec2f(camera[0].w,camera[2].w);
  let norm=length(axis);
  let front=select(vec2f(0.,-1.),axis/max(.00001,norm),norm>.00001);
  return vec3f(front,.639*smoothstep(.143,.837,norm));
}
fn domeAddress(d:vec3f,heading:vec3f)->vec2f{
  let front=heading.xy;
  let radial=length(d.xz);
  let lateral=dot(d.xz,vec2f(-front.y,front.x));
  let advance=dot(d.xz,front);
  let k=heading.z;
  let a=atan2(lateral*sqrt(1.-k*k),advance-k*radial);
  let h=atan2(d.y,max(.0000001,radial));
  let t=saturate((h-.074)/1.49679633);
  let uv=vec2f(.5+a/TAU,t/(.468+.532*t));
  return vec2f(4100.,3076.)+uv*vec2f(2048.,576.);
}
fn angularSky(d:vec3f)->vec4f{
  if(d.y<.074){return vec4f(0.,0.,0.,1.);}
  // The projected point on the advecting deck stays fixed during a
  // turn. Direction ratios survive the parallax shear without division
  // by a near-horizontal ray or a second normalization.
  let reuse=f.survey.w<.5;
  let direction=d+select(vec3f(0.),f.drift.xyz,reuse)*(d.y/max(26.,STORM_BASE+68.-f.eye.y));
  let at=domeAddress(direction,select(skyHeading(f.clip),f.survey.xyz,reuse));
  return textureSampleLevel(panorama,envFilter,at/vec2f(textureDimensions(panorama)),0.);
}
fn lowerSky(d:vec3f,background:vec3f,ct:f32)->vec3f{
  let field=angularSky(d);
  let sky=mix(background,background*field.a+10.*field.rgb,f.weather.w);
  // A low sun still lights the dome overhead. Use the same incident
  // field on the lens, in the reflected cone, across a roof and in
  // the volume under water. Never scale the direct solar disc here.
  let slant=1.-smoothstep(.196,.6,f.sun.y);
  let diffuse=mix(vec3f(1.),vec3f(1.517,1.562,1.662),slant);
  return sky*diffuse;
}
// Flor's calibrated world. High clouds are behind the local, advected
// weather volume. A single sample covers the lens, reflection, froxel
// illumination and the directions integrated by the indirect light solver.
// The analytic solar disc has its own visibility. The probe has no direct beam.
const ICE_HEIGHT=4580.;
fn measuredUpper(d:vec3f)->vec3f{
  let p=skyStation(f.eye.xyz,f.eye.w);
  let shear=(p.xz-upperWind(f.eye.w))/max(100.,ICE_HEIGHT-p.y);
  let pin=smoothstep(.031,.247,length(d-f.sun.xyz));
  let view=d.xz+max(.0,d.y)*pin*shear;
  // Express the ray in Blender's east/north/up basis aligned to the beam.
  // Correct both bearing and elevation for the higher sun in the ports.
  let s=f.sun.xyz;
  let h=length(s.xz);
  let a=s.xz/max(.0001,h);
  let front=dot(view,a);
  let left=dot(view,vec2f(a.y,-a.x));
  let q=vec2f(h*front+s.y*d.y,h*d.y-s.y*front);
  let x=dot(q,vec2f(.78975997,-.613416));
  let z=dot(q,vec2f(.613416,.78975997));
  let latitude=atan2(max(0.,z),max(.000001,length(vec2f(x,left))));
  let longitude=atan2(left,x+1.e-8);
  let st=vec2f(fract(.5+(.625097171-longitude)/TAU),latitude/PI);
  let uv=(vec2f(2.)+vec2f(4096.,2048.)*st)/vec2f(textureDimensions(panorama));
  let value=textureSampleLevel(panorama,envFilter,uv,0.).rgb;
  return 1.58*value/max(vec3f(.046),1.-value);
}
fn skyTravel(d:vec3f)->vec3f{
  // Reproject the moving cloud instead of a fixed point at infinity.
  let clock=f.eye.w;
  let wind=upperWind(clock)-upperWind(clock-f.screen.w);
  let now=skyStation(f.eye.xyz,clock);
  let old=now-skyStation(f.oldEye.xyz,clock-f.screen.w)-vec3f(wind.x,0.,wind.y);
  let height=max(28.,select(cloudHeight(d),ICE_HEIGHT,f.sun.y>.6)-now.y);
  let fixed=1.-smoothstep(.014,.113,length(d-f.sun.xyz));
  let weight=smoothstep(.082,.164,d.y)*(1.-fixed);
  let advection=stormFlow(clock)-stormFlow(clock-f.screen.w);
  let travel=f.eye.xyz-f.oldEye.xyz-vec3f(advection.x,0.,advection.y);
  let weatherSize=1.-angularSky(d).a;
  let turn=mix(old/height,travel/max(47.,STORM_BASE+68.-f.eye.y),smoothstep(.076,.83,weatherSize));
  return d+turn*(d.y*weight);
}
// At the top of the local air volume, the engine uses the same
// atmosphere for the sky, the cloud lighting, rough surfaces and water.
// The direct astronomical disc is added once, outside the scattering.
fn upperAtmosphere(h:f32,cosine:f32)->vec3f{
  let u=sqrt(saturate(vec2f(.5-.5*cosine,h)));
  let pix=vec2f(.5,2704.5)+u*vec2f(383.,255.);
  let rgb=textureSampleLevel(panorama,envFilter,pix/vec2f(textureDimensions(panorama)),0.).rgb;
  return rgb/max(vec3f(.009),1.-rgb);
}
fn clearDome(d:vec3f)->vec3f{
  let air=upperAtmosphere(d.y,dot(d,f.sun.xyz));
  if(f.sun.y<=.6){return air*vec3f(.717,.906,1.147);}
  let high=measuredUpper(d)*2.76;
  return mix(air*vec3f(.721,.877,1.135),high,.912*smoothstep(.018,.141,d.y));
}
// The lake integrates the solar disc over the resolved microfacets
// at the point of reflection. Sampling it again on the planar texture
// gave bright duplicate smears even behind a shadowed wave.
fn daylightSky(d:vec3f,solarDisc:f32)->vec3f{
  let ct=saturate(dot(d,f.sun.xyz));
  let radius=length(d-f.sun.xyz);
  let disc=solarDisc*(1.-smoothstep(.0041,.00587,radius));
  let day=f.sun.y>.6;
  let edge=select(.00212,.0041,day)/(.000397+radius*radius);
  let dome=clearDome(d);
  let solar=(edge+select(83.,107.,day)*disc)*f.weather.z*sunThroughCloud(f.eye.xyz);
  let color=select(vec3f(1.,.781,.492),vec3f(1.,.96,.909),day);
  return lowerSky(d,dome,ct)+color*solar;
}
fn skyColor(d:vec3f)->vec3f{return daylightSky(d,1.);}
// Integrate the oblique path back from a wave to the first cloud.
// Outside the camera frustum there is no froxel volume. The exponential
// columns have closed integrals, with the inversion treated as a finite
// slab. A horizontal ray approaches the density times the path length.
fn aboveWater(origin:vec3f,r:vec3f)->vec3f{
  let daylight=f.sun.y>.6;
  let background=daylightSky(r,.0)*select(1.,1.105,daylight);
  let up=max(.01,r.y);
  let cloud=1.-angularSky(r).w;
  let stop=mix(1028.,STORM_BASE+68.,smoothstep(.06,.89,cloud));
  let path=min(AIR_END,stop/up);
  let top=up*path;
  let heights=vec3f(686.33,207.9,24.21);
  let volume=heights*(1.-exp(-top/heights))/up;
  let slab=min(121.,top)/up;
  let depth=f.air.z*vec3f(.000161*volume.x,
     .000213*volume.y+.000027*slab,.000423*volume.z+.000192*slab+.000079*volume.y);
  let tau=max(.00001,depth.x+depth.y+depth.z);
  // Separate angular lobes for air, suspended earth and the humid
  // boundary layer. The reflected sun travels through the same bank
  // that lights the city. Sample its shadows at three representative
  // depths, biased towards the denser layer above the mirror plane.
  let light=.428*sunThroughCloud(origin+r*(slab*.255))+
            .339*sunThroughCloud(origin+r*(slab*.805))+
            .233*sunThroughCloud(origin+r*(path*.531));
  let mu=dot(r,f.sun.xyz);
  let solar=sunSpectrum()*(f.params.y*light);
  let rayleigh=vec3f(.387,.755,1.431)*(.05968*(1.+mu*mu))*solar;
  let wide=solar*.06612/pow(1.168921-.822*mu,1.5);
  let wet=solar*.02992/pow(1.481636-1.388*mu,1.5);
  let dome=throughWindow(vec3f(0.,1.,0.),1.);
  let land=mix(vec3f(.119,.163,.165),vec3f(.32,.243,.153),sunThroughCloud(origin));
  let diffuse=mix(land,dome,.5+.39*up);
  let gas=(.5*(land+dome)*(.645+.355*light)+rayleigh)*vec3f(.751,.928,1.037);
  let earth=(diffuse*(.942+.058*light)+wide)*vec3f(.946,.95,.923);
  let vapour=.971*diffuse+wet;
  let inscatter=(depth.x*gas+depth.y*earth+depth.z*vapour)/tau;
  let transfer=exp(-tau*vec3f(.902,1.,1.164));
  let result=background*transfer+inscatter*(1.-exp(-tau));
  return mix(background,result,saturate(f.air.y));
}
fn aerial(col:vec3f,d:vec3f,s:f32,height:f32)->vec3f{
  let mu=saturate(dot(d,f.sun.xyz));
  let fall=exp(-max(height,0.)*.0138);
  let density=.000282+.00081*fall;
  var haze=vec3f(.294,.41,.607)+vec3f(1.,.658,.321)*(.159*pow(mu,3.)+1.242*pow(mu,9.));
  if(f.sun.y>.6){haze=vec3f(.313,.471,.688)+vec3f(1.,.959,.89)*(.151*pow(mu,3.)+.498*pow(mu,9.));}
  // The camera integrates to the far side of the valley.
  // Reflections still see the whole path to the virtual eye.
  let start=mix(12.,AIR_END,select(0.,saturate(f.air.y),f.screen.z==1.));
  let trans=exp(-max(0.,s-start)*density*vec3f(.856,.984,1.135));
  return mix(haze,col,trans);
}

// Directional wind access, relative depth, silt and local wind bend.
fn lakeConditions(q:vec2f)->vec4f{
  let limit=max(abs(q.x),abs(q.y));
  let open=vec4f(.991,.937,.164,.5);
  if(limit>=762.){return open;}
  let texel=vec2f(2560.,2688.)+(.5+q/1536.)*1344.;
  let data=textureSampleLevel(panorama,envFilter,texel/vec2f(textureDimensions(panorama)),0.);
  return mix(data,open,smoothstep(697.,762.,limit));
}
// Locate the nearest overhang or submerged solid. Normals point
// outwards. Fade the outer ring before the upward frustum is clipped.
fn shoreContact(q:vec2f)->vec4f{
  let full=f.focus.w>1.5;
  let height=select(8.5,15.,full);
  if(f.focus.w<.5||f.shallows.z<=0.||f.focus.y>=height){return vec4f(0.);}
  let axis=vec2f(f.clip[0].w,f.clip[2].w);
  let centre=floor(4.*(f.focus.xz+select(4.,6.,full)*axis)+.5)*.25;
  let p=q-centre;
  let far=max(abs(p.x),abs(p.y));
  let radius=select(9.,16.,full);
  if(far>radius-.1){return vec4f(0.);}
  let fade=(1.-smoothstep(radius-3.19,radius-.16,far))*(1.-smoothstep(.649*height,height-.01,f.focus.y));
  let at=vec2f(6848.,3456.)+p*32.;
  let t=textureSampleLevel(panorama,envFilter,at/vec2f(textureDimensions(panorama)),0.);
  return fade*vec4f(t.xy,1.-2.*t.zw);
}
fn surfaceBand(q:vec2f,b:u32)->vec4f{
  let period=array<f32,4>(92.31,23.83,6.037,1.653)[b];
  let tile=vec2f(7460.,2676.)+vec2f(vec2u(b&1u,b>>1u))*264.;
  let at=tile+fract(q/period)*256.+.5;
  let value=textureSampleLevel(panorama,envFilter,at/vec2f(textureDimensions(panorama)),0.);
  return (value-.5)/vec4f(.143,.143,.143,.122);
}
// A pencil on the water lighting lattice is 42 to 75 mm wide.
// Only bands common to both the lattice and the eye remain coherent.
// The unresolved part carries energy into the angular spread instead.
fn phaseSlope(q:vec2f,angle:f32,j:u32,stream:vec2f)->vec2f{
  let h=surfaceBand(spin(q,angle),j);
  let g=spin(h.xy,-angle);
  let steep=1.+clamp(.147*h.b+.171*h.a,-.38,.737);
  return g*steep*(1.+.168*square(dot(g,stream))/(.4+dot(g,g)));
}
fn gravityLight(q:vec2f,water:vec4f,margin:f32,fetch:f32)->vec2f{
  let lee=lakeConditions(q);
  let stream=normalize(vec2f(.914,.406));
  let qs=vec2f(dot(q,stream),dot(q,vec2f(-stream.y,stream.x)));
  let front=qs-f.eye.w*vec2f(1.293,.042);
  let open=noise(front*vec2f(.0053,.0191));
  let band=noise(front*vec2f(.0411,.114)+vec2f(.83,-.15)*open);
  let gust=noise(front*vec2f(.113,.331)+vec2f(band*.86,open*.47)+.411*water.xy);
  let strength=smoothstep(.312,.817,.523*open+.307*band+.323*gust);
  let wind=spin(stream,(lee.a-.5)*1.174+(open-.5)*.648+(band-.5)*.215);
  let wide=smoothstep(.31,.98,lee.g);
  let reach=.37+.383*sqrt(lee.r)+.46*lee.r;
  let exposed=mix(.139,1.37,wide)*(.317+.878*strength);
  let blast=water.w*1.61+.317*smoothstep(.041,.213,length(water.xy));
  let force=mix(.281,1.53,pow(strength,1.276));
  let breeze=clamp(force*reach+blast,.132,1.87)*(.63+.37*smoothstep(.0,2.13,margin))*f.lake.x;
  let jitter=q+.062*vec2f(1.41*open+band,gust+.12*band)-.053*water.xy;
  let longWave=phaseSlope(jitter,.184,0u,wind);
  let shortWave=phaseSlope(jitter,-.357,1u,wind);
  let wake=saturate(3.41*water.w+2.91*length(water.xy));
  let base=mix((.514+.624*sqrt(strength))*(.594+.59*sqrt(lee.x)),1.229,wake);
  let wave=water.xy*(base*fetch*f.lake.x);
  return wave+.0273*exposed*longWave+.0297*breeze*shortWave;
}
// The first lobe points straight up, then east, west, north and south.
// Each lookup is in linear radiance. Weight the horizontal lobes with
// squared projected length for a continuous derivative at the seams.
fn skyLobe(tile:vec2f,i:f32)->vec4f{
  let origin=vec2f(3076.+88.*i,2564.);
  let uv=(origin+fract(tile)*80.)/vec2f(textureDimensions(panorama));
  let light=textureSampleLevel(panorama,envFilter,uv,0.);
  return vec4f(3.5*light.rgb,light.w);
}
fn skyIrradiance(p:vec3f,n:vec3f)->vec4f{
  let tile=stormCoordinate(p.xz);
  let shift=n.xz*(clamp(p.y,.0,115.)/STORM_SPAN);
  let up=skyLobe(tile,.0);
  let x=skyLobe(tile-shift,select(2.,1.,n.x>.0));
  let z=skyLobe(tile-shift,select(3.,4.,n.z>.0));
  return up*n.y*n.y+x*n.x*n.x+z*n.z*n.z;
}

// Mean incident radiance over the unoccluded part of a cosine lobe.
// The equivalent projected solid angle is pi times the opening. The
// caller supplies visibility once, independently of angular colour.
fn throughWindow(axis:vec3f,opening:f32)->vec3f{
  let uv=axis.xz/max(.001,abs(axis.x)+max(.0,axis.y)+abs(axis.z));
  let oct=vec2f(uv.x+uv.y,uv.x-uv.y);
  let w=5.*saturate((opening-.056)/.944);
  let low=min(4.,floor(w));
  let pixel=vec2f(4096.5+40.*low,3784.5)+19.5*(1.+oct);
  let inv=1./vec2f(textureDimensions(panorama));
  let a=textureSampleLevel(panorama,envFilter,pixel*inv,0.);
  let b=textureSampleLevel(panorama,envFilter,(pixel+vec2f(40.,0.))*inv,0.);
  return 4.*mix(a.rgb,b.rgb,w-low);
}

// Integrated microfacet response of the real sky at this time. The
// reflectance width is measured in alpha, not perceptual roughness.
// Four overlapping solid angles share the sky's world coordinates.
fn reflectedDome(r:vec3f,a:f32)->vec3f{
  let w=clamp(log2(max(.032,a)*31.25)*.72704,.0,3.);
  let low=min(2.,floor(w));
  let polar=vec2f(.5+atan2(r.x,r.z)/TAU,asin(saturate(r.y))*(2./PI));
  let point=vec2f(4100.+200.*low,3716.)+polar*vec2f(192.,64.);
  let scale=1./vec2f(textureDimensions(panorama));
  let l=textureSampleLevel(panorama,envFilter,point*scale,0.);
  let h=textureSampleLevel(panorama,envFilter,(point+vec2f(200.,0.))*scale,0.);
  return 6.*mix(l.rgb,h.rgb,w-low);
}
fn lastSun(p:vec3f)->vec4f{
  let uv=fract(stormCoordinate(p.xz));
  let at=vec2f(7428.,3300.)+uv*384.;
  return textureSampleLevel(panorama,envFilter,at/vec2f(textureDimensions(panorama)),0.);
}

// Two world-aligned grids transport newly reflected sunlight. The
// smaller grid resolves doorways and groups of people. The larger grid
// carries the colour of roofs into adjacent courts. Moving the eye only
// reveals new cells at the margins. Existing cells never slide around.
fn lightSpacing(fine:bool)->vec3f{
  return select(vec3f(3.125,3.125,2.5),vec3f(.756,.756,.73),fine);
}
fn lightStart(fine:bool)->vec3f{
  let lead=(f.eagle.xz-f.focus.xz);
  let dir=lead*inverseSqrt(.78+dot(lead,lead));
  let centre=f.focus.xz+dir*select(18.,7.81,fine);
  let altitude=select(0.,max(.0,f.focus.y-6.26),fine);
  return floor(vec3f(centre,altitude)/lightSpacing(fine))-vec3f(32.,32.,0.);
}
fn lightCell(x:vec2f,h:f32)->vec2f{
  let y=floor(h*.125);
  return vec2f(6144.,2560.)+vec2f(h-8.*y,y)*64.+x;
}
fn lightLayer(q:vec3f,n:vec3f,fine:bool)->vec4f{
  let count=select(12.,20.,fine);
  let pos=clamp(q,vec3f(.51),vec3f(63.49,63.49,count-.51));
  let z=pos.z-.5;
  let depth=floor(z)+select(20.,0.,fine);
  let pixel=1./vec2f(textureDimensions(panorama));
  let a=lightCell(pos.xy,depth)*pixel;
  let b=lightCell(pos.xy,min(depth+1.,select(31.,19.,fine)))*pixel;
  let band=vec2f(512.,0.)*pixel;
  let radiance=mix(textureSampleLevel(panorama,envFilter,a,0.),textureSampleLevel(panorama,envFilter,b,0.),fract(z));
  let direction=mix(textureSampleLevel(panorama,envFilter,a+band,0.),textureSampleLevel(panorama,envFilter,b+band,0.),fract(z));
  let moment=direction.xyz*2.-1.;
  // First two moments of incoming radiance against a clamped cosine.
  // Keep an isotropic component for paths around the corner.
  let along=dot(n,moment);
  let lobe=max(.0,.25+.507*along+.157*(3.*along*along-dot(moment,moment)));
  let light=radiance.xyz*(6.3*lobe);
  let border=abs(pos.xy-32.);
  let reach=smoothstep(-.21,1.63,q.z)*(1.-smoothstep(24.,31.1,max(border.x,border.y)))*(1.-smoothstep(count-4.5,count-.7,q.z));
  return vec4f(light,radiance.a*reach);
}
fn reflectedSunlight(p:vec3f,n:vec3f,ng:vec3f)->vec4f{
  if(f.focus.w<.5||p.y<-.11||p.y>max(30.,f.focus.y+9.)||distance(f.focus.xz,p.xz)>129.){return vec4f(0.);}
  let outer=(p+ng*.774).xzy/lightSpacing(false)-lightStart(false);
  let inner=(p+ng*.264).xzy/lightSpacing(true)-lightStart(true);
  let small=lightLayer(inner,n,true);
  let large=lightLayer(outer,n,false);
  let w=small.w+large.w*(1.-small.w);
  return vec4f(small.rgb*small.w+large.rgb*(large.w*(1.-small.w)),w);
}
