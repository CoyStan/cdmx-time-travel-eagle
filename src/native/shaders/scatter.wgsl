// Radiance scattered by the optics. The first stage samples 4x4
// footprints. Subsequent stages add broad tails to the point response.
// Linear units throughout. No brightness mask, no flat veiling overlay.
@group(1) @binding(0) var radiance:texture_2d<f32>;
@group(1) @binding(1) var opticsSampler:sampler;
@group(1) @binding(2) var reduced:texture_storage_2d<rgba16float,write>;
fn energyAt(uv:vec2f)->vec3f{
  return textureSampleLevel(radiance,opticsSampler,uv,0.).rgb;
}
@compute @workgroup_size(8,8) fn reduce(@builtin(global_invocation_id) gid:vec3u){
  let size=textureDimensions(reduced);
  if(any(gid.xy>=size)){return;}
  let uv=(vec2f(gid.xy)+.5)/vec2f(size);
  let d=1./vec2f(size);
  let off=d*.26;
  let ortho=off*vec2f(1.,-1.);
  let a=textureSampleLevel(radiance,opticsSampler,uv+off,0.);
  let b=textureSampleLevel(radiance,opticsSampler,uv-off,0.);
  let c=textureSampleLevel(radiance,opticsSampler,uv+ortho,0.);
  let e=textureSampleLevel(radiance,opticsSampler,uv-ortho,0.);
  // Preserve negative coverage of the eagle. A positive bilinear
  // depth alone can hide a wingtip mixed with distant sky in this mip.
  let z=textureGather(3,radiance,opticsSampler,uv);
  let near=min(min(a.w,b.w),min(c.w,e.w));
  let depth=select(near,-1.,any(z<vec4f(0.)));
  textureStore(reduced,vec2i(gid.xy),vec4f(.25*(a.rgb+b.rgb+c.rgb+e.rgb),depth));
}
@compute @workgroup_size(8,8) fn spread(@builtin(global_invocation_id) gid:vec3u){
  let size=textureDimensions(reduced);
  if(any(gid.xy>=size)){return;}
  let uv=(vec2f(gid.xy)+.5)/vec2f(size);
  let d=.57/vec2f(size);
  let a=vec2f(d.x,0.);let b=vec2f(0.,d.y);
  let center=energyAt(uv)*4.;
  let sides=energyAt(uv-a)+energyAt(uv+a)+energyAt(uv-b)+energyAt(uv+b);
  let edges=energyAt(uv+a+b)+energyAt(uv+a-b)+energyAt(uv-a+b)+energyAt(uv-a-b);
  textureStore(reduced,vec2i(gid.xy),vec4f((center+2.*sides+edges)*.0625,1.));
}
