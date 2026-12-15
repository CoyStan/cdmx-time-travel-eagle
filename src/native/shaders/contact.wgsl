// Horizon search in camera space. Pick the lower depth gradient on either
// side of the receiver to keep normals intact at silhouettes.
@group(1) @binding(0) var sceneZ:texture_depth_2d;
fn sampleZ(p:vec2i)->f32{
  return viewDepth(textureLoad(sceneZ,clamp(p,vec2i(0),vec2i(f.screen.xy)-1),0));
}
fn pointAt(p:vec2i,z:f32)->vec3f{
  return vec3f((vec2f(p)+.5-f.screen.xy*.5)*z/f.optic.x,z);
}
fn tangentAt(p:vec2i,c:vec3f,axis:vec2i)->vec3f{
  let left=sampleZ(p-axis);let right=sampleZ(p+axis);
  let forward=abs(right-c.z)<abs(left-c.z);
  return select(c-pointAt(p-axis,left),pointAt(p+axis,right)-c,forward);
}
fn obscured(c:vec3f,n:vec3f,dir:vec2f,span:f32,r:f32,seed:f32,center:vec2i)->f32{
  var h=0.;
  let inv=1./(r*r);
  for(var j=0;j<5;j++){
    let t=(f32(j)+seed)*.202;
    let offset=vec2i(round(dir*(1.33+t*t*span)));
    let at=center+offset;
    let z=sampleZ(at);
    let d=pointAt(at,z)-c;
    let d2=max(1e-6,dot(d,d));
    // Height of the nearest raised horizon in this sector.
    let angle=max(0.,dot(n,d)*inverseSqrt(d2)-.062);
    let falloff=saturate(1.-inv*d2);
    h=max(h,angle*falloff);
  }
  return h;
}
@fragment fn contact(v:Screen)->@location(0) vec2f{
  let pos=vec2i(v.h.xy)*2;
  let seed=ig(vec2f(pos)+vec2f(35.,19.)*(f.sun.w%8.));
  let z=sampleZ(pos);
  if(z>248.){return vec2f(1.,z);}
  let center=pointAt(pos,z);
  let tx=tangentAt(pos,center,vec2i(1,0));
  let ty=tangentAt(pos,center,vec2i(0,1));
  let n=unit(cross(ty,tx));
  let radius=clamp(.94+.069*z,1.05,6.27);
  let span=min(126.,f.optic.x*radius/z);
  let theta=PI*seed/3.;
  var dir=vec2f(cos(theta),sin(theta));
  var integral=0.;
  for(var j=0;j<3;j++){
    let dist=fract(seed*7.97+.3299*f32(j));
    integral+=obscured(center,n,dir,span,radius,dist,pos);
    integral+=obscured(center,n,-dir,span,radius,1.-dist,pos);
    dir=vec2f(dir.x*.5-dir.y*.866025,dir.x*.866025+dir.y*.5);
  }
  let vis=exp(-integral*.386*f.post.x);
  return vec2f(mix(vis,1.,smoothstep(138.,248.,z)),z);
}
