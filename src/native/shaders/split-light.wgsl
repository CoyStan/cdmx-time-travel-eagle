// A pair of RGBA32U targets stays within the portable 32-byte combined
// attachment limit. Keep the z-buffer at full precision. Evaluate the
// real texture gradients, normal maps, strands and cutouts in the geometry
// pass, then run one of three smaller lighting programs per visible sample.
struct SurfaceRecord {
  @location(0) coat:vec4u,
  @location(1) motion:vec4u,
}
fn octFold(q:vec2f)->vec2f{
  return (1.-abs(q.yx))*select(vec2f(-1.),vec2f(1.),q>=vec2f(0.));
}
// The native packed signed conversion returned zero in the geometric
// normal channel on Metal in this multi-target fragment. Explicit
// rounding produces the same signed octahedral representation for all
// directions, including the two sides of the fold at the lower pole.
fn axisBits(n:vec3f)->u32{
  let p=n.xy/max(1e-9,dot(abs(n),vec3f(1.)));
  let oct=select(octFold(p),p,n.z>=0.);
  let v=bitcast<vec2u>(vec2i(round(clamp(oct,vec2f(-1.),vec2f(1.))*32767.)));
  return (v.x&65535u)|(v.y<<16u);
}
fn unpackAxis(bits:u32)->vec3f{
  let q=unpack2x16snorm(bits);
  let z=1.-abs(q.x)-abs(q.y);
  return unit(vec3f(select(octFold(q),q,z>=0.),z));
}
// Allocate more code values to dark reflectances. These are material
// colours before direct illumination. Bright glints remain floating point.
fn coatBits(q:vec3f)->u32{
  let lo=vec3f(2047.,2047.,1023.);
  let value=vec3u(round(sqrt(clamp(q*.25,vec3f(0.),vec3f(1.)))*lo));
  return value.x|(value.y<<11u)|(value.z<<22u);
}
fn unpackCoat(bits:u32)->vec3f{
  let q=vec3f(vec3u(bits&2047u,(bits>>11u)&2047u,bits>>22u))/vec3f(2047.,2047.,1023.);
  return 4.*q*q;
}
@fragment fn atlasPaint(v:VS)->SurfaceRecord{
  let m=materialAt(v,gradients(v));
  let id=v.flags.x;let mode=v.flags.y&65535u;
  let kind=lightFamily(id,mode,v.uv);
  // The high modes encode a surface override on the mesh. materialAt
  // has resolved it into id already. Store these as ordinary static
  // surfaces so a paving code cannot spill into the lighting family.
  let entry=(id+1u)|(select(mode,0u,mode>=32u)<<7u)|(kind<<12u);
  let ao=u32(round(saturate(m.ao)*511.));
  // Approximate the distribution of normals inside a pixel before
  // quantization. Geometric variation belongs to the actual surface,
  // not the normal map. Remove it from the additional roughness.
  let slope=m.perturbed-m.n;
  let horizontal=dpdxFine(slope);
  let vertical=dpdyFine(slope);
  let angular=.0833333*(dot(horizontal,horizontal)+dot(vertical,vertical));
  let aa=sqrt(sqrt(square(square(m.rough))+min(.031,angular*1.343)));
  let resolved=select(aa,m.rough,mode==1u||kind!=0u);
  let rough=u32(round(saturate(resolved)*511.));
  let flag=entry|(ao<<14u)|(rough<<23u);
  let ng=axisBits(m.n);
  var lightAxis=axisBits(m.perturbed);
  var pigment=coatBits(m.pigment);
  // The final velocity buffer uses fp16 for each component. Convert once.
  let delta=ndcToUv(v.prior.xy/max(.0001,v.prior.w))-v.h.xy/f.screen.xy;
  let travel=pack2x16float(delta);
  var depth=pack2x16float(vec2f(v.prior.w,0.));
  if(id>=17u&&id<=20u){
    // These lanes are shared with feather cover and film on the bird.
    depth|=pack4x8unorm(vec4f(0.,0.,m.fibre.xy));
  }
  var texel=pack2x16float(v.uv);
  var along=axisBits(select(m.b,m.t,id==52u));
  if(id>=71u&&id<=88u){along=pack4x8unorm(m.fibre);}
  if(kind==1u){
    if(id==36u){
      // The corneal surface uses the original, non-orthogonal chart basis.
      pigment=axisBits(m.t);
      depth=pack2x16float(vec2f(v.prior.w,m.fibre.w));
    }else{
      // Keep the tapered shaft and thin annuli between atlas cells. The
      // web axes here have already been fitted to the bent feather.
      let hand=select(0u,1u,dot(cross(m.perturbed,m.b),m.t)<0.);
      let cover=u32(round(saturate(m.fibre.w)*255.));
      let film=u32(round(saturate(v.prior.z)*127.));
      depth=depth|(cover<<16u)|(film<<24u)|(hand<<31u);
      texel=pack2x16unorm(v.uv);
    }
  }else if(kind==2u){
    // A mountain chart covers kilometres. Give both coordinates 32 bits.
    lightAxis=bitcast<u32>(v.uv.x);
    along=bitcast<u32>(v.uv.y);
    pigment=pack2x16float(m.pigment.xy);
    texel=pack2x16float(vec2f(m.pigment.z,0.));
  }else if(id==9u||id==26u){
    texel=pack2x16unorm(v.uv);
  }
  return SurfaceRecord(vec4u(flag,ng,lightAxis,pigment),vec4u(travel,depth,texel,along));
}
@group(3) @binding(0) var coats:texture_2d_array<u32>;
@group(3) @binding(1) var frontDepth:texture_depth_2d;
struct ExposedSample {
  v:VS, m:Coating, delta:vec2f,
}
fn unpackSample(h:vec4f,kind:u32)->ExposedSample{
  let xy=vec2i(h.xy);
  let a=textureLoad(coats,xy,0,0);
  if(a.x==0u||((a.x>>12u)&3u)!=kind){discard;}
  let b=textureLoad(coats,xy,1,0);
  let z=textureLoad(frontDepth,xy,0);
  let p=projectBack(h.xy/f.screen.xy,z);
  let id=(a.x&127u)-1u;
  let mode=(a.x>>7u)&31u;
  let ao=f32((a.x>>14u)&511u)/511.;
  let rough=f32(a.x>>23u)/511.;
  let n=unpackAxis(a.y);
  var perturbed=unpackAxis(a.z);
  var pigment=unpackCoat(a.w);
  var texel=unpack2x16float(b.z);
  var tangent=unpackAxis(b.w);
  var side=tangent;
  var film=.0;
  var web=.0;
  if(kind==1u){
    if(id==36u){
      side=unpackAxis(a.w);
      web=unpack2x16float(b.y).y;
    }else{
      texel=unpack2x16unorm(b.z);
      web=f32((b.y>>16u)&255u)/255.;
      film=f32((b.y>>24u)&127u)/127.;
      side=unit(cross(perturbed,tangent))*select(1.,-1.,(b.y>>31u)!=0u);
    }
  }else if(kind==2u){
    pigment=vec3f(unpack2x16float(a.w),unpack2x16float(b.z).x);
    texel=vec2f(bitcast<f32>(a.z),bitcast<f32>(b.w));
    perturbed=n;
  }else if(id==9u||id==26u){
    texel=unpack2x16unorm(b.z);
  }
  shadowPixel=h.xy;
  let prior=vec4f(0.,0.,film,unpack2x16float(b.y&65535u).x);
  let v=VS(vec4f(h.xy,z,1.),p,n,texel,pigment,vec2u(id,mode),prior,vec4f(0.));
  let skin=select(vec2f(.0),unpack4x8unorm(b.y).zw,id>=17u&&id<=20u);
  let extra=select(vec4f(skin,0.,web),unpack4x8unorm(b.w),id>=71u&&id<=88u);
  let m=Coating(pigment,rough,ao,n,perturbed,tangent,side,extra);
  return ExposedSample(v,m,unpack2x16float(b.x));
}
@fragment fn lightTown(v:Screen)->OpaqueResult{
  let q=unpackSample(v.h,0u);
  let c=townLight(q.v,q.m);
  return composeSurface(q.v,c,q.delta);
}
@fragment fn lightWing(v:Screen)->OpaqueResult{
  let q=unpackSample(v.h,1u);
  let c=avianLight(q.v,q.m);
  return composeSurface(q.v,c,q.delta);
}
@fragment fn lightHills(v:Screen)->OpaqueResult{
  let q=unpackSample(v.h,2u);
  let c=highlandLight(q.v,q.m);
  return composeSurface(q.v,c,q.delta);
}
@fragment fn mirrorTown(v:Screen)->@location(0) vec4f{
  let q=unpackSample(v.h,0u);
  return vec4f(townLight(q.v,q.m),1.);
}
@fragment fn mirrorWing(v:Screen)->@location(0) vec4f{
  let q=unpackSample(v.h,1u);
  return vec4f(avianLight(q.v,q.m),1.);
}
@fragment fn mirrorHills(v:Screen)->@location(0) vec4f{
  let q=unpackSample(v.h,2u);
  return vec4f(highlandLight(q.v,q.m),1.);
}
