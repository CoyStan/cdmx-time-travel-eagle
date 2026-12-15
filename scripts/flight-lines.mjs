// Run the real island, population, wing rig and manual pilot at an explicit
// display rate. This does not drive the live game or depend on WebGPU.
import {fileURLToPath} from 'node:url'
import {course} from './flight-bench.mjs'
import {flight} from '../src/flight.js'
import {Camera} from '../src/native/math.js'
import {raptor} from '../src/native/raptor.js'

export function field(options){
  const {pack,life,ground,city,scene,stage}=course(options)
  const camera=new Camera(),eagle=raptor(pack.models.wings)
  const pilot=flight(city,ground,camera,eagle,{instinct:true}),s=pilot.state
  const world={city,ground,life,eagle,camera,pilot,s,...(stage?{scene,stage}:{})}
  function run({start,duration,input,at=3,fps=60,plunge=false,after,mode=0,people=true}){
    const step=1/fps
    life.restart()
    life.update(at,0,camera,s,true)
    pilot.reset(...start)
    s.firstDive=plunge
    pilot.update(.016,at,{},false,mode)
    life.update(at,0,camera,s,!people)
    let prior=false,low=Infinity,high=0,blocked=0,hits=0
    const bumps=[]
    for(let i=0;i<Math.round(duration*fps);i++){
      const t=i/fps
      const controls=typeof input==='function'?input(t,s,world):input
      if(controls.soar&&!prior)pilot.beat()
      prior=!!controls.soar
      const now=at+(i+1)*step
      pilot.update(step,now,controls,true,mode)
      life.update(now,step,camera,s,!people)
      if(s.arm<.5)blocked+=step
      if(hits!==s.hitCount){hits=s.hitCount;bumps.push(s.lastHit)}
      low=Math.min(low,s.speed)
      high=Math.max(high,s.speed)
      if(after?.(s,world,now)===false)break
    }
    return {fps,elapsed:s.elapsed,end:s.speed,low,high,blocked,skim:s.bestSkim,heading:s.heading,
      hits:s.hitCount,wing:s.wingHits,contacts:s.touches,spills:s.spills,brush:s.brushCount,
      position:s.p.array(),best:s.line.best,score:s.line.total,beats:s.beats,bumps,
      events:s.moments.map(e=>({...e}))}
  }
  return {...world,run}
}

const skim={stoop:true},low={stoop:true,vertical:-1}
const canal=[5.03,8.8,271,.019,24]
export const flights={
  canal:{start:canal,input:skim,duration:12},
  vault:{start:canal,duration:5,input:(t,s)=>({...skim,soar:t<2&&s.boatLine&&s.boatETA<.425&&s.boatETA>.334})},
  crew:{start:canal,input:low,duration:7},
  turn:{start:canal,input:(t,s)=>({...skim,steer:s.p.z<202&&s.yaw> -1.437?1:0}),duration:7.5},
  street:{start:[-35.65,3.85,234,0,21],input:skim,duration:5},
  market:{start:[-35.65,3.85,234,0,21],input:low,duration:4},
  tree:{start:[10.84,7.4,255,-.009,22],input:skim,duration:4},
  quay:{start:[13.3,3.66,252,0,22],input:{...skim,tuck:true},duration:7}
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {run}=field()
  const chosen=process.argv.slice(2)
  const round=x=>Number(x.toFixed(2))
  for(const label of chosen.length?chosen:Object.keys(flights)){
    for(const fps of [30,60,120]){
      const f=run({...flights[label],plunge:true,fps})
      console.log([label,fps+'Hz',round(f.end)+'m/s',round(f.skim)+'m',f.score+'pt',f.hits+' hard',f.contacts+' people',
        f.events.map(e=>e.kind+(e.precise?'*':'')+'@'+round(e.at)).join(' ')].join('  '))
    }
  }
}
