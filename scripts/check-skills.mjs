// Challenge feasibility against actual gate geometry and untweaked
// traffic. Respond only to the cue that a pilot can see, with delays
// applied independently to consecutive presses and releases.
import {fileURLToPath} from 'node:url'
import {strict as assert} from 'node:assert'
import {field} from './flight-lines.mjs'
import {attempt,advance,courses} from '../src/native/courses.js'
import {guide} from '../src/native/route-guide.js'
import {stickAxis} from '../src/native/thumb.js'

const fix=x=>+x.toFixed(4)
export function trial(run,c,fps,delays,motion={},report){
  const under=c.key==='under',loom=c.key==='loom',smash=c.key==='baskets',curl=c.key==='curl'
  const shift={stoop:!under,plunge:under,vertical:loom||smash?-1:0,tuck:loom||!!c.fold,steer:c.slalom||0}
  if(curl){shift.stoop=false;shift.plunge=true}
  const actions=[],queue=[],passes=[]
  // Model the travel of a finger across the centre of the stick,
  // or a brief neutral interval between two key presses. Delays here
  // run from the visible arrow to the start of the hand movement.
  const {sweep=0,gap=0,drift=0,reach=1}=motion
  let target=shift.steer,change=0,turn=false
  let r,refreshed=-1,shown=c.slalom?(c.slalom>0?'right':'left'):'start',go=0,wing,roll=0
  const f=run({start:c.start,fps,duration:c.par+3,plunge:c.plunge,
    input(t,s){
      r??=attempt(c,s)
      while(queue.length&&queue[0].at<=t+1e-8){
        const {mode,value,at}=queue.shift()
        if(under&&mode==='go'){shift.plunge=false;go=t+.11}
        if(curl){
          if(mode==='level'){
            turn=false;shift.plunge=false;go=t+.093;change=t
          }else if(s.lastBreach)shift.stoop=true
          else{turn=true;change=t}
        }
        if(c.key==='sprint'){
          if(mode==='level'){shift.stoop=false;shift.plunge=true}
          else {shift.plunge=false;go=t+.093}
        }
        if(c.key==='return'){
          turn=mode==='go'
          shift.brake=turn;shift.stoop=!turn;change=t
        }
        if(c.slalom){target=mode==='right'?1:mode==='left'?-1:0;change=t}
        if(c.crossing&&mode==='go'){
          shift.plunge=!s.lastBreach
          shift.stoop=false
          shift.tuck=!!s.lastBreach
        }
        if(c.crossing&&mode==='level'&&shift.plunge){shift.plunge=false;go=t+.112}
        if(loom||smash){
          shift.vertical=0;shift.tuck=false
          shift.plunge=smash&&mode==='go'
        }
        actions.push([value,fix(at),fix(t),...s.p.array().map(fix)])
      }
      if(c.slalom){
        const seconds=t-change
        if(sweep){
          const progress=Math.min(1,(seconds+1/fps)*1000/sweep)
          const offset=actions.length?2*progress-1:Math.min(1,2*progress)
          const x=reach*target*offset,y=drift*Math.sin(7.7*t+.2)
          shift.steer=stickAxis(x,y);shift.vertical=stickAxis(y,x)
        }else shift.steer=actions.length&&seconds+1e-7<gap/1000?0:target
      }
      if(c.key==='return'||curl){
        const age=1000*(t-change+1/fps)
        const amount=sweep?Math.min(1,age/sweep):1
        const x=-reach*(turn?amount:!curl&&actions.length?1-amount:0)
        const y=x?drift*Math.sin(7.7*t+.2):0
        shift.steer=stickAxis(x,y);shift.vertical=stickAxis(y,x)
        shift.soar=curl?t<go&&age>=gap:turn&&age>=gap
      }else shift.soar=t<go
      return shift
    },
    after(s){
      roll=Math.max(roll,Math.abs(s.bank))
      if(s.wingHits&&!wing)wing=[s.lastWing?.kind,fix(s.elapsed)]
      const pass=advance(r,s)
      if(pass)passes.push([pass.index,fix(pass.time),fix(pass.radius),...s.p.array().map(fix)])
      if(r.finish||r.behind)return false
      if(!pass&&s.elapsed-refreshed<.024)return
      refreshed=s.elapsed
      const command=guide(r,s,false)
      if(command.mode===shown)return
      shown=command.mode
      if(!['level','go','left','right'].includes(shown))return
      const delay=delays[(actions.length+queue.length)%delays.length]/1000
      queue.push({...command,at:s.elapsed+delay})
    }
  })
  report?.(r,f)
  const result={key:c.key,fps,delays,motion,actions,passes,miss:r.behind?{gate:r.index,xyz:f.position.map(fix)}:null,
    time:fix(f.elapsed),speed:fix(f.end),low:fix(f.low),high:fix(f.high),bank:fix(roll),medals:r.finish?.medals||0,
    hits:f.hits,wing,contacts:f.contacts,blocked:fix(f.blocked),events:f.events.map(e=>[e.kind,fix(e.at),e.precise,e.shards||e.count])}
  return result
}
if(fileURLToPath(import.meta.url)===process.argv[1]){
  const {run}=field()
  const names=process.argv.slice(2)
  const full=process.env.FULL==='1'
  const rates=(process.env.RATES||'24,30,60,120,165').split(',').map(Number)
  const varied=['110','135','155','180','205','235','265','310','146,210,240','304,157,230','125,239,150']
  const tests=process.env.TIMING?.split(' ')||(full?varied:['155'])
  const strokes=process.env.MOTION?JSON.parse(process.env.MOTION):[{}]
  for(const c of courses.filter(c=>c.opening&&(!names.length||names.includes(c.key)))){
    let n=0,clear=0,three=0
    for(const motion of strokes)for(const fps of rates)for(const spec of tests){
      const delays=spec.split(',').map(Number)
      const r=trial(run,c,fps,delays,motion)
      console.log(JSON.stringify(r))
      n++;clear+=Number(!r.hits&&!r.contacts&&!r.blocked&&!r.wing);three+=Number(r.medals===7)
    }
    console.error(c.key,n,clear,three)
    if(!full&&!process.env.MEASURE)assert.equal(three,n,c.key)
  }
}
