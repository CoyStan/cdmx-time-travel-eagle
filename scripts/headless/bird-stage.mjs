// Re-run the shipping covert dynamics and the feather skinning block,
// retaining every vertex, including under-wing tips, feet and tail.
import {strict as assert} from 'node:assert'
import {plumage} from '../../src/native/plumage.js'
import {load} from './actor-stage.mjs'
export function birdSource(){
  const code=load('rig')
  function block(start,end){
    const i=code.indexOf(start),j=code.indexOf(end,i+1)
    assert.ok(i>=0&&j>i,start)
    return code.slice(i,j)
  }
  return `
struct Flexure {now:vec4f,then:vec4f,tilt:vec4f}
struct Mesh {p:vec3f,n:vec4f,uv:vec2f,joint:vec4i}
struct View {focus:vec4f,optic:vec4f,screen:vec4f,lens:vec4f,oldEye:vec4f}
@group(0) @binding(0) var<storage,read> bones:array<mat4x4f>;
@group(0) @binding(1) var<storage,read> feathers:array<Flexure>;
@group(0) @binding(2) var<storage,read> data:array<u32>;
@group(0) @binding(3) var<storage,read_write> positions:array<vec4f>;
@group(0) @binding(4) var<uniform> f:View;
fn square(x:f32)->f32{return x*x;}
${block('fn skin(','struct Placed')}
fn pair(a:u32)->vec2i{
  let x=bitcast<i32>(a);
  return vec2i((x<<16u)>>16u,x>>16u);
}
@compute @workgroup_size(64)
fn skinBird(@builtin(global_invocation_id) i:vec3u){
  if(i.x>=arrayLength(&positions)){return;}
  let v=i.x*10u;
  let m=Mesh(bitcast<vec3f>(vec3u(data[v],data[v+1u],data[v+2u])),
    unpack4x8snorm(data[v+3u]),bitcast<vec2f>(vec2u(data[v+4u],data[v+5u])),
    vec4i(pair(data[v+7u]),pair(data[v+8u])));
  var uv=m.uv;
  var mat=data[v+6u]>>24u;
  ${block('let bind=skin(m,0u);','// A folded forearm').replace('local.n','m.n.xyz')}
  positions[i.x]=vec4f(p,f32(m.joint.x));
}
`
}
export async function birdStage(gpu,mesh,eagle,names=['wings','mantle','head','feet','tail']){
  const {device,buffer,write,group}=gpu
  const {palette}=eagle,parts={}
  let n=0
  const chunks=names.map(name=>{
    const {nv}=mesh.header.models[name]
    parts[name]={start:n,count:nv}
    n+=nv
    return mesh.vertices(name)
  })
  const m=new Float32Array(palette.length*2)
  const S=GPUBufferUsage.STORAGE
  const bones=buffer('Flight matrices',m.byteLength,S|GPUBufferUsage.COPY_DST)
  const plume=await plumage(gpu,mesh.header,bones,load('ruffle'))
  const raw=buffer('Packed bird',Buffer.concat(chunks),S)
  const pos=buffer('Posed bird',n*16,S|GPUBufferUsage.COPY_SRC)
  const lens=new Float32Array(20)
  const settings=buffer('Feather sample view',lens.byteLength,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
  const module=await gpu.shader('Flight surfaces',birdSource())
  const pipe=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'skinBird'}})
  const set=group('Feather samples',pipe.getBindGroupLayout(0),[bones,plume.shape,raw,pos,settings])
  const timers={mark(){return {}}}
  function pose(s,time,dt,reset=false,sample=true,view=null){
    if(reset)m.set(palette,palette.length)
    else m.copyWithin(palette.length,0,palette.length)
    m.set(palette)
    write(bones,m)
    // The old view is unused for the current position readback. When
    // there is no lens, include every raised tube at its full diameter.
    lens.set(view?.eye||[0,0,0],0)
    lens[4]=view?.focal??1e9
    write(settings,lens)
    const encoder=device.createCommandEncoder()
    plume.simulate(encoder,time,dt,s,1,reset,timers)
    if(!sample){device.queue.submit([encoder.finish()]);return}
    const pass=encoder.beginComputePass()
    pass.setPipeline(pipe)
    pass.setBindGroup(0,set)
    pass.dispatchWorkgroups(Math.ceil(n/64));pass.end()
    const dst=buffer('Posed bird readback',pos.size,GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ)
    encoder.copyBufferToBuffer(pos,0,dst,0,pos.size)
    device.queue.submit([encoder.finish()])
    return async()=>{
      await dst.mapAsync(GPUMapMode.READ)
      const points=new Float32Array(dst.getMappedRange()).slice()
      dst.unmap();dst.destroy()
      return points
    }
  }
  return {pose,n,parts,springs:plume.count}
}
