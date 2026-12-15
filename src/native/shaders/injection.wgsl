// Voxelise the occupied city once, from three orthographic directions. Keep
// a bright surface sample in each voxel. Height is packed in the last axis,
// so adjacent invocations touch a contiguous row of city blocks.
@group(2) @binding(0) var sunlight:texture_depth_2d;
@group(2) @binding(1) var<storage,read_write> grid:array<atomic<u32>>;
@group(2) @binding(2) var<uniform> region:Volume;
struct Splat {
  @builtin(position) position:vec4f,
  @location(0) world:vec3f,@location(1) n:vec3f,
  @location(2) uv:vec2f,@location(3) pigment:vec3f,
  @location(4) @interpolate(flat) id:u32,
}
fn splat(m:Mesh,i:u32,face:u32)->Splat{
  let v=place(m,i);
  let city=(v.p.xzy-region.origin)*region.inverse*2.-1.;
  var clip=city.xy;
  if(face==1u){clip=city.xz;}
  if(face==2u){clip=city.yz;}
  return Splat(vec4f(clip,.5,1.),v.p,v.n,v.uv,v.color,v.material);
}
@vertex fn overhead(m:Mesh,@builtin(instance_index)i:u32)->Splat{return splat(m,i,0u);}
@vertex fn east(m:Mesh,@builtin(instance_index)i:u32)->Splat{return splat(m,i,1u);}
@vertex fn south(m:Mesh,@builtin(instance_index)i:u32)->Splat{return splat(m,i,2u);}
fn sunlit(p:vec3f,n:vec3f)->f32{
  let nl=saturate(dot(f.sun.xyz,n));
  if(nl<=0.){return 0.;}
  let q=f.shadow[0]*vec4f(p+.213*n+.151*f.sun.xyz,1.);
  let at=vec2i(ndcToUv(q.xy)*vec2f(textureDimensions(sunlight)));
  return step(q.z,textureLoad(sunlight,at,0))*nl;
}
@fragment fn inject(v:Splat)->@location(0) f32{
  let uvw=(v.world.xzy-region.origin)*region.inverse;
  if(any(uvw<vec3f(0.))||any(uvw>=vec3f(1.))){discard;}
  var albedo=v.pigment;
  let m=surfaceLayer(v.id);
  if(m>0u){
    let paint=textureSampleLevel(atlas,repeatTex,v.uv,i32(m),select(select(6.,4.43,region.zone>.5),2.,(m==25u||m==45u)||m==15u));
    if(paint.a<select(.39,.26,(m==25u||m==45u))){discard;}
    albedo*=paint.rgb*reflectance(m)/select(1.,max(.2,paint.a),(m==25u||m==45u)||m==16u);
  }
  let n=unit(v.n);
  let cell=vec3u(uvw*region.grid);
  let sampleID=index3d(cell,u32(region.grid.x));
  let lum=sunlit(v.world,n);
  // Quantised square root reflectance, octahedral normal, sun cosine.
  let c=vec3u(round(31.*sqrt(saturate(albedo))));
  let axis=vec2u(round(31.*octEncode(n)));
  var e=c.x+(c.y<<5u)+(c.z<<10u)+(axis.x<<15u)+(axis.y<<20u);
  e|=(u32(round(63.*lum))<<25u);
  atomicMax(&grid[sampleID],e|0x80000000u);
  return 0.;
}
