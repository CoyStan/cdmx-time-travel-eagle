import {scree} from './scree.js'
import {chipLoad,spall,eddy} from './spall.js'
import {integrateInterface} from './furnace.js'
import {readHull} from './hulls.js'
import {shedLeaves,shedPetals,scatterDust,scuff} from './debris.js'
import {quayFan,quaySlots,quaySheet} from './quay-spray.js'
import {burst,airTrail,finSpray,risingLip} from './breaking-water.js'
import {boatSpray} from './boat-spray.js'
import {partingSpray,screenDust} from './breach-wash.js'
import {injectJet} from './bow-spray.js'
import {liftGrains} from './downwash.js'
import code from './shaders/weather.wgsl?raw'
import chalk from './shaders/whiting.wgsl?raw'
import {deposits,retireFloorDust,cloudRecords} from './whiting.js'
import entrained from './shaders/entrained.wgsl?raw'
import rail from './shaders/rail-film.wgsl?raw'
import {railSpray,railRecords,segments} from './rail-film.js'
import runoff from './shaders/runoff.wgsl?raw'
import {runoffRecords,runoffCount} from './runoff.js'
import sheets from './shaders/sheet.wgsl?raw'
import liquid from './shaders/impact-water.wgsl?raw'
import {impactWater,impactRecords,impactShader} from './impact-water.js'
import thermals from './shaders/rising.wgsl?raw'
import copal from './shaders/copalli.wgsl?raw'
import powdered from './shaders/powder.wgsl?raw'
const columns=18
export const atmosphereCode=code+copal+thermals.replace('PARCEL_COUNT',columns)+powdered+chalk+sheets+entrained+runoff
  +impactShader(liquid,railRecords+runoffRecords)
  +rail.replace('RAIL_BASE',railRecords+runoffRecords).replace('RAIL_COLS',segments)
