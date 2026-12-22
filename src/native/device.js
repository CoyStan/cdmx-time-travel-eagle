export async function graphics(canvas,onError){
  if(!navigator.gpu)throw Error('WebGPU unavailable. Open in a recent Chrome with hardware acceleration enabled.')
  const windows=navigator.userAgentData?.platform==='Windows'
  const adapter=await navigator.gpu.requestAdapter(windows?{}:{powerPreference:'high-performance'})
  if(!adapter)throw Error('Cannot access a hardware WebGPU adapter.')
  const optional=['indirect-first-instance','timestamp-query','clip-distances']
  const requested=optional.filter(f=>adapter.features.has(f))
  if(!requested.includes('indirect-first-instance'))throw Error('This game requires indirect-first-instance.')
  const query=new URLSearchParams(location.search)
  const deferred=query.get('review')==='buffer'&&query.get('lighting')==='late'&&
    adapter.info.architecture==='swiftshader'&&adapter.limits.maxColorAttachmentBytesPerSample>=128
  const device=await adapter.requestDevice({label:'Valley of Mexico',requiredFeatures:requested,
    requiredLimits:{...(deferred?{maxColorAttachmentBytesPerSample:128}:{}),maxTextureDimension2D:Math.min(16384,adapter.limits.maxTextureDimension2D),maxSampledTexturesPerShaderStage:Math.min(25,adapter.limits.maxSampledTexturesPerShaderStage)}})
  const {vendor,architecture,description}=adapter.info
  const platform=navigator.userAgentData?.platform||navigator.platform||''
  const info={vendor,architecture,description,platform,requested,shaders:[],errors:[],lighting:deferred?'late':'forward'}
  const fail=(error)=>{const msg=error?.message||String(error);info.errors.push(msg);onError(msg)}
  device.addEventListener('uncapturederror',e=>{e.preventDefault();fail(e.error)})
  device.lost.then(data=>{if(data.reason!=='destroyed')fail('GPU device lost. '+data.message)})
  // A local headless review can read the final display pass back from
  // WebGPU without a window-system swap chain. All passes and the display
  // format match play. There is no CPU rendering or readback in play.
  const offscreen=new URLSearchParams(location.search).get('review')==='buffer'
  const format=navigator.gpu.getPreferredCanvasFormat()
  const usage=GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC
  let target
  const context=offscreen?{getCurrentTexture(){
    const {width,height}=canvas
    if(width!==target?.width||height!==target?.height){
      target?.destroy()
      target=device.createTexture({label:'Display readback',size:[width,height],format,usage})
    }
    return target
  }}:canvas.getContext('webgpu')
  if(!offscreen)context.configure({device,format,alphaMode:'opaque',usage})
  info.display=offscreen?'buffer':'canvas'
  function buffer(label,data,usage){
    const upload=typeof data!=='number'
    const b=device.createBuffer({label,size:upload?data.byteLength:data,usage,mappedAtCreation:upload})
    if(upload){
      new Uint8Array(b.getMappedRange()).set(new Uint8Array(data.buffer,data.byteOffset,data.byteLength))
      b.unmap()
    }
    return b
  }
  function tex(label,w,h,format='rgba16float',extra=0,layers=1,mipLevelCount=1){
    const base=GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT
    return device.createTexture({label,size:[w,h,layers],format,mipLevelCount,usage:base|extra})
  }
  async function shader(label,code){
    const module=device.createShaderModule({label,code})
    const {messages}=await module.getCompilationInfo()
    info.shaders.push({label,lines:code.split('\n').length,messages:messages.map(m=>m.message)})
    const errors=messages.filter(m=>m.type==='error')
    if(errors.length)throw Error(label+'\n'+errors.map(e=>e.lineNum+':'+e.linePos+' '+e.message+'\n'+code.split('\n')[e.lineNum-1]).join('\n'))
    for(const m of messages)console.warn(label+' '+m.lineNum+' '+m.message)
    return module
  }
  function layout(label,entries){
    return device.createBindGroupLayout({label,entries:entries.map((option,binding)=>{
      if(!option)return null
      const [visibility,type,extra]=option
      let def
      if(type==='uniform'||type==='read-only-storage'||type==='storage')def={buffer:{type,...extra}}
      else if(type==='filtering'||type==='comparison'||type==='non-filtering')def={sampler:{type}}
      else if(type==='write-only')def={storageTexture:{access:type,...extra}}
      else def={texture:{sampleType:type,...extra}}
      return {binding,visibility,...def}
    }).filter(Boolean)})
  }
  const pipelineLayout=(...bindGroupLayouts)=>device.createPipelineLayout({bindGroupLayouts})
  function group(label,layout,resources){
    return device.createBindGroup({label,layout,entries:resources.map((r,binding)=>r&&({binding,resource:r instanceof GPUBuffer?{buffer:r}:r instanceof GPUTexture?r.createView():r})).filter(Boolean)})
  }
  const write=(b,data,offset=0)=>device.queue.writeBuffer(b,offset,data)
  return {device,canvas,context,format,info,buffer,tex,shader,layout,pipelineLayout,group,write}
}

// Device-side times rather than estimates from the JS submission interval.
// Readbacks are infrequent and asynchronous and never block a flight frame.
export function profiler({device,buffer,info}){
  const capacity=96, supported=device.features.has('timestamp-query')
  if(!supported)return {start(){},mark(){return {}},resolve(){},read(){}}
  const querySet=device.createQuerySet({label:'Pass times',type:'timestamp',count:capacity})
  const results=buffer('Timing resolve',capacity*8,GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC)
  const host=buffer('Timing readback',capacity*8,GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ)
  let names=[],busy=false,sampling=false
  info.history=[]
  return {
    start(seq){sampling=!busy&&(seq<6||seq%18===0||info.benchmark);if(sampling)names=[]},
    mark(name){
      if(!sampling||names.length>=capacity/2)return {}
      const i=names.length*2
      names.push(name)
      return {timestampWrites:{querySet,beginningOfPassWriteIndex:i,endOfPassWriteIndex:i+1}}
    },
    resolve(cmd){
      if(!sampling)return
      cmd.resolveQuerySet(querySet,0,names.length*2,results,0)
      cmd.copyBufferToBuffer(results,0,host,0,names.length*16)
    },
    read(){
      if(!sampling)return
      busy=true
      host.mapAsync(GPUMapMode.READ).then(()=>{
        const values=new BigUint64Array(host.getMappedRange())
        const times={}
        for(let i=0;i<names.length;i++)times[names[i]]=Number(values[i*2+1]-values[i*2])*.000001
        times.total=Number(values[names.length*2-1]-values[0])*.000001
        info.ms=times;info.history.push(times)
        if(info.history.length>160)info.history.shift()
        host.unmap();busy=false
      }).catch(()=>{busy=false})
    }
  }
}
