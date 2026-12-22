struct View { clip:mat4x4f, sun:vec4f, eye:vec4f, beam:vec4f }
@group(0) @binding(0) var<storage,read> models:array<Landmark>;
@group(0) @binding(1) var<uniform> view:View;
@vertex fn depth(@location(0) q:vec4i)->@builtin(position) vec4f{
  return view.clip*vec4f(modelPoint(q),1.);
}
struct Capture {
  @builtin(position) clip:vec4f, @location(0) color:vec3f, @location(1) p:vec3f
}
@vertex fn capture(v:Packed)->Capture{
  let p=modelPoint(v.q);
  return Capture(view.clip*vec4f(p,1.),painted(v),p);
}
// One diffuse bounce only. Alpha is coverage, leaving the live native sky
// and its clouds visible through gaps between buildings at every mip.
@fragment fn indirect(in:Capture)->@location(0) vec4f{
  let n=normalize(cross(dpdy(in.p),dpdx(in.p)));
  let ray=view.eye.xyz-in.p;
  let normal=select(n,-n,dot(ray,n)<0.);
  let sun=max(0.,dot(normal,view.sun.xyz));
  let high=max(.0,normal.y);
  let beam=view.beam.xyz*(.285*sun);
  let pigment=in.color*(.74+.26*smoothstep(1.,9.,in.p.y));
  let bounce=pigment*(vec3f(.24,.265,.32)*(.6+.7*high)+beam);
  let air=mix(vec3f(.34,.42,.54),vec3f(.84,.61,.37),pow(max(0.,dot(-normalize(ray),view.sun.xyz)),4.));
  return vec4f(mix(bounce,air,1.-exp(-length(ray)*.002)),1.);
}
@group(0) @binding(2) var smaller:texture_2d<f32>;
@group(0) @binding(3) var smoothMip:sampler;
@vertex fn screen(@builtin(vertex_index)i:u32)->@builtin(position) vec4f{
  return vec4f(f32(i&1u)*4.-1.,f32(i&2u)*2.-1.,0.,1.);
}
@fragment fn convolve(@builtin(position)p:vec4f)->@location(0) vec4f{
  return textureSampleLevel(smaller,smoothMip,2.*p.xy/vec2f(textureDimensions(smaller)),0.);
}
