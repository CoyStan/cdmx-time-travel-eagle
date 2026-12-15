import code from './shaders/refocus.wgsl?raw'
import {shippingResponse} from './swell.js'
import {lakeShader} from '../gpu-lake.mjs'
export const refocusCode=lakeShader(1,0)+shippingResponse+code
export async function prepareRefocus({device,shader,pipelineLayout,layout},globals,frame){
  const C=GPUShaderStage.COMPUTE
  const io=layout('Wave photon transport',[[C,'uniform'],[C,'float'],[C,'float'],[C,'filtering'],
    [C,'float'],[C,'depth'],[C,'depth'],[C,'comparison'],[C,'storage'],[C,'write-only',{format:'rgba8unorm',viewDimension:'3d'}],[C,'float'],[C,'depth']])
  const module=await shader('Lake caustics',frame+refocusCode)
  const pipeline=pipelineLayout(globals,io)
  const [shoot,solve,through,gather]=await Promise.all(['photonsFromLake','integrateFlux','throughLake','gatherLake'].map(entryPoint=>
    device.createComputePipelineAsync({label:entryPoint,layout:pipeline,compute:{module,entryPoint}})))
  return {io,shoot,solve,through,gather}
}
export function refocus({device,buffer},{io,shoot,solve,through,gather},water,coast,shadows,filter,gravity){
  const mask=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST
  // Share one atlas and scratch buffer. In air track power and the
  // first moment of the reflected direction separately to avoid carry
  // from an intense moving focus. Transmission reuses the same storage.
  const bytes=2*320*64*24*4
  const bins=buffer('Sun power from lake',bytes,mask)
  const field=device.createTexture({label:'Rippling indirect sun',dimension:'3d',size:[320,320,12],
    format:'rgba8unorm',usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING})
  const resources=device.createBindGroup({label:'Wave photon transport',layout:io,entries:[
    ...water.entries(0),{binding:4,resource:coast.createView()},{binding:5,resource:shadows[2].depth.createView()},
    {binding:6,resource:shadows[1].depth.createView()},{binding:7,resource:filter},
    {binding:8,resource:{buffer:bins}},{binding:9,resource:field.createView()},{binding:10,resource:gravity.view},
    {binding:11,resource:shadows[3].depth.createView()}]})
  function draw(cmd,header,timers,plunge=false){
    cmd.clearBuffer(bins)
    const pass=cmd.beginComputePass({label:'Water to wall',...timers.mark('Rebound')})
    pass.setPipeline(shoot)
    pass.setBindGroup(0,header);pass.setBindGroup(1,resources)
    pass.dispatchWorkgroups(120,121)
    pass.setPipeline(solve);pass.dispatchWorkgroups(40,8,12)
    pass.end()
    if(!plunge)return
    cmd.clearBuffer(bins,0,256*256*12*4)
    const scatter=cmd.beginComputePass({label:'Shafts through moving surface'})
    scatter.setPipeline(through)
    scatter.setBindGroup(0,header);scatter.setBindGroup(1,resources)
    scatter.dispatchWorkgroups(68,68)
    scatter.setPipeline(gather);scatter.dispatchWorkgroups(32,32,12)
    scatter.end()
  }
  return {draw,field}
}
