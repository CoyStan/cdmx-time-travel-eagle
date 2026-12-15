// A softened projection of each standing silhouette at the distances
// where the near dynamic map no longer supports individual people.
// Receiver positions are reconstructed at the visible surface. The
// shadow can follow steps and thresholds without painting the air.
@group(1) @binding(0) var<uniform> arrivals:array<vec4f,1024>;
@group(1) @binding(1) var opaqueZ:texture_depth_2d;
@group(1) @binding(2) var skinIndex:texture_2d<u32>;
@group(1) @binding(3) var incoming:texture_2d<f32>;
struct Footprint{
  @builtin(position) h:vec4f,
  @location(0) @interpolate(flat) foot:vec4f,
  @location(1) @interpolate(flat) flight:vec2f,
}
@vertex fn shadowEnvelope(@builtin(instance_index) i:u32,@builtin(vertex_index) j:u32)->Footprint{
  let foot=arrivals[i];
  let position=foot.xyz;
  let scale=foot.w;
  let sun=f.sun.xyz;
  // Bound the low-sun tail to the scale of a courtyard rather than
  // stretching across a district. Follow the exact slope in the fragment.
  let toe=f.clip*vec4f(position,1.);
  let offset=-sun.xz/max(.24,sun.y)*(scale*1.652);
  let end=f.clip*vec4f(position+vec3f(offset.x,0.,offset.y),1.);
  let range=distance(position,f.eye.xyz);
  let coverage=smoothstep(13.,31.,range)*(1.-smoothstep(395.,448.,range));
  let pixel=range/max(1.,f.optic.x);
  let radius=(.705+.48*pixel)*scale;
  let closest=min(toe.w,end.w)-radius;
  if(max(toe.w,end.w)< -radius||coverage<.0002){
    return Footprint(vec4f(-2.,-2.,.5,1.),foot,vec2f(0.));
  }
  var lo=vec2f(-1.);
  var hi=vec2f(1.);
  if(closest>.05){
    let a=toe.xy/toe.w;
    let b=end.xy/end.w;
    let span=(vec2f(2.*f.optic.x)/f.screen.xy+max(abs(a),abs(b)))*radius/closest;
    lo=max(lo,min(a,b)-span);
    hi=min(hi,max(a,b)+span);
  }
  if(any(lo>=hi)){return Footprint(vec4f(-2.,-2.,.5,1.),foot,vec2f(0.));}
  let corner=array<vec2f,6>(vec2f(0.),vec2f(0.,1.),vec2f(1.),vec2f(0.),vec2f(1.),vec2f(1.,0.))[j];
  return Footprint(vec4f(mix(lo,hi,corner),.5,1.),foot,vec2f(coverage,pixel));
}
@fragment fn processionShadow(v:Footprint)->@location(0) vec4f{
  let xy=vec2i(v.h.xy);
  let id=(textureLoad(skinIndex,xy,0).x>>24u)-1u;
  let receiver=id<=3u||id==6u||id==8u||(id>=11u&&id<=14u)||id==32u||id==88u||
    (id>=41u&&id<=46u)||id==62u||id==63u||(id>=67u&&id<=70u);
  if(!receiver){discard;}
  let p=projectBack(v.h.xy/f.screen.xy,textureLoad(opaqueZ,xy,0));
  let scale=v.foot.w;
  let local=(p-v.foot.xyz)/scale;
  if(local.y>1.75||local.y< -1.1){discard;}
  let sun=f.sun.xyz;
  let axial=-dot(local.xz,sun.xz)/max(.0001,dot(sun.xz,sun.xz));
  let t=clamp(axial,.0,clamp((1.69-local.y)/max(.09,sun.y),.0,7.2));
  let height=local.y+t*sun.y;
  let miss=length(local.xz+t*sun.xz);
  let area=v.flight.y/scale;
  let fuzz=.041+.042*t+.52*area;
  let girth=.146+.096*smoothstep(.153,.737,height)-.126*smoothstep(1.308,1.611,height);
  let body=(1.-smoothstep(girth-fuzz,girth+fuzz,miss))*smoothstep(-.28,.139,height)
    *(1.-smoothstep(1.59,1.79,height));
  let base=exp(-9.71*dot(local.xz,local.xz)-16.*local.y*local.y);
  let light=textureLoad(incoming,xy,0).rgb;
  let daylight=smoothstep(.102,.671,dot(light,vec3f(.213,.716,.071)));
  let opacity=(base*.451+body*(.146+.548*daylight))*v.flight.x;
  return vec4f(.024,.027,.032,min(.735,opacity));
}
