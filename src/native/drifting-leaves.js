// Surface litter rides the actual water and pressure fields. A fixed
// world-cell key owns each particle's impulse history. A compute pass
// packs only survivors for one indexed indirect draw in the lake pass.
import field from './shaders/drifting-leaves.wgsl?raw'

export const surfaceLitterCode=port=>'\nconst litterCity='+port+'u;\n'+field

export async function driftingLeaves(gpu,water,waterFrame,lakeLayout,pipeline,targets,depth,mirrorLayout,fill){
  const {device,buffer,layout,pipelineLayout,group}=gpu
  const U=GPUBufferUsage
  const C=GPUShaderStage.COMPUTE
  const particleCount=48*48*8
  const memory=buffer('Drift and turning',particleCount*48,U.STORAGE)
  const pieces=buffer('Visible leaves',particleCount*80,U.STORAGE|U.VERTEX)
  const pattern=[]
  for(let i=0;i<8;i++)for(let j=0;j<4;j++){
    const k=i*5+j
    pattern.push(k,k+1,k+5,k+5,k+1,k+6)
  }
  const mesh=buffer('Rib, curled blades and wet edge',new Uint16Array(pattern),U.INDEX)
  const args=buffer('Visible leaf count',new Uint32Array([pattern.length,0,0,0,0]),U.INDIRECT|U.STORAGE|U.COPY_DST|U.COPY_SRC)
  const floatLayout=layout('Floating objects',[[C,'storage'],[C,'storage'],null,[C,'storage']])
  const dataset=group('Floating objects',floatLayout,[memory,pieces,null,args])
  const vertices=[{stepMode:'instance',arrayStride:80,attributes:Array.from({length:5},(_,shaderLocation)=>({
    shaderLocation,format:'float32x4',offset:16*shaderLocation
  }))}]
  const [update,blade,stamp,reflected]=await Promise.all([
    device.createComputePipelineAsync({label:'Current, wind and impulses',layout:pipelineLayout(waterFrame,floatLayout),
      compute:{module:water,entryPoint:'carryLeaves'}}),
    pipeline('Drift at the waterline',water,lakeLayout,'floatingLeaf','wetLeaf',targets,depth,vertices),
    // The split renderer resolves the mirrored image against read-only
    // depth. Stamp the outline in its opaque pass and light it at equality.
    fill&&pipeline('Leaf depth',water,mirrorLayout,'invertedLeaf','leafMask',
      fill.map(t=>({format:t.format,writeMask:0})),depth,vertices),
    pipeline('Reflected leaves',water,mirrorLayout,'invertedLeaf','leafReflection',[targets[0]],
      fill?{...depth,depthWriteEnabled:false,depthCompare:'equal'}:depth,vertices)
  ])
  let active=false
  function step(cmd,header,timers,enabled){
    active=enabled
    if(!active)return
    cmd.clearBuffer(args,4,4)
    const pass=cmd.beginComputePass({label:'Transport leaves',...timers.mark('Surface drift')})
    pass.setPipeline(update)
    pass.setBindGroup(0,header);pass.setBindGroup(1,dataset)
    pass.dispatchWorkgroups(particleCount/64)
    pass.end()
  }
  function draw(pass,technique=blade){
    if(!active)return
    pass.setPipeline(technique)
    pass.setVertexBuffer(0,pieces)
    pass.setIndexBuffer(mesh,'uint16')
    pass.drawIndexedIndirect(args,0)
  }
  function mirror(pass,eye,light,mask=false){
    if(!active||mask&&!stamp)return
    pass.setBindGroup(0,eye.lakeHeader);pass.setBindGroup(1,eye.subset.subset)
    pass.setBindGroup(2,light)
    draw(pass,mask?stamp:reflected)
  }
  return {step,draw,args,mirror}
}
