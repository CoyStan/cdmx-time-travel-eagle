// Offscreen joint and garment tests. Keep the active population, solver,
// pose history and garment pool. The lake textures are flat for this dry
// pavement test. Boat motion and screen visibility require capture.mjs.
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {create,globals,software} from './dawn.mjs'
import {graphics} from '../../src/native/device.js'
import {acting,prepareActors} from '../../src/native/company.js'
import {waterline} from '../../src/native/swell.js'
import {millCode} from '../../src/native/ranges.js'
import {STRIDE} from '../../src/native/materials.js'
import {packGeometry} from '../../src/native/pack-mesh.js'
import {groupSurfaces} from '../../src/native/levels.js'

export const load=name=>readFileSync('src/native/shaders/'+name+'.wgsl','utf8')
export const art=name=>gunzipSync(readFileSync('public/art/'+name+'.bin.gz'))
export function sculpt({carried=false}={}){
  const bytes=art('sculpt')
  const size=bytes.readUInt32LE(0),header=JSON.parse(bytes.toString('utf8',4,4+size))
  const raw=bytes.subarray((size+7)&~3)
  assert.equal(STRIDE,40)
  const porters=new Map()
  if(carried){
    // Test the exact production seams. Append the duplicate vertices to
    // their own model for a point sample, keeping original vertex IDs.
    const models=Object.fromEntries(Object.entries(header.models).filter(([k])=>/^actor[067]0$/.test(k)))
    const f=new Uint32Array(raw.buffer,raw.byteOffset+STRIDE*header.nv,header.ne)
    groupSurfaces(models,raw,f)
    const extra=Buffer.from(packGeometry({models},raw,f,header.nv))
    let count=0
    for(const [name,m] of Object.entries(models)){
      const parts=[raw.subarray(m.v*STRIDE,(m.v+m.nv)*STRIDE)]
      const seen=new Set()
      for(let i=m.e;i<m.e+m.ne;i++){
        const id=f[i]+m.v-header.nv
        if(id<0||seen.has(id))continue
        seen.add(id)
        parts.push(extra.subarray(id*STRIDE,(id+1)*STRIDE))
      }
      count+=seen.size
      porters.set(name,Buffer.concat(parts))
    }
    assert.equal(count*STRIDE,extra.length)
  }
  return {header,raw,vertices(name){
    if(porters.has(name))return porters.get(name)
    const model=header.models[name]
    return raw.subarray(model.v*STRIDE,(model.v+model.nv)*STRIDE)
  }}
}
export async function localDevice(){
  assert.ok(software,'Use the isolated software adapter')
  Object.assign(globalThis,globals)
  const api=create(['backend=vulkan'])
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:api}})
  globalThis.location={search:'?review=buffer'}
  const gpu=await graphics({width:1,height:1},msg=>console.error(msg))
  assert.match(gpu.info.architecture,/swiftshader/i)
  return gpu
}
export async function actorStage(gpu,{scene,stage}){
  const {device,tex,buffer}=gpu
  const slab=tex('Undisturbed surface',2,2)
  const water={priorGrid:buffer('Stationary pool',new Float32Array([0,0,1/96,1/72]),GPUBufferUsage.UNIFORM),
    windView:slab,wakeView:slab,sampler:device.createSampler({minFilter:'linear',magFilter:'linear'})}
  const pool=waterline(gpu,water,{map:slab},slab)
  pool.buoyancy=load('buoyancy')
  const code=load('oar')+load('likeness')+load('actors')+load('recovery')+load('trade')+millCode+load('cooking')
  const instances=buffer('World transforms',stage.values.byteLength,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST)
  const spheres=buffer('World bounds',stage.bounds.byteLength,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST)
  const programs=await prepareActors(gpu,code,load('passers'))
  const cast=await acting(gpu,scene,instances,programs,pool,stage.values,load('fabric'))
  const timers={mark(){return {}}}
  function draw(encoder,s,fresh=false){
    if(fresh)scene.company.watch[8]=1
    pool.update(s.p,0,0)
    scene.upload(gpu,instances,spheres)
    cast.update(encoder,1,timers)
  }
  function find(id){
    const c=scene.company
    for(let j=0;j<c.count;j++){
      const i=c.cues[16*j]
      if(stage.values[20*i+16]===id&&stage.values[20*i+15]===11)return i
    }
    return -1
  }
  function copy(encoder,src,offset,size){
    const dst=buffer('Actor probe',size,GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ)
    encoder.copyBufferToBuffer(src,offset,dst,0,size)
    return async ()=>{
      await dst.mapAsync(GPUMapMode.READ)
      const data=new Float32Array(dst.getMappedRange()).slice()
      dst.unmap()
      dst.destroy()
      return data
    }
  }
  return {cast,draw,find,copy}
}