import {burners,airCells} from './incense.js'
import {random} from './math.js'
const {max,min,abs,hypot}=Math
// Compact XZ light lists for the lit copal burners. The list uses
// absolute addresses so empty cells cost only one buffer read.
export function lamps(gpu,city){
  const cells=160,scale=10
  const bins=Array.from({length:cells*cells},()=>[])
  for(const [x,y,z,k,kind] of city.smoke){
    if(k<.47&&kind!=='embers')continue
    const reach=k*5.9
    const along=t=>Math.floor(t/scale)+cells/2
    for(let i=along(x-reach);i<=along(x+reach);i++)for(let j=along(z-reach);j<=along(z+reach);j++){
      if(i<0||j<0||i>=cells||j>=cells)continue
      bins[i+j*cells].push(x,y,z,k)
    }
  }
  const header=new Float32Array(bins.length*4+bins.reduce((n,q)=>n+q.length,0))
  let first=bins.length*4
  for(let i=0;i<bins.length;i++){
    header[i*4]=first*.25
    header.set(bins[i],first)
    first+=bins[i].length;header[i*4+1]=first*.25
  }
  integrateInterface(header)
  return gpu.buffer('Incense light lists',header,GPUBufferUsage.STORAGE)
}
export async function atmosphere(gpu,globals,light,frameCode,lightCode,pipeline,depth,sceneReady){
  const {shader,layout,pipelineLayout,group,buffer}=gpu
  const F=GPUShaderStage.FRAGMENT
  const resources=layout('Airborne matter',[[GPUShaderStage.VERTEX,'read-only-storage'],[F,'depth'],[F,'float',{viewDimension:'3d'}],[F,'filtering'],[F,'float'],[F,'float',{viewDimension:'3d'}]])
  const module=await shader('Spray and incense',frameCode+lightCode+atmosphereCode)
  const color={operation:'add',srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'}
  const alpha={operation:'add',srcFactor:'zero',dstFactor:'one'}
  const blend={color,alpha}
  const vector={color,alpha:{operation:'max',srcFactor:'one',dstFactor:'one'}}
  const targets=[{format:'rgba16float',blend},{format:'rgba16float',blend:vector}]
  const fog=[{format:'rgba16float',blend:{color,alpha:{operation:'add',srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}]
  const config=pipelineLayout(globals,resources,light)
  const add={operation:'add',srcFactor:'one',dstFactor:'one'}
  const format='rgba8unorm-srgb'
  const shade=gpu.device.createTexture({label:'Light through cooking smoke',format,size:[896,896],
    usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC})
  const [solar,sheer,streamers,draw,skin,fan,beads,rising,stove,brush,solidFlakes]=await Promise.all([
    pipeline('Soot at four heights',module,pipelineLayout(globals,resources),'againstSun','soot',
      [{format,blend:{color:add,alpha:add}}]),
    pipeline('Breaking wave along rolling hull',module,config,'sheer','spindrift',targets,{...depth,depthWriteEnabled:false}),
    pipeline('Sheets released from wet plumage',module,config,'pullFilm','waterStrand',targets,{...depth,depthWriteEnabled:false}),
    pipeline('Droplets, copal smoke and fire',module,config,'air','atmosphere',targets,{...depth,depthWriteEnabled:false}),
    pipeline('Shedding sheets of water',module,config,'membrane','spindrift',targets,{...depth,depthWriteEnabled:false}),
    pipeline('Displaced hull water',module,config,'impactFan','impactFilm',targets,{...depth,depthWriteEnabled:false}),
    pipeline('Shattered spray',module,config,'impactDrops','impactScatter',targets,{...depth,depthWriteEnabled:false}),
    pipeline('Rising columns',module,config,'convectionTail','risingSmoke',fog,{...depth,depthWriteEnabled:false}),
    pipeline('Vents and incense',module,config,'air','stoveSmoke',fog,{...depth,depthWriteEnabled:false}),
    pipeline('Fine dust along a wall',module,config,'releaseDust','chalkLight',fog,{...depth,depthWriteEnabled:false}),
    scree(gpu,globals,light,frameCode,lightCode,pipeline,targets,depth)
  ])
  const r=random(6216)
  const {city}=await sceneReady
  const smoke=burners(city)
  // burners() lays out the continuous sources ahead of hot coals.
  let stoves=0
  while(stoves<smoke.length/12&&smoke[stoves*12+11]===1)stoves++
  const field=airCells(gpu)
  const slots=3968,bladeSlots=6144,sheetSlots=768
  const airborne=new Float32Array(smoke.length+12*slots)
  airborne.set(smoke)
  const dustStart=airborne.length/12,dustSlots=768
  const bladeStart=dustStart+dustSlots
  const sheetStart=bladeStart+bladeSlots
  const quayStart=sheetStart+sheetSlots
  const shoreline=new Float32Array(12*quaySlots)
  const startCloud=quayStart+quaySlots,startImpact=startCloud+cloudRecords
  const extended=new Float32Array((startImpact+impactRecords+railRecords+runoffRecords)*12)
  const pigment=new Float32Array(cloudRecords*12)
  extended.set(airborne)
  const stream=buffer('Aerosols',extended,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST)
  const spray=railSpray(gpu,stream,startImpact+impactRecords)
  const surge=impactWater(gpu,stream,startImpact)
  let binding,abrasion
  function resize(image){
    solidFlakes.resize(image)
    binding=group('Airborne matter',resources,[stream,image.depth,...field,image.underwater,image.medium])
    // The cloud pass writes to flue, after the scene and spray end.
    // Read the illuminated face without an extra colour copy.
    abrasion=group('Material behind dust',resources,[stream,image.depth,...field,image.color,image.medium])
  }
  let offset=0,lastTime=0,sheetUntil=-1
  const stats={sources:city.smoke.length,stoves,drops:0,flakes:solidFlakes.stats}
  let history=null,lastID=0,fins=null,pulses=null
  const emerge=risingLip()
  function update(sources,time,dt,state,tips,palette){
    const start=offset
    let count=0
    const seek=abs(time-lastTime)>.167||time<lastTime
    if(seek){
      spray.reset()
      fins=null
      pulses=null
      sheetUntil=-1
      airborne.fill(0,smoke.length)
      gpu.write(stream,extended.subarray(smoke.length),smoke.length*4)
    }
    lastTime=time
    solidFlakes.advance(time,seek)
    spray.update(state,time,readHull)
    stats.fans=surge.update(state,time)
    stats.quay=quaySheet(state,time,shoreline)
    if(stats.quay)gpu.write(stream,shoreline.subarray(0,stats.quay*12),quayStart*48)
    stats.fines=deposits(pigment,state,city.flyThroughs)
    if(stats.fines)gpu.write(stream,pigment.subarray(0,24*stats.fines),startCloud*48)
    if(dt<=0&&!state.replay)return
    // A crown of ballistic spray followed by a lower, heavier sheet.
    // A single event fans out once, independently of the display rate.
    if(history!==state.moments||seek){history=state.moments;lastID=0}
    const loose=eddy(airborne,smoke.length,slots,offset,state,time,dt)
    offset=(offset+loose)%slots
    count+=loose
    let wrist=null
    for(const e of history||[]){
      const previous=wrist
      if(e.kind==='scuff')wrist=e
      else if(e.kind==='strike')wrist=null
      if(e.id<=lastID)continue
      lastID=e.id
      const age=state.elapsed-e.at
      if(age>1.93)continue
      if(e.kind==='wing'||e.kind==='strike'||e.kind==='scuff'){
        const n=e.kind==='scuff'&&e.wet&&e.y<.613?
          quayFan(airborne,smoke.length,slots,offset,e,time-age):
          chipLoad(e)?spall(airborne,smoke.length,slots,offset,e,time-age,previous):
          scuff(airborne,smoke.length,slots,offset,e,time-age)
        if(chipLoad(e)){
          retireFloorDust(airborne,smoke.length,slots,offset,n)
          solidFlakes.add(airborne,smoke.length,slots,offset,n,e,chipLoad(e))
        }
        offset=(offset+n)%slots
        count+=n
        continue
      }
      if(e.kind==='bowl'||e.kind==='plop'){
        const n=scatterDust(airborne,smoke.length,slots,offset,e,time-age)
        offset=(offset+n)%slots
        count+=n
        continue
      }
      if(e.kind==='plunge'||e.kind==='breach'){
        const n=burst(airborne,smoke.length,slots,offset,e,time-age)
        offset=(offset+n)%slots
        count+=n
        continue
      }
      if(e.kind==='branch'||e.kind==='leaves'||e.kind==='petals'){
        const shed=e.kind==='petals'?shedPetals:shedLeaves
        const n=shed(airborne,smoke.length,slots,offset,e,time-age)
        offset=(offset+n)%slots
        count+=n
        continue
      }
      if(e.kind==='shutter'){
        const n=screenDust(airborne,smoke.length,slots,offset,e,time-age,city.flyThroughs)
        const room=city.flyThroughs?.find(r=>r.id===e.room)
        const glazing=room?.screenStyle==='glazing'
        retireFloorDust(airborne,smoke.length,slots,offset,n,glazing)
        if(!glazing)solidFlakes.add(airborne,smoke.length,slots,offset,n,e,6,room)
        offset=(offset+n)%slots
        count+=n
        continue
      }
      if(e.kind==='wreck'){
        let n=partingSpray(airborne,smoke.length,slots,offset,e,time-age)
        n+=injectJet(airborne,smoke.length,slots,offset,n,e,time-age)
        offset=(offset+n)%slots
        count+=n
        continue
      }
      if(e.kind==='rock'||e.kind==='spill'||e.kind==='capsize'){
        const n=boatSpray(airborne,smoke.length,slots,offset,e,time-age,state)
        offset=(offset+n)%slots
        count+=n
        continue
      }
      const entry=e.kind==='splash'
      if(!entry&&e.kind!=='clamber')continue
      const r=random(43517+e.id*1283)
      const n=entry?826:105,scale=entry?1:.43
      const outX=e.side*Math.cos(e.heading),outZ=-e.side*Math.sin(e.heading)
      // An unbroken sheet leaves the surface before the tips break up
      // into spray. Its angular strips share one clock and common edges.
      if(entry){
        const seed=r()
        const strength=(.847+.153*e.force)*(e.size||1)
        for(let row=0;row<3;row++)for(let slice=0;slice<72;slice++){
          const k=smoke.length+offset*12
          airborne[k]=e.x;airborne[k+1]=.003;airborne[k+2]=e.z
          airborne[k+3]=time-age-.019
          airborne[k+4]=outX;airborne[k+5]=strength;airborne[k+6]=outZ;airborne[k+7]=.734
          airborne[k+8]=slice;airborne[k+9]=row;airborne[k+10]=seed;airborne[k+11]=-3
          offset=(offset+1)%slots;count++
        }
      }
      for(let j=0;j<n;j++){
        const theta=r()*6.2831853
        const u=Math.sin(theta),v=Math.cos(theta),fine=j%7===0
        const ring=.079+.327*r(),salt=r()
        const jet=.84+.26*Math.sin(6*theta+.3)+.18*Math.cos(11*theta)
        const power=scale*(.83+.17*e.force)
        const forward=power*(.53+1.94*r())
        const lift=power*(1.28+4.7*jet*salt)
        const k=smoke.length+offset*12
        airborne[k]=e.x+ring*u
        airborne[k+1]=e.y+.047*r()
        airborne[k+2]=e.z+ring*v
        airborne[k+3]=time-age-.012*r()+.127*r()**1.7
        airborne[k+4]=u*forward+outX*power*.96
        airborne[k+5]=lift
        airborne[k+6]=v*forward+outZ*power*.96
        airborne[k+7]=fine?.244:min(1.28,.209*lift+.16)
        airborne[k+8]=power*(fine?.033+.066*r():.0024+.0133*r()**2*(1-.78*salt))
        airborne[k+9]=fine?.251:.52+.423*r()
        airborne[k+10]=r()
        airborne[k+11]=fine?-2:0
        offset=(offset+1)%slots
        count++
      }
    }
    const rising=emerge(airborne,smoke.length,slots,offset,state,time,dt,palette)
    offset=(offset+rising)%slots
    count+=rising
    const trail=airTrail(airborne,smoke.length,slots,offset,state,time,dt,tips)
    offset=(offset+trail)%slots
    count+=trail
    if(fins!==state.leaps){
      for(const e of state.leaps||[]){
        const age=state.elapsed-e.at
        if(fins?.includes(e)||age>e.flight+.64)continue
        const n=finSpray(airborne,smoke.length,slots,offset,e,time-age)
        offset=(offset+n)%slots
        count+=n
      }
      fins=state.leaps
    }
    if(pulses!==state.downwash){
      for(const e of state.downwash||[]){
        const age=state.elapsed-e.at
        if(pulses?.includes(e)||age>.87)continue
        const n=liftGrains(airborne,smoke.length,slots,offset,e,time-age)
        offset=(offset+n)%slots
        count+=n
      }
      pulses=state.downwash
    }
    for(const src of sources){
      if(src.kind==='talon'||src.kind==='wing')sheetUntil=time+.31
      if(dt<=0||src.kind!=='canoe')continue
      const {x,z,fromX=x,fromZ=z}=src
      const dx=x-fromX,dz=z-fromZ,d=hypot(dx,dz)
      if(d<.001||d>3.96)continue
      const speed=min(55,d/dt)
      const num=Math.floor(r()+min(7,31*dt))
      for(let j=0;j<num;j++){
        const t=(j+r())/num
        const lateral=(r()<.5?-1:1)*(.51+r()*.74)
        const lead=speed*.714
        const vy=.82*r()
        const scatter=.226
        const radius=.0017+.0042*r()**2
        const k=smoke.length+offset*12
        airborne[k]=fromX+dx*t+(r()-.5)*scatter
        airborne[k+1]=.014
        airborne[k+2]=fromZ+dz*t+(r()-.5)*scatter
        airborne[k+3]=time-dt*(1-t)
        airborne[k+4]=(dx*lead-dz*lateral)/d
        airborne[k+5]=vy
        airborne[k+6]=(dz*lead+dx*lateral)/d
        airborne[k+7]=min(.49,vy*.194)
        airborne[k+8]=radius
        airborne[k+9]=.27+r()*.58
        airborne[k+10]=r()
        airborne[k+11]=0
        offset=(offset+1)%slots
        count++
      }
    }
    stats.drops=count
    if(!count)return
    function upload(i,j){
      if(i>=j)return
      const first=smoke.length+12*i
      gpu.write(stream,airborne.subarray(first,smoke.length+12*j),first*4)
    }
    if(count>=slots)upload(0,slots)
    else if(offset<start){upload(start,slots);upload(0,offset)}
    else upload(start,offset)
  }
  function render(cmd,image,header,sun,timers,thermals){
    solidFlakes.prepare(cmd,header)
    // This pass reads opaque and lake depth without a texture copy. Rays
    // terminate against a moving hand or the interior of a cooking pot.
    const pass=cmd.beginRenderPass({label:'Air, steam and spray',
      colorAttachments:[image.color,image.velocity].map(t=>({view:t.createView(),loadOp:'load',storeOp:'store'})),
      depthStencilAttachment:{view:image.depth.createView(),depthReadOnly:true},...timers.mark('Vapour')})
    pass.setPipeline(draw)
    pass.setBindGroup(0,header)
    pass.setBindGroup(2,sun)
    pass.setBindGroup(1,binding)
    if(stats.quay){
      pass.setPipeline(skin)
      pass.draw(36,stats.quay,0,quayStart)
      pass.setPipeline(draw)
    }
    if(lastTime<sheetUntil){
      pass.setPipeline(skin)
      pass.draw(36,sheetSlots,0,sheetStart)
      pass.setPipeline(streamers)
      pass.draw(84,runoffCount)
      pass.setPipeline(draw)
    }
    spray.render(pass,draw,sheer)
    surge.draw(pass,fan,beads)
    pass.setPipeline(draw)
    pass.draw(6,sheetStart-stoves,0,stoves)
    solidFlakes.draw(pass,header,sun)
    pass.end()
    // Store premultiplied radiance and coverage independently of all
    // opaque light, including area shadowing and foreground velocities.
    const ash=cmd.beginRenderPass({label:'Hearths and chimneys',
      colorAttachments:[{view:image.flue.createView(),loadOp:'clear',clearValue:[0,0,0,0],storeOp:'store'}],
      depthStencilAttachment:{view:image.depth.createView(),depthReadOnly:true},...timers.mark('Plumes')})
    ash.setBindGroup(0,header);ash.setBindGroup(1,binding);ash.setBindGroup(2,sun)
    if(stoves&&thermals){
      ash.setPipeline(rising)
      ash.draw(6,stoves*columns)
    }
    ash.setPipeline(stove)
    ash.draw(6,stoves)
    if(stats.fines){
      ash.setPipeline(brush)
      ash.setBindGroup(1,abrasion)
      ash.draw(6*stats.fines,1,0,startCloud)
    }
    ash.end()
  }
  // The result occupies a separate region of the shared lighting
  // texture so buildings, reflections, air and boats see the same loss.
  let empty=false
  function shadow(cmd,header,sky,timers,enabled){
    const cast=enabled&&stoves>0
    if(empty&&!cast)return
    const pass=cmd.beginRenderPass({label:'Chimney shadows',...timers.mark('Chimneys'),
      colorAttachments:[{view:shade.createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}]})
    if(cast){
      pass.setPipeline(solar)
      pass.setBindGroup(0,header)
      pass.setBindGroup(1,binding)
      pass.draw(6,stoves*columns)
    }
    pass.end()
    cmd.copyTextureToTexture({texture:shade},{texture:sky,origin:[1632,3008]},[896,896])
    empty=!cast
  }
  return {update,resize,render,stats,shadow,stream,bladeSlots,sheetSlots,bladeStart,dustStart,dustSlots,runoff:runoffRecords}
}
