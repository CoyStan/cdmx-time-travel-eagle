// One shallow attachment on the 48 m shadow. Store the winning texel
// only. Its projection already includes the cosine of solar incidence,
// leaving the pigment, orientation and mobility to recover at the eye.
struct SunSample{
  @builtin(position) h:vec4f,
  @location(0) uv:vec2f,
  @location(1) @interpolate(flat) ids:vec2u,
  @location(2) n:vec3f,
  @location(3) dye:vec3f
}
@vertex fn sunlightVertex(m:Mesh,@builtin(instance_index)i:u32)->SunSample{
  let v=place(m,i);
  return SunSample(f.clip*vec4f(v.p,1.),v.uv,vec2u(v.material,v.mode),v.n,v.color);
}
fn fluxWord(v:SunSample,coat:vec4f)->u32{
  let id=v.ids.x;
  let mode=v.ids.y;
  var albedo=v.dye;
  if(id==9u||(id>=13u&&id<=16u)||id==21u||id==22u||canopyMaterial(id)||id==26u){
    albedo*=coat.rgb/max(.21,coat.a);
  }else{
    let m=surfaceLayer(id);
    if(m>0u){
      let pigment=textureSampleLevel(atlas,repeatTex,v.uv,i32(m),4.86);
      albedo*=pigment.rgb*reflectance(m);
    }
  }
  if(id==52u){albedo*=vec3f(.064,.043,.032);}
  // The sky circuit below the water is integrated separately.
  let n=v.n*select(-1.,1.,dot(v.n,f.sun.xyz)>=0.);
  let axis=n.xy/max(1.e-8,dot(abs(n),vec3f(1.)));
  let folded=(1.-abs(axis.yx))*select(vec2f(-1.),vec2f(1.),axis>=vec2f(.0));
  let normal=vec2u(round(63.5*(select(axis,folded,n.z<0.)+1.)));
  let dye=vec3u(round(31.*sqrt(clamp(albedo,vec3f(0.),vec3f(.816)))));
  // Instances left out of the path field in lights/world.mjs.
  // 65, 66, 129... identify static construction. Truncating those
  // codes to the low five bits charges an already baked reflection
  // again on the receiver. Only explicit motion codes can be absent.
  let live=mode<32u&&(0x00c29b0eu&(1u<<(mode&31u)))!=0u;
  let leaf=id==15u||id==16u||canopyMaterial(id);
  let flags=0x80000000u|select(0u,0x20000000u,live)|select(0u,0x40000000u,leaf);
  return flags|dye.x|(dye.y<<5u)|(dye.z<<10u)|(normal.x<<15u)|(normal.y<<22u);
}
@fragment fn sunSolid(v:SunSample)->@location(0) u32{
  return fluxWord(v,vec4f(1.));
}
@fragment fn sunCutout(v:SunSample)->@location(0) u32{
  let coat=shadowCoverage(SDepth(v.h,v.uv,v.ids.x));
  return fluxWord(v,coat);
}
