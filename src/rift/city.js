// @ts-check
import {frustum} from '../native/scene.js'
import {visible,horizon} from './visibility.js'
import {data as asset,expand} from '../native/assets.js'
import {decodeCity} from './stream.js'
import {skyline,gates} from './space.js'
import {base,scale} from './geo.js'
import {captureCity} from './probes.js'
import frame from '../native/shaders/frame.wgsl?raw'
import geometry from './geometry.wgsl?raw'
import source from './city.wgsl?raw'

function signature(id){
  if(id==='museo_soumaya')return 5
  if(id==='angel_independencia')return 4
  if(id==='palacio_bellas_artes')return 3
  if(id==='torre_reforma')return 6
  if(id==='torre_bbva')return 7
  if(id.startsWith('torre_')||/reforma_222|plaza_carso|bolsa_mexicana/.test(id))return 2
  if(/palacio_nacional|templo_mayor|san_ildefonso/.test(id))return 8
  return 1
}
async function stream(progress){
  // Single-file releases already carry both payloads inside the document.
  if('nativeAssets' in window){
    const [manifest,mesh]=await Promise.all([asset('modern/city.json'),expand('modern/city.bin.gz')])
    return decodeCity(JSON.parse(new TextDecoder().decode(manifest)),new Uint8Array(mesh))
  }
  const worker=new Worker(new URL('./city-worker.js',import.meta.url),{type:'module'})
  try{
    return await new Promise((resolve,reject)=>{
      worker.onmessage=({data})=>{
        if(data.error)reject(Error(data.error))
        else if(data.city)resolve(data.city)
        else progress(data.progress)
      }
      worker.onerror=e=>reject(Error(e.message))
      worker.onmessageerror=()=>reject(Error('City transfer failed'))
      worker.postMessage(new URL(import.meta.env.BASE_URL+'modern/',document.baseURI).href)
    })
  }finally{worker.terminate()}
}

const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
const formats=[{arrayStride:16,attributes:[{shaderLocation:0,offset:0,format:'sint16x4'},
  {shaderLocation:1,offset:8,format:'unorm8x4'},{shaderLocation:2,offset:12,format:'sint16x2'}]}]

// Rings must be available in 1519 even if the city network request fails.
export async function portals(gpu,globals){
  const {device,buffer}=gpu
  const module=await gpu.shader('Valle de México 2026',frame+geometry+source)
  const rings=buffer('Time portals',new Float32Array(gates.flatMap(([x,y,z,r,a])=>[x,y,z,r,Math.cos(a),Math.sin(a),0,0])),GPUBufferUsage.UNIFORM)
  const local=gpu.layout('Portal positions',[null,[GPUShaderStage.VERTEX,'uniform']])
  const inputs=gpu.group('Portals',local,[null,rings])
  const ring=await device.createRenderPipelineAsync({
    label:'gate',layout:gpu.pipelineLayout(globals,local),vertex:{module,entryPoint:'gate'},
    fragment:{module,entryPoint:'gold',targets:[{format:'rgba16float'},{format:'rgba16float'}]},
    depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'greater'}
  })
  function draw(pass,header){
    pass.setPipeline(ring);pass.setBindGroup(0,header);pass.setBindGroup(1,inputs)
    pass.draw(6,gates.length)
  }
  return {draw,module}
}

