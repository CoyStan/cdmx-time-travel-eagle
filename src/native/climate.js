import code from './shaders/climate.wgsl?raw'

// Rough reflections of the moving sky. Since the real lake, the city
// and the camera already share the panorama, packing the integral in the
// unseen lower hemisphere also keeps the portable texture count intact.
export async function climate(gpu,globals,frame,sceneReady){
  const {device,layout,group,shader,pipelineLayout}=gpu
  const out=[GPUShaderStage.COMPUTE,'write-only',{format:'rgba8unorm'}]
  const io=layout('Weather history and sky convolutions',[out,out])
  const output=(label,size)=>device.createTexture({label,size,format:'rgba8unorm',
    usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.COPY_SRC})
  const sky=output('Incident hemispheres',[800,112])
  const dew=output('Recent insolation',[392,392])
  const resources=group('Upper reflection',io,[sky,dew])
  const module=await shader('Incident light field',frame+code)
  const pipeline=pipelineLayout(globals,io)
  const [retain,filter,integral]=await Promise.all(['moisture','filterSky','integrateDome'].map(entryPoint=>
    device.createComputePipelineAsync({label:entryPoint,layout:pipeline,compute:{module,entryPoint}})))
  let first=true
  const {maps}=await sceneReady
  return (cmd,header,timers)=>{
    const pass=cmd.beginComputePass({label:'Light from the sky',...timers.mark('Reflectance')})
    pass.setBindGroup(0,header);pass.setBindGroup(1,resources)
    if(first){
      pass.setPipeline(retain)
      pass.dispatchWorkgroups(49,49)
    }
    pass.setPipeline(filter)
    pass.dispatchWorkgroups(25,9,4)
    pass.setPipeline(integral)
    pass.dispatchWorkgroups(5,5,6)
    pass.end()
    if(first)cmd.copyTextureToTexture({texture:dew},{texture:maps.sky,origin:[7424,3296]},[392,392])
    cmd.copyTextureToTexture({texture:sky},{texture:maps.sky,origin:[4096,3712]},[800,112])
    first=false
  }
}
