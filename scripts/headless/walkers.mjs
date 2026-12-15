// Reuse the production vertex deformation after the ordinary crowd and
// cloth passes. Keep only current positions for a given actor. Unpack
// the same 40 byte vertex as the render pipeline in engine.js.
import assert from 'node:assert/strict'
import {load,art} from './actor-stage.mjs'
import {STRIDE} from '../../src/native/materials.js'

export function computeCode(){
  const code=load('rig')
  function slice(a,b){
    const i=code.indexOf(a),j=code.indexOf(b,i+1)
    assert.ok(i>=0&&j>i,a)
    return code.slice(i,j)
  }
  const declarations=slice('struct Instance{','struct Flexure')
    .replace(/^.*binding\([12]\).*$/gm,'')
    .replace(/@group\(1\) @binding\((\d+)\)/g,(_,n)=>'@group(0) @binding('+(n=== '0'?1:Number(n)-1)+')')
  return `
struct Settings {
  screen:vec4f,softness:vec4f,focus:vec4f,aperture:vec4f,slot:vec4u,oldEye:vec4f,
  eye:vec4f,eagle:vec4f,params:vec4f,oldBird:vec4f
}
@group(0) @binding(0) var<uniform> f:Settings;
${declarations}
@group(0) @binding(6) var<storage,read> data:array<u32>;
@group(0) @binding(7) var<storage,read_write> answer:array<vec4f>;
struct Vertex {p:vec3f,n:vec4f,uv:vec2f,joint:vec4i}
fn unit(a:vec3f)->vec3f{return a*inverseSqrt(max(dot(a,a),1e-13));}
${load('likeness')}
${load('dyers')}
${slice('fn foldNormal','struct Mesh')}
${slice('fn movePoint','fn skin(')}
${slice('fn stallAir','fn linenPose')}
${slice('fn drapeHeight','fn place(')}
fn pair(a:u32)->vec2i{
  let x=bitcast<i32>(a);
  return vec2i((x<<16u)>>16u,x>>16u);
}
@compute @workgroup_size(64)
fn skinWalk(@builtin(global_invocation_id) i:vec3u){
  if(i.x>=f.slot.y){return;}
  let v=i.x*10u;
  let o=objects[f.slot.x];
  let m=Vertex(bitcast<vec3f>(vec3u(data[v],data[v+1u],data[v+2u])),
    unpack4x8snorm(data[v+3u]),bitcast<vec2f>(vec2u(data[v+4u],data[v+5u])),
    vec4i(pair(data[v+7u]),pair(data[v+8u])));
  var uv=m.uv;
  var color=vec3f(1.);
  let mat=data[v+6u]>>24u;
  ${slice('let base=32u*u32(o.motion.x);','return Placed(p,n,uv,color,mat,mode,prior);').replace('local.n','m.n.xyz')}
  answer[i.x]=vec4f(p,f32(mat));
}
`
}
export async function walkers(gpu,stage,mesh){
  const {cast,find,copy}=stage
  const {shader,buffer,group,device}=gpu
  const module=await shader('Walker surface samples',computeCode())
  const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'skinWalk'}})
  const set=pipeline.getBindGroupLayout(0),info=new Float32Array(40)
  info.set([0,0,0,0,1,1,1,1,0,0,0,0,0,1,1,1])
  const slot=new Uint32Array(info.buffer,64,4)
  const keys=buffer('Face keys',art('dialogue'),GPUBufferUsage.STORAGE)
  const models=new Map()
  function prepare(kind){
    const name='actor'+kind+'0'
    const data=mesh.vertices(name)
    const input=buffer(name,data,GPUBufferUsage.STORAGE)
    const n=data.length/STRIDE
    const answer=buffer('Posed '+name,n*16,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC)
    const constants=buffer('Sample ID',info.byteLength,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
    const bindings=group(name,set,[constants,cast.objects,cast.bones,cast.pivots,keys,cast.cloth.state,input,answer])
    const model={constants,n,answer,bindings}
    models.set(kind,model)
    return model
  }
  // One sample of each mesh per submission. Successive samples of a
  // shared mesh belong in separate submissions to preserve the ID.
  function sample(encoder,id,kind,s,now){
    const {constants,n,answer,bindings}=models.get(kind)||prepare(kind)
    const index=find(id)
    assert.ok(index>=0,'Actor '+id+' outside the current draw set')
    info.set(s.p.array(),8)
    info.set(s.p.array(),20)
    // New hems use the same wind field as the stalls. Pass the scene
    // clock, position and speed even for a standing or seated person.
    assert.ok(Number.isFinite(now))
    info.set([...s.p.array(),now],24)
    info.set([...s.p.array(),s.skim],28)
    info[35]=s.speed
    info.set([...s.p.array(),s.speed],36)
    slot[0]=index;slot[1]=n
    gpu.write(constants,info)
    const pass=encoder.beginComputePass()
    pass.setPipeline(pipeline);pass.setBindGroup(0,bindings)
    pass.dispatchWorkgroups(Math.ceil(n/64))
    pass.end()
    return copy(encoder,answer,0,n*16)
  }
  return sample
}
