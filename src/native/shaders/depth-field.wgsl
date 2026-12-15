// Depth from inset, solid parts of buildings in *this* view. A reversed
// depth pyramid stores the furthest of each 2x2 neighbourhood. Any gap
// between solids propagates upward as zero. Each block of 16 x 16 image
// pixels is processed by one 8 x 8 group without dispatch barriers.
struct Wall { place:vec4f, span:vec4f }
@group(0) @binding(0) var<storage,read> walls:array<Wall>;
@group(0) @binding(1) var<uniform> projection:mat4x4f;
@vertex fn solid(@builtin(instance_index) i:u32,@builtin(vertex_index) j:u32)->@builtin(position) vec4f{
  let w=walls[i];
  let p=vec3f(vec3u(j,j>>1,j>>2)&vec3u(1))*2.-1.;
  let xz=mat2x2f(w.span.z,-w.span.w,w.span.w,w.span.z)*(p.xz*w.span.xy);
  return projection*vec4f(w.place.xyz+vec3f(xz.x,p.y*w.place.w,xz.y),1.);
}
@group(1) @binding(0) var blockers:texture_depth_2d;
struct Result{levels:array<f32,43520>}
@group(1) @binding(1) var<storage,read_write> depthField:Result;
var<workgroup> tile:array<f32,64>;
fn smallest(a:f32,b:f32,c:f32,d:f32)->f32{return min(min(a,b),min(c,d));}
@compute @workgroup_size(8,8)
fn reduce(@builtin(global_invocation_id) pt:vec3u,@builtin(local_invocation_index) k:u32){
  let q=vec2i(pt.xy*2u);
  let z=smallest(textureLoad(blockers,q,0),textureLoad(blockers,q+vec2i(1,0),0),
    textureLoad(blockers,q+vec2i(0,1),0),textureLoad(blockers,q+vec2i(1,1),0));
  depthField.levels[pt.x+256u*pt.y]=z;
  tile[k]=z;
  workgroupBarrier();
  for(var l=1u;l<4u;l++){
    let step=1u<<l;
    let mask=step-1u;
    if(((pt.x|pt.y)&mask)==0u){
      let h=step>>1;
      let a=smallest(tile[k],tile[k+h],tile[k+8u*h],tile[k+9u*h]);
      tile[k]=a;
      let start=array<u32,4>(0u,32768u,40960u,43008u);
      let p=pt.xy>>vec2u(l);
      depthField.levels[start[l]+p.x+(256u>>l)*p.y]=a;
    }
    workgroupBarrier();
  }
}
