// Clip solid reflections before rasterisation. A test against world height
// in the fragment shader would disable early depth testing over the city.
struct LakeVS {
  @builtin(position) h:vec4f,
  @location(0) p:vec3f,
  @location(1) n:vec3f,
  @location(2) uv:vec2f,
  @location(3) color:vec3f,
  @location(4) @interpolate(flat) flags:vec2u,
  @location(5) prior:vec4f,
  @location(6) rim:vec4f,
  @builtin(clip_distances) aboveWater:array<f32,1>,
}
@vertex fn clipToLake(m:Mesh,@builtin(instance_index)i:u32)->LakeVS{
  let a=projectedSurface(m,i);
  return LakeVS(a.h,a.p,a.n,a.uv,a.color,a.flags,a.prior,a.rim,array<f32,1>(lakeSide(a.p.y)));
}
