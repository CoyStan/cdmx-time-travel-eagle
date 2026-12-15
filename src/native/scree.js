import {chipRing,pieceCount} from './chip-ring.js'
import transfer from './shaders/screened-material.wgsl?raw'
import body from './shaders/scree.wgsl?raw'
export const mineralSources={transfer,body}
export async function scree(gpu,globals,light,frame,illumination,pipeline,targets,depth){
 const {device,layout,pipelineLayout,buffer,group,shader}=gpu
 const ring=chipRing()
 const C=GPUShaderStage.COMPUTE,V=GPUShaderStage.VERTEX,F=GPUShaderStage.FRAGMENT
 const [stamp,render]=await Promise.all([
  shader('Pick freshly exposed material',frame+transfer),
  shader('Fractured plaster, fired clay and wood',frame+illumination+body)
 ])
 const extract=layout('Struck surface',[[C,'storage'],[C,'depth'],[C,'uint'],[C,'uint']])
 const vertices=layout('Pieces in flight',[[V,'read-only-storage'],[F,'depth'],[F,'uint']])
 const [project,fly,occlusion]=await Promise.all([
  device.createComputePipelineAsync({label:'Borrow surface pigment',layout:pipelineLayout(globals,extract),
    compute:{module:stamp,entryPoint:'pickup'}}),
  pipeline('Detached surfaces',render,pipelineLayout(globals,vertices,light),'fleck','shardLight',targets,
    {...depth,depthWriteEnabled:false}),
  pipeline('One-sided chip shadows',render,pipelineLayout(globals,vertices,light),'chipShadow','chipMask',targets,
    {...depth,depthWriteEnabled:false})
 ])
 const stream=buffer('Material held since impact',ring.values,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST)
 let carried,sampling
 const send=(view,pos)=>gpu.write(stream,view,pos)
 return {advance:ring.advance,add:ring.add,stats:ring.stats,
  resize(image){
    carried=group('Airborne flakes',vertices,[stream,image.depth,image.facets])
    sampling=group('Incident faces',extract,[stream,image.depth,image.facets,image.material])},
  prepare(cmd,header){
   ring.upload(send)
   if(!ring.capture())return
   const pass=cmd.beginComputePass({label:'Pick original surface colours'})
   pass.setPipeline(project);pass.setBindGroup(0,header);pass.setBindGroup(1,sampling)
   pass.dispatchWorkgroups(Math.ceil(pieceCount/64))
   pass.end()
  },
  draw(pass,header,sun){
   if(!ring.count)return
   pass.setPipeline(occlusion);pass.setBindGroup(0,header);pass.setBindGroup(1,carried);pass.setBindGroup(2,sun)
   ring.draw((slot,n)=>pass.draw(6,n,0,slot))
   pass.setPipeline(fly)
   ring.draw((slot,n)=>pass.draw(72,n,0,slot))
  }}
}
