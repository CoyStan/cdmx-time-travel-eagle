import {cueLayout,cueStride} from './cue.js'
import {fabric} from './fabric.js'
import {sampling} from './swell.js'
import {landings} from './procession.js'
// Actor IDs never depend on the cull order. The prior posed joints therefore
// survive changes of camera, detail mesh and visibility bin.
const block=32
export function casting(capacity,boatCount=0){
  const strokes=new Float32Array(Math.max(1,boatCount)*16)
  let afloat=0
  let used=0,batch=0
  const cues=new Float32Array(Math.ceil(capacity/block)*block*cueStride)
  const routes=new Float32Array(capacity*12),watch=new Float32Array(12)
  function frame(eye,time,dt,reset,eagle){
    watch.set([eye.x,eye.y,eye.z,dt,eagle.x,eagle.y,eagle.z,time,+reset,0,0,0])
  }
  function cue(instance,seed,mood,role,look,shock,time,extra=0,p){
    const k=used*12
    routes[k]=p.flowX;routes[k+1]=p.flowZ;routes[k+2]=p.halo;routes[k+3]=p.freedom
    const blend=p.authority||0
    routes[k+4]=p.sx*blend;routes[k+5]=p.sz*blend;routes[k+6]=blend;routes[k+7]=p.grade
    routes[k+8]=p.clan;routes[k+9]=p.exchange?.yaw??(p.companion?1.25*p.partner+p.a:p.a)
    routes[k+10]=role===4||role===8||role===9?2:p.narrow?3+p.narrow:p.lane?.corridor<.8?3.246:p.lane?1:0;routes[k+11]=p.approach||0
    if(role===4||role===8||role===9){
      const j=afloat++*16
      strokes.set(p.sweep,j)
      if(role===8)strokes.set(p.seat,j+12)
      // Only passengers need the seat. The paddler and moored hull
      // use this lane to finish turning over after the crew separate.
      else strokes[j+12]=p.tilt?.extra||0
    }
    if(p.deal){p.slot=used;p.batch=batch}
    const offset=used++*cueStride
    const r=p.response
    // Snatching a flower interrupts a gait or a rowing stroke. Use
    // separate poses without changing physical contact or replay data.
    cues[offset+12]=r?.snatch?(r.craft?8:7):r?.type||0
    cues[offset+13]=r?.age||0
    cues[offset+14]=r?.side||0
    cues[offset+15]=r?.force||0
    cues[offset+8]=p.preparing?-p.preparing:0
    // Signed shoulder lead outside a two-person handoff. match() owns
    // this channel for both members during an exchange.
    cues[offset+9]=p.flinch||0
    // Free hands can reach towards a walker who has fallen. Trading
    // partners still own these two lanes during a handoff.
    // A swimming actor needs the actual rail in its scaled frame.
    // Neither the street aid nor trade channels apply on a boat.
    cues[offset+10]=r?.width??(r?.answer||p.concern||0)
    cues[offset+11]=r?.rise??(p.attentionSide||0)
    cues[offset]=instance;cues[offset+1]=seed;cues[offset+2]=mood;cues[offset+3]=role
    cues[offset+4]=look;cues[offset+5]=shock;cues[offset+6]=time;cues[offset+7]=extra
  }
  function match(a,b,sample,phase){
    if(a.batch!==batch||b.batch!==batch)return
    for(let k=0;k<2;k++){
      const offset=(k?b:a).slot*cueStride
      cues[offset+8]=(k?a:b).slot+1
      cues[offset+9]=k?-1:1
      cues[offset+10]=phase
      cues[offset+11]=sample+1
    }
  }
  return {capacity,cues,cue,match,frame,watch,routes,strokes,get boatCount(){return afloat},reset(){used=afloat=0;batch++},get count(){return used}}
}
// The actor kernels are among the slowest shaders to compile on Metal.
// They depend on the rig convention, not on actors placed on the map.
export async function prepareActors({device,layout,pipelineLayout,shader},code,circulation){
  const C=GPUShaderStage.COMPUTE
  const read=[C,'read-only-storage'],store=[C,'storage']
  const routesLayout=layout('Circulation',[read,read,read,store,store,store,store,[C,'uniform']])
  const bindings=layout('Actor animation',[read,read,read,store,read,store,read,read])
  const [module,streets]=await Promise.all([
    shader('Anatomy and stride',cueLayout+code),
    shader('Movement and anticipation',cueLayout+circulation)
  ])
  const traffic=name=>device.createComputePipelineAsync({label:name,layout:pipelineLayout(routesLayout),compute:{module:streets,entryPoint:name}})
  const [pipeline,arrive,resolve]=await Promise.all([
    device.createComputePipelineAsync({label:'Performances',layout:pipelineLayout(bindings),compute:{module,entryPoint:'perform'}}),
    traffic('arrive'),traffic('resolve')
  ])
  return {pipeline,bindings,arrive,resolve,routesLayout}
}

