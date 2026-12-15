import {sampling} from './swell.js'
import code from './shaders/dew.wgsl?raw'
import drainage from './shaders/drainage.wgsl?raw'
import {runoffTable,runoffRecords} from './runoff.js'

// Each hand has ten primaries and a long first secondary. Keep the water
// history in the tail of the existing vertex-readable feather buffer.
import {vanes} from './plumage.js'
export {vanes}
export const wetCode=slots=>sampling+(code+drainage).replaceAll('BLADE_SLOTS',slots+'u')
export function tipTable({shafts,tips}){
  if(shafts.length!==vanes||tips.length!==14)throw Error('Incomplete set of flight feathers')
  const data=new Float32Array(8*vanes)
  for(let i=0;i<vanes;i++){
    const side=+(i>=11),digit=i%11
    const index=digit<7?19+digit:25-digit
    const shaft=shafts[i]
    const pos=digit<7?tips[digit+7*side]:shaft.slice(4,7)
    const root=shaft.slice(1,4)
    const web=shaft.slice(4,7).map((v,j)=>v+(root[j]-v)*.171)
    data.set([...pos,index+25*side,...web,0],8*(index-15+side*11))
  }
  return data
}

export async function wetting(gpu,quills,surface,air,cursor,wingData){
  const {device,buffer,layout,shader,group,pipelineLayout}=gpu
  const C=GPUShaderStage.COMPUTE,ro=[C,'read-only-storage'],rw=[C,'storage']
  const points=new Float32Array(8*(vanes+runoffRecords/2))
  points.set(tipTable(wingData))
  if(air.runoff===runoffRecords)points.set(runoffTable(wingData),vanes*8)
  const tips=buffer('Cut feather edges',points,GPUBufferUsage.UNIFORM)
  const values=new Float32Array(4)
  const clock=buffer('Vane water clock',16,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
  const bind=layout('Vane water',[[C,'uniform'],[C,'uniform'],ro,rw,rw,rw])
  const data=group('Vane contacts',bind,[tips,clock,quills.palette,quills.shape,air.stream,cursor])
  const module=await shader('Water retained by flight feathers',wetCode(air.bladeSlots))
  const kernel=await device.createComputePipelineAsync({label:'Wet feathers',layout:pipelineLayout(bind,surface.layout),
    compute:{module,entryPoint:'coat'}})
  function step(cmd,time,dt,reset){
    if(!reset&&dt===0)return
    values.set([time,dt,+reset,air.bladeStart])
    gpu.write(clock,values)
    const pass=cmd.beginComputePass({label:'Wetting, drainage and spray'})
    pass.setBindGroup(0,data)
    pass.setBindGroup(1,surface.binding)
    pass.setPipeline(kernel);pass.dispatchWorkgroups(1);pass.end()
  }
  return {step,tips}
}
