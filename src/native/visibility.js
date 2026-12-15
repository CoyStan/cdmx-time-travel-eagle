// Conservative current-view occlusion. No readback and no dependence
// on previous frames, so free flight and abrupt photo cuts share this path.
export async function thickness(gpu,planes,solids){
  const {device,tex,layout,pipelineLayout,group,buffer}=gpu
  const code=await gpu.shader('Interior depth hierarchy',planes)
  const V=GPUShaderStage.VERTEX,C=GPUShaderStage.COMPUTE
  const config=layout('Opaque interior hulls',[[V,'read-only-storage'],[V,'uniform']])
  const store=layout('Furthest blockers',[[C,'depth'],[C,'storage']])
  const depth=tex('Visibility raster',512,256,'depth32float')
  const pyramid=buffer('Furthest surface hierarchy',(43520+17+512)*4,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST|GPUBufferUsage.COPY_SRC)
  const walls=buffer('Occluding buildings',new Float32Array(solids),GPUBufferUsage.STORAGE)
  const quads=[0,1,3,2,4,6,7,5,0,2,6,4,1,5,7,3,0,4,5,1,2,3,7,6]
  const faces=[]
  for(let i=0;i<quads.length;i+=4){
    const [a,b,c,d]=quads.slice(i,i+4);faces.push(a,b,c,a,c,d)
  }
  const index=buffer('Interior box',new Uint16Array(faces),GPUBufferUsage.INDEX)
  const input=group('Read visibility',store,[depth,pyramid])
  const [draw,reduce]=await Promise.all([
    device.createRenderPipelineAsync({label:'Conservative coverage',layout:pipelineLayout(config),
      vertex:{module:code,entryPoint:'solid'},depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'greater'}}),
    device.createComputePipelineAsync({label:'Reverse depth hierarchy',layout:pipelineLayout(config,store),compute:{module:code,entryPoint:'reduce'}})
  ])
  gpu.info.blockers=solids.length/8
  function scope(label,clip){
    const params=group(label+' small depth',config,[walls,clip])
    return cmd=>{
      const pass=cmd.beginRenderPass({label:label+' interiors',colorAttachments:[],depthStencilAttachment:{
        view:depth.createView(),depthLoadOp:'clear',depthClearValue:0,depthStoreOp:'store'}})
      pass.setPipeline(draw);pass.setBindGroup(0,params)
      pass.setIndexBuffer(index,'uint16');pass.drawIndexed(36,solids.length/8);pass.end()
      const p=cmd.beginComputePass({label:label+' blockers'})
      p.setPipeline(reduce);p.setBindGroup(0,params);p.setBindGroup(1,input)
      p.dispatchWorkgroups(32,16);p.end()
    }
  }
  return {pyramid,scope}
}