export async function acting(gpu,scene,objects,actors,water,values,clothCode){
  const {pipeline,bindings,arrive,resolve,routesLayout}=actors
  const {device,shader,layout,pipelineLayout,group,buffer}=gpu
  const C=GPUShaderStage.COMPUTE
  const parts=scene.company
  const data=scene.pack.performers.flatMap(model=>model.flatMap(p=>[...p,1]))
  data.push(...scene.pack.eyes.flat())
  const pivots=buffer('Body proportions',new Float32Array(data),GPUBufferUsage.STORAGE)
  const cues=buffer('Actions',parts.cues.byteLength,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST)
  const bones=buffer('Current and previous actor palettes',parts.capacity*32*96,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC)
  const read=[C,'read-only-storage'],store=[C,'storage']
  const routes=buffer('Street destinations',parts.routes.byteLength,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST)
  const watch=buffer('Street clock',48,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
  const cells=buffer('2.18 m bins',128*128*4,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST)
  const lane=buffer('Near neighbours',parts.capacity*48,GPUBufferUsage.STORAGE)
  const agents=buffer('Pedestrian state',parts.capacity*48,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC)
  const solved=buffer('Balance and attention',parts.capacity*48,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC)
  const citizens=group('Neighbourhood',routesLayout,[objects,cues,routes,cells,lane,agents,solved,watch])
  const feet=buffer('Placed soles',parts.capacity*64,GPUBufferUsage.STORAGE)
  const stairs=buffer('Step centres and bearings',landings,GPUBufferUsage.STORAGE)
  const strokes=buffer('Drive and blade entry',parts.strokes.byteLength,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST)
  const trim=buffer('Inertia about the waterline',parts.capacity*32,GPUBufferUsage.STORAGE)
  const course=layout('Boat motion',[read,read,store,store,[C,'uniform']])
  const loads=group('Boat motion',course,[objects,cues,strokes,trim,watch])
  const fit=await device.createComputePipelineAsync({label:'Fit the waterplane',
    layout:pipelineLayout(course,water.layout),compute:{module:await shader('Displaced water',sampling+cueLayout+water.buoyancy),entryPoint:'buoyancy'}})
  const resources=group('Cast',bindings,[objects,cues,pivots,bones,solved,feet,stairs,strokes])
  const cloth=await fabric(gpu,scene,values,bones,watch,pivots,clothCode)
  function update(cmd,power,timers){
    if(!parts.count)return
    const groups=Math.ceil(parts.count/block)
    parts.cues.fill(-1,parts.count*cueStride,groups*block*cueStride)
    gpu.write(cues,parts.cues.subarray(0,groups*block*cueStride))
    parts.watch[9]=parts.count
    parts.watch[10]=parts.boatCount
    gpu.write(routes,parts.routes.subarray(0,parts.count*12))
    gpu.write(watch,parts.watch)
    if(parts.boatCount){
      gpu.write(strokes,parts.strokes.subarray(0,16*parts.boatCount))
      const buoy=cmd.beginComputePass({label:'Buoyancy'})
      buoy.setPipeline(fit);buoy.setBindGroup(0,loads);buoy.setBindGroup(1,water.binding)
      buoy.dispatchWorkgroups(Math.ceil(parts.boatCount/64));buoy.end()
    }
    cmd.clearBuffer(cells)
    const flow=cmd.beginComputePass({label:'Group movement'})
    flow.setPipeline(arrive);flow.setBindGroup(0,citizens)
    flow.dispatchWorkgroups(Math.ceil(parts.count/64))
    flow.setPipeline(resolve);flow.dispatchWorkgroups(Math.ceil(parts.count/64))
    flow.end()
    const pass=cmd.beginComputePass({label:'Foot placement and gesture',...timers.mark('Cast')})
    pass.setPipeline(pipeline);pass.setBindGroup(0,resources)
    pass.dispatchWorkgroups(groups);pass.end()
    cloth.run(cmd,power,timers)
  }
  return {bones,cloth,update,cues,pivots,objects,solved,agents,feet,watch}
}
