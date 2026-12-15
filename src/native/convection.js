import shaderCode from './shaders/convection.wgsl?raw'

// Ray march once per direction, including off-camera directions. Use
// the resulting lighting under the panoramic horizon to stay inside
// WebGPU's binding limits even for the four additional lake images.
export async function convection(gpu,globals,frameCode,sceneReady){
  const {device,layout,group,shader,pipelineLayout}=gpu
  const C=GPUShaderStage.COMPUTE
  const access=layout('Weather layer',[[C,'float',{viewDimension:'3d'}],[C,'filtering'],
    [C,'write-only',{format:'rgba8unorm'}],[C,'float',{viewDimension:'3d'}]])
  const tracking=layout('Sparse sky rays',[[C,'float',{viewDimension:'3d'}],[C,'filtering'],
    null,[C,'float',{viewDimension:'3d'}],[C,'write-only',{format:'rgba16float'}]])
  const resolve=layout('Weather continuity',[null,null,[C,'write-only',{format:'rgba8unorm'}],null,null,[C,'float']])
  const size=[2056,584]
  const sampled=device.createTexture({label:'Interleaved survey of the sky',size:size.map(n=>n/2),format:'rgba16float',
    usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING})
  const field=device.createTexture({label:'Moving light on the dome',size,format:'rgba8unorm',
    usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.COPY_SRC})
  const sampler=device.createSampler({addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat',minFilter:'linear',magFilter:'linear'})
  const combine=group('Sky continuity',resolve,[null,null,field,null,null,sampled])
  const module=await shader('Cumulus and sky return',frameCode+shaderCode)
  const solve=(label,entryPoint,options=access)=>device.createComputePipelineAsync({label,layout:pipelineLayout(globals,options),
    compute:{module,entryPoint}})
  const [follow,filter,pipeline,irradiance]=await Promise.all([
    solve('Sampling the sky','track',tracking),solve('Retain sky radiance','resolveDome',resolve),
    solve('Sky radiance','convection'),solve('Sky hemispheres','skyIntegral')
  ])
  const {maps}=await sceneReady
  const inputs=group('Convective weather',access,[maps.cumulus,sampler,field,maps.eddies])
  const sparse=group('Bank of clouds',tracking,[maps.cumulus,sampler,null,maps.eddies,sampled])
  let initial=true
  return (cmd,header,timers,carry,full)=>{
    if(initial){
      const gather=cmd.beginComputePass({label:'Five sky hemispheres',...timers.mark('Sky lobes')})
      gather.setPipeline(irradiance);gather.setBindGroup(0,header);gather.setBindGroup(1,inputs)
      gather.dispatchWorkgroups(11,11);gather.end()
      cmd.copyTextureToTexture({texture:field},{texture:maps.sky,origin:[3072,2560]},[440,88])
      initial=false
    }
    const pass=cmd.beginComputePass({label:'Weather',...timers.mark('Weather')})
    pass.setPipeline(carry?follow:pipeline);pass.setBindGroup(0,header);pass.setBindGroup(1,carry?sparse:inputs)
    // Keep the fine angular and elevation spacing in the final atlas.
    // The low and high presets alternate the four sampled longitudes.
    const columns=carry&&!full?Math.ceil(size[0]/16):size[0]/8
    pass.dispatchWorkgroups(columns,size[1]/8)
    if(carry){
      pass.setPipeline(filter);pass.setBindGroup(1,combine)
      pass.dispatchWorkgroups(size[0]/8,size[1]/8)
    }
    pass.end()
    cmd.copyTextureToTexture({texture:field},{texture:maps.sky,origin:[4096,3072]},size)
  }
}
