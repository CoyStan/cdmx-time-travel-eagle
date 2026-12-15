// Above a doorway the roll of a thermal can be thinner than one
// logarithmic step in the valley volume. Carry this part of the mass
// with moving parcels. Each parcel is a compact 3D ellipsoid. The
// rasterised rectangle only bounds the ray intersection.
@group(1) @binding(5) var chimneyAir:texture_3d<f32>;
// A parcel sees the integrated air up to its own depth. The background
// often extends to a distant peak or the sky beyond the same roofline.
fn throughAir(colour:vec3f,uv:vec2f,d:f32)->vec3f{
  let limit=.5/vec3f(textureDimensions(chimneyAir));
  let q=clamp(vec3f(uv,airSlice(d)),limit,1.-limit);
  let air=textureSampleLevel(chimneyAir,envFilter,q,0.);
  let path=smoothstep(116.,1618.,d);
  let trans=pow(vec3f(max(.000004,air.a)),1.+path*vec3f(-.098,0.,.164));
  return mix(colour,colour*trans+air.rgb,saturate(f.air.y));
}
@fragment fn stoveSmoke(v:Air)->@location(0) vec4f{
  shadowPixel=v.h.xy;
  return incense(v).color;
}
const THERMAL_STEPS=PARCEL_COUNTu;
struct Thermal{
  @builtin(position) h:vec4f,
  @location(0) @interpolate(flat) centre:vec4f,
  @location(1) @interpolate(flat) axis:vec4f,
  @location(2) @interpolate(flat) flow:vec4f,
  @location(3) @interpolate(flat) extinction:vec4f
}
@vertex fn convectionTail(@builtin(instance_index) slot:u32,@builtin(vertex_index) v:u32)->Thermal{
  return tailShape(slot,v,false);
}
fn tailShape(slot:u32,v:u32,sunward:bool)->Thermal{
  var out:Thermal;
  out.h=vec4f(-2.,-2.,0.,1.);
  let p=particles[slot/THERMAL_STEPS];
  if(p.style.w!=1.||f.embers.x<=0.){return out;}
  let size=p.style.x;
  let seed=p.style.z%64.;
  let family=floor(p.style.z/64.);
  let load=exhaustMass(family,seed);
  let t=f.eye.w;
  let fire=select(smoothstep(.466,.72,size),.85,family<1.);
  let range=length(p.p.xyz-f.eye.xyz);
  let furnace=smoothstep(1.,3.,family);
  let endAt=mix(368.,823.,fire)+furnace*145.;
  if(range>endAt||p.p.y< -1.){return out;}
  let phase=t*.29-dot(p.p.xz,vec2f(.071,.049));
  let drift=vec2f(.84,.518)+vec2f(.073*sin(phase),.134*cos(.57*phase+seed*.39));
  let crosswind=vec2f(-drift.y,drift.x);
  let wind=drift*p.v.w;
  let rise=p.v.y;
  let rate=p.p.w;
  // Match the retarded time and tangent of the lower plume. Above
  // the first few metres vertical speed falls as the air cools. The
  // horizontal component remains, flattening the trail in the wind.
  // Bursts of hotter exhaust can stay above adjacent roofs after
  // the softer, cooler wisps have already been lost in the draft.
  let limit=1.891+.438*sin(seed*1.31)+.443*fire+.518*furnace;
  let life=rise*limit*(1.+.48*limit)/rate;
  let index=f32(slot%THERMAL_STEPS);
  let u=fract(t/life+seed*.117+index/f32(THERMAL_STEPS));
  let age=u*life;
  let start=t-age;
  let hot=(sqrt(1.+1.92*age*rate/rise)-1.)/.96;
  let height=hot*rise;
  let slope=(1.+.96*hot);
  let speed=rate/slope;
  let fade=smoothstep(.126,.542,hot)*(1.-smoothstep(.394,1.,u));
  let power=.611+.531*sin(.793*seed+.187*start)+.163*cos(.391*start-seed);
  let strength=p.style.y*(.12+1.411*max(.0,power))*(1.-smoothstep(.651*endAt,endAt,range));
  if(strength*fade<.013){return out;}
  let roll=start*1.971+seed;
  let gust=sin(start*.666+seed*.22);
  let r=.124+.215*size+.213*height;
  let width=r*(1.077+.118*sin(roll)+.103*gust);
  let pushing=wind*height*(.489+.511*hot);
  let driftX=(.863*gust+.527*cos(roll*.39-seed)+.331*sin(roll*.863))*r;
  let axis=p.v.xz*(1.-exp(-5.7*height))+pushing+driftX*crosswind;
  let centre=p.p.xyz+vec3f(axis.x,height+.317*r*sin(roll),axis.y);
  let along=wind*(.489+1.022*hot);
  let flow=vec3f(along.x,1.,along.y)*speed;
  let tangent=unit(flow+vec3f(.217*sin(roll),.191*gust,.267*cos(roll)));
  let stride=length(flow)*life/f32(THERMAL_STEPS);
  let reach=max(1.164*width,1.056*stride);
  let corner=array<vec2f,6>(vec2f(0.),vec2f(1.,0.),vec2f(1.),vec2f(0.),vec2f(1.),vec2f(0.,1.))[v];
  if(sunward){
    let shear=f.sun.xz/f.sun.y;
    let loc=centre.xz-shear*centre.y-smokeOrigin();
    let skew=tangent.xz-shear*tangent.y;
    let broad=square(width)+1.4+.00174*square(centre.y);
    let major=square(reach/width);
    let size=sqrt(broad*(1.+shear*shear+(major-1.)*skew*skew));
    let cell=loc+size*(2.*corner-1.);
    out.h=vec4f(cell*vec2f(1./640.,-1./640.),.5,1.);
  }else{
    let clip=f.clip*vec4f(centre,1.);
    if(clip.w+reach<f.optic.y){return out;}
    let safe=max(f.optic.y,clip.w-reach);
    let far=max(safe,clip.w+reach);
    let extent=2.*f.optic.x*reach/f.screen.xy;
    let lo=clip.xy-extent;
    let hi=clip.xy+extent;
    let left=max(vec2f(-1.),min(lo/safe,lo/far));
    let right=min(vec2f(1.),max(hi/safe,hi/far));
    if(any(left>=right)){return out;}
    let depth=f.optic.y*(f.optic.z-safe)/(safe*(f.optic.z-f.optic.y));
    out.h=vec4f(mix(left,right,corner),saturate(depth),1.);
  }
  out.centre=vec4f(centre,width);
  out.axis=vec4f(tangent,width/reach-1.);
  out.flow=vec4f(flow,seed+start*.216);
  // Account for the changing parcel spacing. Conserve smoke as the
  // radius grows and parcels start to overlap along the same ray.
  let overlap=stride/reach;
  let dilution=(.861+.449*fire+.283*furnace)/(1.+.058*height);
  let flux=fade*strength*overlap*dilution*f.embers.x*(1.612+.761*load);
  out.extinction=vec4f(flux,roll+age*.376,age,load);
  return out;
}
// For density (1 - r^2)^2 the integral has a closed form. Clip both
// endpoints, including the case where the observer is inside the core.
fn massTo(t:f32)->f32{
  let x=clamp(t,-1.,1.);
  let sq=x*x;
  return .5+.9375*x*(1.+sq*(-2./3.+.2*sq));
}
fn compressTail(p:vec3f,axis:vec4f)->vec3f{
  return p+axis.xyz*(axis.w*dot(axis.xyz,p));
}
@fragment fn risingSmoke(v:Thermal)->@location(0) vec4f{
  shadowPixel=v.h.xy;
  let uv=v.h.xy/f.screen.xy;
  let dir=unit(projectBack(uv,0.)-f.eye.xyz);
  let o=compressTail(f.eye.xyz-v.centre.xyz,v.axis);
  let d=compressTail(dir,v.axis);
  let inv=1./dot(d,d);
  let distanceToCentre=-dot(o,d)*inv;
  let r=v.centre.w;
  let q=(o+distanceToCentre*d)/r;
  let halfSq=1.-dot(q,q);
  if(halfSq<=0.){discard;}
  let span=r*sqrt(halfSq*inv);
  let depth=textureLoad(front,vec2i(v.h.xy),0);
  let scene=length(projectBack(uv,depth)-f.eye.xyz);
  let last=min(scene,distanceToCentre+span);
  let first=max(0.,distanceToCentre-span);
  if(first>=last){discard;}
  let near=massTo((first-distanceToCentre)/span);
  let far=massTo((last-distanceToCentre)/span);
  let depthToArc=(first+last)*.5;
  let point=f.eye.xyz+dir*depthToArc;
  let space=q+d*((depthToArc-distanceToCentre)/r);
  let phase=v.extinction.y;
  // Perturb the moving material in its own frame. At the edge of a
  // rolling parcel a small shear turns a fold back into the faster core.
  let cell=vec3f(spin(space.xz,.219*phase+space.y),space.y+dot(space.xz,space.xz)*.491);
  let field=cell*vec3f(2.811,2.674,1.921)+v.flow.w;
  let eddy=vortex(field+vec3f(.187,-.141,.209)*phase);
  let bend=vortex(field.zxy*2.374+eddy.yzx*1.48);
  let lace=vortex(field*5.897+1.727*eddy.xyz+bend.wxy*1.571);
  let plume=.436+eddy.w+.67*bend.x+.383*lace.z;
  let shell=halfSq*halfSq*(span/r)*(far-near);
  let amount=shell*(.038+.46*smoothstep(.0,.617,plume)+1.627*smoothstep(.28,1.22,plume));
  let tau=amount*v.extinction.x;
  if(tau<.0019){discard;}
  let lit=smokeLight(point);
  let mu=dot(dir,f.sun.xyz);
  let sunDir=compressTail(f.sun.xyz,v.axis);
  let facing=dot(space,sunDir);
  let center=-facing/dot(sunDir,sunDir);
  let closest=space+center*sunDir;
  let h2=max(.000001,1.-dot(closest,closest));
  let ht=sqrt(h2/dot(sunDir,sunDir));
  let path=h2*h2*ht*(1.-massTo(-center/ht));
  let transmission=exp(-(1.246*path+.236*tau)*v.extinction.x);
  let rim=.37/pow(max(.117,1.438-1.315*mu),1.42);
  let lobe=.049+.076*rim+.017*mu*mu;
  let direct=sunSpectrum()*f.params.y*lit*lobe;
  let diffuse=vec3f(.221,.282,.393)*(.919+.312*eddy.x-.158*path);
  // Soot attenuates the exterior skylight within the core. The
  // clean, sunlit edges carry the bright forward lobe of the steam.
  let back=pow(saturate(mu),6.);
  let albedo=vec3f(1.)-v.extinction.w*vec3f(.801,.866,.924);
  let primary=direct*mix(albedo,vec3f(1.,.963,.882),.58*back);
  let scatter=diffuse*albedo+primary*(.221+.836*transmission);
  let color=throughAir(scatter,uv,depthToArc);
  let opacity=1.-exp(-tau*.637);
  return vec4f(color,opacity);
}

