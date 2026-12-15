import {sampling} from './swell.js'
import code from './shaders/blade.wgsl?raw'
export const bladeCode=(beads,sheets)=>sampling+code.replaceAll('BLADE_SLOTS',beads+'u').replaceAll('SHEET_SLOTS',sheets+'u')
// Connect the solved pose directly to the surface. The new wind field
// and shipping pressure are available before we advance the local
// disturbance solver. No CPU readback is needed in the game.
export async function bladeContact(gpu,water,actors,air,surface){
  const {device,shader,group,layout,buffer,pipelineLayout}=gpu
  const C=GPUShaderStage.COMPUTE,R=[C,'storage']
  const bindings=layout('Blade contact',[[C,'read-only-storage'],R,R,R,[C,'uniform']])
  const clock=buffer('Spray clock',48,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
  const cursor=buffer('Spray and sheet cursors',8,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC)
  const {impulses}=water
  const entries=group('Lake inputs',bindings,[actors,impulses,air.stream,cursor,clock])
  const module=await shader('Paddle entry',bladeCode(air.bladeSlots,air.sheetSlots))
  const pipeline=await device.createComputePipelineAsync({label:'Submerged blades',
    layout:pipelineLayout(bindings,surface.layout),compute:{module,entryPoint:'contact'}})
  const values=new Float32Array(12)
  function dispatch(cmd,count,time,dt,heights){
    values.set(heights,4)
    values[0]=count;values[1]=time;values[2]=dt;values[3]=air.bladeStart
    gpu.write(clock,values)
    const pass=cmd.beginComputePass({label:'Paddle and airborne water'})
    pass.setPipeline(pipeline);pass.setBindGroup(0,entries)
    pass.setBindGroup(1,surface.binding)
    pass.dispatchWorkgroups(1);pass.end()
  }
  return {dispatch,cursor,values}
}
