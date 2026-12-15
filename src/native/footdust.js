import {cueLayout} from './cue.js'
import steps from './shaders/footdust.wgsl?raw'
export const dustCode=cueLayout+steps

// Run immediately after the gait solver. No readback or changes to
// pedestrian decisions, collision, skeletal animation or camera motion.
export async function dust(gpu,cast,company,air){
  const {device,buffer,layout,pipelineLayout,group}=gpu
  const C=GPUShaderStage.COMPUTE,read=[C,'read-only-storage'],write=[C,'storage']
  const inputs=layout('Sole contacts',[read,read,read,read,write,write,write,[C,'uniform']])
  // Keep one vec4 for the last phase of each walker. Reuse the tail
  // of the same buffer for one pair of vec4s per emitted dust sample.
  const first=Math.ceil(company.capacity/2),count=air.dustSlots
  const phases=buffer('Last footfall',32*(first+count),GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST|GPUBufferUsage.COPY_SRC)
  const cursor=buffer('Path dust cursor',4,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST)
  const values=group('Passing steps',inputs,[cast.objects,cast.cues,cast.solved,cast.feet,phases,cursor,air.stream,cast.watch])
  const module=await gpu.shader('Footfalls',dustCode)
  const constants={BEGIN:air.dustStart,CAPACITY:air.dustSlots}
  const pipeline=await device.createComputePipelineAsync({label:'Footfalls',layout:pipelineLayout(inputs),compute:{module,entryPoint:'footfall',constants}})
  function move(cmd,dt,cut){
    if(cut){
      cmd.clearBuffer(phases)
      cmd.clearBuffer(cursor)
      cmd.clearBuffer(air.stream,air.dustStart*48,air.dustSlots*48)
    }
    if(!company.count||dt<=0&&!cut)return
    const pass=cmd.beginComputePass({label:'Market dust'})
    pass.setPipeline(pipeline)
    pass.setBindGroup(0,values)
    pass.dispatchWorkgroups(Math.ceil(company.count/32))
    pass.end()
  }
  return {move,cursor,phases,first,count}
}
