// A review adapter with unusually large attachment limits can decouple
// raster coverage from irradiance. Keep every varying and every gradient
// in floating point. Partial quads at a silhouette must retain the
// gradients of *their own triangle*, never those of the background.
struct Hit {
  @location(0) point:vec4f,
  @location(1) normal:vec4f,
  @location(2) motion:vec4f,
  @location(3) rim:vec4f,
  @location(4) pigment:vec4f,
  @location(5) uv:vec4f,
  @location(6) dx:vec4f,
  @location(7) dy:vec4f,
}
fn intersection(v:VS,g:Differentials)->Hit{
  let flags=1u+v.flags.x+((v.flags.y&255u)<<8u)+(v.flags.y&16711680u);
  return Hit(vec4f(v.p,v.h.z),vec4f(v.n,f32(flags)),v.prior,v.rim,vec4f(v.color,g.footprint),
    vec4f(v.uv,g.dx),vec4f(g.dpX,g.dy.x),vec4f(g.dpY,g.dy.y));
}
@fragment fn recordSurface(v:VS)->Hit{
  return intersection(v,gradients(v));
}
@fragment fn recordStrands(v:VS)->Hit{
  let g=gradients(v);
  checkCoverage(v);
  return intersection(v,g);
}
@group(3) @binding(0) var hits:texture_storage_2d_array<rgba32float,read>;
struct Candidate {v:VS,g:Differentials}
fn visibleSample(h:vec4f)->Candidate{
  let q=vec2i(h.xy);
  let n=textureLoad(hits,q,1);
  if(n.w==0.){discard;}
  let a=textureLoad(hits,q,0);
  let prior=textureLoad(hits,q,2);
  let rim=textureLoad(hits,q,3);
  let c=textureLoad(hits,q,4);
  let uv=textureLoad(hits,q,5);
  let dx=textureLoad(hits,q,6);
  let dy=textureLoad(hits,q,7);
  let key=u32(n.w)-1u;
  let flags=vec2u(key&255u,((key>>8u)&255u)|(key&16711680u));
  let v=VS(vec4f(h.xy,a.w,1.),a.xyz,n.xyz,uv.xy,c.rgb,flags,prior,rim);
  return Candidate(v,Differentials(c.w,dx.xyz,dy.xyz,uv.zw,vec2f(dx.w,dy.w)));
}
@fragment fn lightSurface(v:Screen)->OpaqueResult{
  let hit=visibleSample(v.h);
  return assemble(hit.v,hit.g);
}
@fragment fn lightReflection(v:Screen)->@location(0) vec4f{
  let hit=visibleSample(v.h);
  return vec4f(shade(hit.v,hit.g),1.);
}
