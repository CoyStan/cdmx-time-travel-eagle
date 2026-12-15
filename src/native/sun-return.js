import code from './shaders/sun-return.wgsl?raw'

// Trace irradiance in the two solar images. Store the directional moments
// in an unoccupied part of the same panoramic light atlas. No additional
// texture binding is spent by the materials or water resolve.
export async function sunReturn(gpu,globals,frameCode,maps,shadows){
  const {layout,shader,device,group,pipelineLayout}=gpu
  const C=GPUShaderStage.COMPUTE
  const inputs=layout('Solar reflectors',[[C,'depth'],[C,'uint'],[C,'depth'],[C,'uint'],
    [C,'write-only',{format:'rgba8unorm'}]])
  const size=[1024,256]
  if(maps.sky.width<7168||maps.sky.height<2816)throw Error('Sky atlas too small for the return field')
  const result=device.createTexture({label:'Directional sun return',size,format:'rgba8unorm',
    usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.COPY_SRC})
  if(shadows[1].flux.width===1){
    device.queue.writeTexture({texture:maps.sky,origin:[6144,2560]},new Uint8Array(1024*256*4),{bytesPerRow:4096},size)
    return ()=>{}
  }
  const cells=group('Incident sunlight',inputs,[shadows[1].depth,shadows[1].flux,shadows[2].depth,shadows[2].flux,result])
  const module=await shader('Moving radiance',frameCode+code)
  const calculate=await device.createComputePipelineAsync({label:'Transport light',layout:pipelineLayout(globals,inputs),
    compute:{module,entryPoint:'sunBounces'}})
  return (cmd,header,timers)=>{
    const pass=cmd.beginComputePass({label:'Sun return',...timers.mark('Transport')})
    pass.setPipeline(calculate);pass.setBindGroup(0,header);pass.setBindGroup(1,cells)
    pass.dispatchWorkgroups(8,8,32);pass.end()
    cmd.copyTextureToTexture({texture:result},{texture:maps.sky,origin:[6144,2560]},size)
  }
}
