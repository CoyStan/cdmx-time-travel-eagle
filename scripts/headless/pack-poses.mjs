// Probe the shipping vertex program on a carried bundle, a sliding
// delivery and every corner of a shattering bowl, including the seams.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {field} from '../flight-lines.mjs'
import {launches} from '../../src/native/courses.js'
import {sampleParcel} from '../../src/native/parcels.js'
import {packs} from '../../src/native/pack-parts.js'
import {STRIDE} from '../../src/native/materials.js'
import {localDevice,sculpt,actorStage} from './actor-stage.mjs'
import {walkers} from './walkers.mjs'
const {min,max,hypot,abs}=Math
const fixed=x=>+x.toFixed(6)
const output=process.argv[2]
const cases={bowls:[958,.658,6,3],rolls:[500,.675,7,2],market:[391,.342,0,-1]}

function corners(kind,group,mesh){
  const vertices=mesh.vertices('actor'+kind+'0')
  const result=[]
  for(let i=0;i<vertices.length;i+=STRIDE){
    const index=vertices.readUInt16LE(i+32)
    if(index<1024||index%1024||vertices.readUInt16LE(i+28)!==3071||
      vertices.readUInt16LE(i+30)||vertices.readUInt16LE(i+34))continue
    const part=index/1024-1
    if(group>=0&&packs[kind].parts[part][0]!==group)continue
    result.push({id:i/STRIDE*4,part,x:vertices.readFloatLE(i),y:vertices.readFloatLE(i+4),z:vertices.readFloatLE(i+8)})
  }
  assert.ok(result.length>48)
  return result
}

function measure(data,previous,vertices,t,loss){
  const predicted=Array.from({length:loss.items.length},(_,i)=>{
    const m=new Float64Array(20)
    sampleParcel(m,0,loss,i,t)
    return m
  })
  let error=0,delta=0,n=0,lo=Infinity,hi=-Infinity,cx=0,cy=0,cz=0
  const floor=new Map()
  for(const {id,part,x,y,z} of vertices){
    const m=predicted[part],X=data[id],Y=data[id+1],Z=data[id+2]
    assert.ok(Number.isFinite(X+Y+Z))
    if(previous)delta=max(delta,hypot(X-previous[id],Y-previous[id+1],Z-previous[id+2]))
    cx+=X;cy+=Y;cz+=Z
    lo=min(lo,Y);hi=max(hi,Y)
    if(m[12]===1&&m[13]>=1){
      const dx=m[0]*x+m[1]*y+m[2]*z+m[3]-X
      const dy=m[4]*x+m[5]*y+m[6]*z+m[7]-Y
      const dz=m[8]*x+m[9]*y+m[10]*z+m[11]-Z
      error=max(error,hypot(dx,dy,dz))
      floor.set(part,min(floor.get(part)??Infinity,Y))
      n++
    }
  }
  const k=1/vertices.length
  return {t:fixed(t),age:fixed(t-loss.at),lo:fixed(lo),hi:fixed(hi),centre:[k*cx,k*cy,k*cz].map(fixed),
    compared:n,error:fixed(error),delta:fixed(delta),floor:[...floor.values()].map(fixed)}
}

async function main(){
  const gpu=await localDevice(),mesh=sculpt({carried:true}),world=field({cast:true})
  const stage=await actorStage(gpu,world),sample=await walkers(gpu,stage,mesh)
  const fps=Number(process.env.RATE||60)
  const log={fps,adapter:gpu.info,runs:[]}
  for(const [key,[id,t,kind,group]] of Object.entries(cases)){
    const vertices=corners(kind,group,mesh),reads=[]
    let dispatch=0
    const tr=world.run({start:launches[key],fps,plunge:true,duration:t+1.62,
      input:x=>({stoop:true,vertical:key==='market'||x<.82?-1:0}),after(s,scene,now){
        const age=s.elapsed-t
        if(age<-.191)return
        const cmd=gpu.device.createCommandEncoder()
        stage.draw(cmd,s,!dispatch++)
        if(age>=-.044&&(age<.157||abs(age-.55)<.083||abs(age-.316)<.5/fps||
          abs(age-.916)<.5/fps||age>1.62-1.2/fps)){
          const time=s.elapsed,get=sample(cmd,id,kind,s,now)
          reads.push(async()=>({time,data:await get()}))
        }
        gpu.device.queue.submit([cmd.finish()])
      }})
    await gpu.device.queue.onSubmittedWorkDone()
    const event=tr.events.find(e=>e.actor===id&&e.carry)
    assert.ok(event)
    const loss=world.s.parcels.get(id)
    let previous,last=-1
    const frames=[]
    for(const pull of reads){
      const {time,data}=await pull()
      const row=measure(data,time-last<1.01/fps?previous:null,vertices,time,loss)
      previous=data;last=time
      frames.push(row)
    }
    const jump=max(...frames.map(q=>q.delta))
    const error=max(...frames.map(q=>q.error))
    const n=frames.reduce((k,r)=>k+r.compared,0)
    log.runs.push({key,id,event,dispatch,vertices:vertices.length,frames,jump,error,n})
    console.log(key,id,frames.length,'poses',n,'checked corners, peak error',error,'step',jump,'rest',frames.at(-1).floor)
    writeFileSync(output,JSON.stringify(log,null,2))
    assert.ok(error<.00019)
    assert.ok(n>vertices.length*4)
    assert.ok(jump<12/fps)
    assert.equal(gpu.info.errors.length,0)
  }
  gpu.device.destroy()
}
main().then(()=>process.exit(0),e=>{console.error(e.stack);process.exit(1)})
