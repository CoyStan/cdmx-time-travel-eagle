import transport from './shaders/current.wgsl?raw'
import code from './shaders/lee.wgsl?raw'

// Integrate upwind obstacles and shoreline influence during lighting
// warmup. Use the spare part of the lower hemisphere for the result.
export async function prepareWind({layout,shader,device,pipelineLayout},globals,frame){
  const C=GPUShaderStage.COMPUTE
  const block=layout('Upwind skyline',[[C,'depth'],[C,'float'],[C,'write-only',{format:'rgba8unorm'}]])
  const mixLayout=layout('Channel transport',[null,[C,'float'],[C,'write-only',{format:'rgba8unorm'}],[C,'float'],[C,'write-only',{format:'rgba16float'}]])
  const shape=pipelineLayout(globals,mixLayout)
  const module=await shader('Fetch across the valley',frame+code+transport)
  const pipeline=await device.createComputePipelineAsync({label:'Lee',layout:pipelineLayout(globals,block),
    compute:{module,entryPoint:'shelter'}})
  const entries=['siltSources','channelHead','channelFlow','meander','estuary']
  const stages=await Promise.all(entries.map(entryPoint=>device.createComputePipelineAsync({
    layout:shape,label:entryPoint,compute:{module,entryPoint}
  })))
  return {block,pipeline,mixLayout,stages}
}

export function windAndDepth({device,group},{block,pipeline,mixLayout,stages},command,header,maps,roofs,shore){
  const side=1344
  const field=device.createTexture({label:'Wind, depth and sediment',size:[side,side],format:'rgba8unorm',
    usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.COPY_SRC})
  const options=group('Roofs and banks',block,[roofs,shore,field])
  const pass=command.beginComputePass({label:'Windward cover'})
  pass.setPipeline(pipeline)
  pass.setBindGroup(0,header)
  pass.setBindGroup(1,options)
  pass.dispatchWorkgroups(side/8,side/8)
  pass.end()
  command.copyTextureToTexture({texture:field},{texture:maps.sky,origin:[2560,2688]},[side,side])
  // Warmup only. Four short-lived textures including the original wind
  // atlas. Reuse both the real bank SDF and the daylight sampling layout.
  const target=(label,size,format,readable)=>device.createTexture({label,size,format,
    usage:GPUTextureUsage.STORAGE_BINDING|(readable?GPUTextureUsage.TEXTURE_BINDING:GPUTextureUsage.COPY_SRC)})
  const strip=target('Pressure, dissolved and suspended matter',[2048,512],'rgba8unorm',false)
  const pair=[0,1].map(k=>target('Tracer field '+k,[1024,1024],'rgba16float',true))
  const inputs=pair.map((t,i)=>group('Channel step '+i,mixLayout,[null,shore,strip,t,pair[1-i]]))
  const water=command.beginComputePass({label:'Settling and suspended sediment'})
  water.setBindGroup(0,header)
  let step=0
  for(const [i,n] of [[0,1],[1,32],[2,1],[3,17],[4,1]]){
    water.setPipeline(stages[i])
    for(let k=0;k<n;k++){
      water.setBindGroup(1,inputs[step++&1])
      water.dispatchWorkgroups(128,128)
    }
  }
  water.end()
  command.copyTextureToTexture({texture:strip},{texture:maps.sky,origin:[4096,2560]},[2048,512])
  return {destroy(){for(const t of [field,strip,...pair])t.destroy()}}
}
