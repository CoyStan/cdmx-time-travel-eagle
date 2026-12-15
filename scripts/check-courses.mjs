// Command probes use only the movement controls of the pilot. The
// longer loop uses sight lines at the crossings and the compass. It
// never corrects the bird, edits traffic, or seeds a move or score.
import {strict as assert} from 'node:assert'
import {fileURLToPath} from 'node:url'
import {courses,attempt,advance} from '../src/native/courses.js'
import {field} from './flight-lines.mjs'
import {breachCue,levelStroke} from '../src/native/plunge.js'
import {bankCall} from '../src/native/route-guide.js'
import {trial} from './check-skills.mjs'
const {abs,cos,sin,atan2,hypot,PI}=Math
const wrap=a=>atan2(sin(a),cos(a))
const dive={stoop:true}

export function practice(p,route,offset=0){
  let bank=0,pressed=false
  let action={}
  let kick
  let steer=route.slalom,request,refreshed=-1,index=-1
  const markers=[s=>202-s.p.z,s=>s.p.x-164,s=>s.p.z-311,s=>19-s.p.x]
  return (t,s)=>{
    switch(route.key){
      case 'rapids':{
        const r=p()
        if(!r.behind&&(r.index!==index||t-refreshed>=.024)){
          index=r.index;refreshed=t
          const side=bankCall(r,s)
          if(side!==steer&&!request)request={side,time:t+.155+offset}
        }
        if(request&&t>=request.time-1e-8){steer=request.side;request=null}
        return {stoop:true,steer}
      }
      case 'under':{
        if(!kick&&breachCue(s)&&levelStroke(s))kick=t+.155+offset
        return {plunge:!kick||t<kick,soar:!!kick&&t>=kick&&t<kick+.107}
      }
      case 'baskets':case 'loom':{
        const passed=i=>t>=((p()?.passes[i]?.time??Infinity)+.155+offset)
        return {vertical:passed(0)?0:-1,stoop:true,tuck:route.key==='loom'&&!passed(0),
          plunge:route.key==='baskets'&&passed(1)&&!passed(2)}
      }
      case 'bows':return {stoop:true,soar:s.boatLine&&s.boatETA<.46&&s.boatETA>.34&&t<2}
      case 'quay':return {stoop:true,tuck:true}
      case 'corner':case 'loop':{
        const limit=route.turns.length
        if(bank<limit){
          if(!pressed&&markers[bank](s)>=offset)pressed=true
          if(pressed&&s.heading>=(bank+1)*PI/2-.132){pressed=false;bank++}
        }
        return {stoop:true,steer:pressed?1:0}
      }
      case 'twin':return s.p.z<40&&s.p.z>-48?{soar:true,vertical:1}:dive
      case 'sky':{
        // Read the next hoop every sixth of a second, then tap or let
        // go. Includes climb / dive and enough flapping to keep pace.
        if(!action.until||t>=action.until){
          const q=route.gates[p()?.index||0]
          if(!q)return {}
          const x=q.x-s.p.x,z=q.z-s.p.z,dist=hypot(x,z)
          const bearing=atan2(x,-z)
          const target=wrap(bearing-s.heading+.08*s.yawRate)
          const lead=.299
          const above=q.y-s.p.y-s.vy*lead
          const edge=Math.max(.92,dist*.041)
          action={until:t+.108,steer:Math.abs(target)>.094?Math.sign(target):0,
            vertical:abs(above)>edge?Math.sign(above):0,soar:above>-.8||s.speed<18.2}
        }
        return action
      }
      default:return dive
    }
  }
}

export function testFlight(run,c,fps,offset=0){
  let r=null,misses=0,blind=0,was=false
  // The last five skills require the visible arrows, bank reversals,
  // plunge or repeated flap presses. Exercise their actual input sequence
  // instead of using the straight flight fallback for the whole course.
  if(['lane','wakes','return','sprint','curl'].includes(c.key)){
    let frame
    trial(run,c,fps,[155+1000*offset],{},(runState,f)=>{r=runState;frame=f})
    return {key:c.key,fps,finish:r.finish,passes:r.passes,centres:r.centres,
      misses:Number(!!r.behind),blind:Math.round(frame.blocked*fps),frame}
  }
  const start=c.start,input=practice(()=>r,c,offset)
  const frame=run({start,plunge:c.plunge,duration:c.par+5,fps,input:(t,s)=>{
    r??=attempt(c,s)
    return input(t,s)
  },after(s){
    advance(r,s)
    if(r.behind&&!was)misses++
    was=r.behind
    if(s.arm<.5)blind++
    if(r.finish)return false
  }})
  return {key:c.key,fps,finish:r.finish,passes:r.passes,centres:r.centres,misses,blind,frame}
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {run}=field()
  const list=process.argv.slice(2)
  const n=x=>x.toFixed(2)
  for(const fps of (process.env.RATES||'60').split(',').map(Number)){
    for(const c of courses){
      if(list.length&&!list.includes(c.key))continue
      const {finish:f,passes,centres,blind,misses,frame:a}=testFlight(run,c,fps,Number(process.env.OFFSET||0))
      const clean=[a.hits,a.wing,a.contacts].join('/')
      console.log(c.key,fps,f&&n(f.time),f?.medals,clean,centres,blind,misses,passes.map(p=>n(p.radius)).join(','))
      if(!f||f.medals!==7||misses||blind)console.log('   ',a.position.map(n),a.best,n(a.skim),a.events.map(e=>e.kind).slice(0,20).join(' '))
      if(!process.env.MEASURE){
        assert.ok(f&&f.medals===7,'all three awards on '+c.key+' at '+fps+'Hz')
        assert.equal(misses+blind,0,'cross all gates with room for the camera')
      }
    }
  }
}