// Solar optical depth above four different altitudes. A ray through the
// centre of a plume at dawn can terminate on a wall or a street several
// houses away. The calculation uses the same wind, buoyancy, release
// times and ellipsoids as the eye. Each layer clips a different length.
@vertex fn againstSun(@builtin(instance_index) slot:u32,@builtin(vertex_index) v:u32)->Thermal{
  return tailShape(slot,v,true);
}
@fragment fn soot(v:Thermal)->@location(0) vec4f{
  let loc=smokeOrigin()+(v.h.xy/896.-.5)*1280.;
  let o=compressTail(vec3f(loc.x,.0,loc.y)-v.centre.xyz,v.axis);
  let d=compressTail(f.sun.xyz,v.axis);
  let inv=1./dot(d,d);
  let distanceToCentre=-dot(o,d)*inv;
  let width=v.centre.w;
  // Convolve with a receiver footprint and the penumbra of the sun.
  // Keep the integral of a thin plume as its support broadens.
  let r2=square(width)+1.394+.00173*square(v.centre.y);
  let chord=1.-dot(o+distanceToCentre*d,o+distanceToCentre*d)/r2;
  if(chord<=.0){discard;}
  let span=sqrt(chord*inv*r2);
  let mass=chord*chord*(span*width*width/(r2*sqrt(r2)));
  let s=(distanceToCentre-vec4f(1.,8.,17.,29.)/f.sun.y)/span;
  let x=clamp(s,vec4f(-1.),vec4f(1.));
  let value=.5+.9375*x*(1.+x*x*(-2./3.+.2*x*x));
  return value*(.439*v.extinction.x*mass);
}