export async function metropolis(gpu,progress,{globals,shadows,sampler,sunClip,sun,beam,module}){
  const {device,buffer}=gpu
  const {heroes,bounds,vertices,indices,far,boxes,grid}=await stream(progress)
  const roof=skyline(boxes,grid)
  // Bound each queue copy, including the driver's staging allocation.
  const total=vertices.byteLength+indices.byteLength+far.byteLength
  let sent=0
  async function upload(label,data,usage){
    const size=data.byteLength
    const target=device.createBuffer({label,size,usage:usage|GPUBufferUsage.COPY_DST})
    const step=6*1024*1024
    for(let offset=0;offset<size;offset+=step){
      await nextFrame()
      const n=Math.min(size-offset,step)
      device.queue.writeBuffer(target,offset,data.buffer,offset,n)
      sent+=n;progress(70+Math.floor(20*sent/total))
    }
    return target
  }
  const vb=await upload('Atlas geometry',vertices,GPUBufferUsage.VERTEX)
  const ib=await upload('Atlas triangles',indices,GPUBufferUsage.INDEX)
  const distant=far.length?await upload('Horizon triangles',far,GPUBufferUsage.INDEX):null
  const models=buffer('Landmark transforms and PBR factors',new Float32Array(heroes.flatMap(h=>{
    return h.pages.flatMap(([x,y,z,step,metal,rough])=>[
      x,y,z,h.x,step,step,step,h.z,...h.axes,metal,rough,scale,base,signature(h.id),0,0,0])
  })),GPUBufferUsage.STORAGE)
  const planes=new Float64Array(24)
  function meshPass(pass,clip,eye=null,focal=0){
    frustum(planes,clip)
    pass.setVertexBuffer(0,vb)
    pass.setIndexBuffer(ib,'uint32')
    let first=0,count=0
    for(let i=0;i<bounds.length;i++){
      const box=bounds[i]
      if(!box.count||!visible(box,planes))continue
      if(eye){
        // Keep the original atmospheric draw distance for both lenses.
        const dx=box.x-eye.x,dy=18-eye.y,dz=box.z-eye.z
        const max=(focal?1200:740)+box.r
        if(dx*dx+dy*dy+dz*dz>max*max)continue
        if(focal&&box.lod){
          const side=horizon(box,eye,focal)
          if(side>=0){
            if(count){pass.drawIndexed(count,1,first);count=0}
            const lod=box.lod
            pass.setIndexBuffer(distant,'uint16')
            pass.drawIndexed(lod.count,1,lod.first+side*lod.count,lod.base)
            pass.setIndexBuffer(ib,'uint32')
            continue
          }
        }
      }
      // Adjacent surviving batches share all bindings and vertex indices.
      if(count&&first+count!==box.first){pass.drawIndexed(count,1,first);count=0}
      if(!count)first=box.first
      count+=box.count
    }
    if(count)pass.drawIndexed(count,1,first)
  }
  const probes=await captureCity(gpu,models,formats,meshPass)
  const {VERTEX:V,FRAGMENT:F}=GPUShaderStage
  const local=gpu.layout('District material inputs',[[V,'read-only-storage'],null,[F,'uniform'],
    [F,'depth'],[F,'depth'],[F,'depth'],[F,'depth'],[F,'comparison'],[F,'float',{viewDimension:'cube-array'}],[F,'filtering']])
  const bindings=gpu.group('District light',local,[models,null,probes.matrix,probes.broad,shadows[1].depth,
    shadows[2].depth,probes.roof,sampler,probes.sky,probes.sampler])
  const layout=gpu.pipelineLayout(globals,local)
  const pipeline=(entryPoint,buffers=[])=>device.createRenderPipelineAsync({
    label:entryPoint,layout,vertex:{module,entryPoint,buffers},
    fragment:{module,entryPoint:'sunlit',targets:
      ['rgba16float','rgba16float','rg32uint','rg32uint'].map(format=>({format}))},
    depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'greater'}
  })
  const [city,land,traffic]=await Promise.all([pipeline('city',formats),pipeline('land'),pipeline('traffic'),
    probes.bake(sunClip,sun,beam,nextFrame,progress)])
  function draw(pass,header,camera,focal){
    pass.setPipeline(land);pass.setBindGroup(0,header);pass.setBindGroup(1,bindings);pass.draw(6)
    pass.setPipeline(city)
    meshPass(pass,camera.matrix,camera.position,focal)
    pass.setPipeline(traffic);pass.draw(36,135)
  }
  return {roof,heroes,draw,shadow:probes.shadow}
}
