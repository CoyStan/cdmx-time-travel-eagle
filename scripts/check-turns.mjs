// Advance the real city while responding to the visible prompts on a
// human scale. Values are synthetic response times, in milliseconds.
// A press and release need not take equally long. No gate-based steering.
import {strict as assert} from 'node:assert'
import {field} from './flight-lines.mjs'
import {guide} from '../src/native/route-guide.js'
import {attempt,courses,advance} from '../src/native/courses.js'

const rate=Number(process.env.FPS||60)
const loop=courses.find(c=>c.key==='loop')
const args=process.argv.slice(2)
const mixed=['121,231,183,260,164,123,140,273','251,143,173,131,267,241,169,180',
  '196,261,283,234,161,222,123,144','207,159,234,171,112,190,221,286']
// Use --sample with FPS=30 and FPS=120 for the independent timing set.
const small=['142','199','261','301','129,278,243,123,161,257,133,185',
  '285,222,139,222,275,163,171,248','184,197,222,161,223,136,273,136']
const timers=args[0]==='--sample'?small:args.length?args:
  ['100','130','155','180','205','240','265','290','335','163,267','267,163',...mixed]
const {run}=field()
const fix=x=>+x.toFixed(3)
const report=[]
const sum=f=>report.reduce((a,b)=>a+Number(f(b)),0)
for(const delays of timers){
  const steps=delays.split(',').map(Number)
  assert.ok(steps.every(x=>Number.isFinite(x)&&x>=0))
  let r,act,idx=0,last='',refreshed=-1,settledAt=0,contactCount=0,peak=0
  const controls={stoop:true},turns=[],exits=[],clips=[]
  const f=run({start:loop.start,plunge:true,duration:44,fps:rate,
    input(t,s){
      r??=attempt(loop,s)
      if(act&&t+1e-6>=act.at){
        controls.steer=act.key==='right'?1:0
        if(!controls.steer)settledAt=t+1.6
        turns.push([act.key,fix(t),fix(s.p.x),fix(s.p.z),fix(s.heading)])
        act=null
      }
      return controls
    },
    after(s){
      if(controls.steer)assert.equal(s.settleTurn,0)
      if(s.wingHits!==contactCount){
        contactCount=s.wingHits
        clips.push([s.lastWing?.kind,fix(s.elapsed),fix(s.p.x),fix(s.p.z)])
      }
      if(settledAt){
        peak=Math.max(peak,Math.abs(s.settleTurn))
        if(s.elapsed>=settledAt){
          exits.push([fix(s.p.x),fix(s.p.z),fix(s.heading),fix(s.bank)])
          settledAt=0
        }
      }
      const passed=advance(r,s)
      if(r.finish||r.behind)return false
      if(!passed&&s.elapsed-refreshed<.024)return
      refreshed=s.elapsed
      const {mode}=guide(r,s,false)
      const key=mode==='go'?'right':mode==='level'?'release':''
      if(key&&last!==key){
        const delay=steps[idx++%steps.length]/1e3
        act={key,at:s.elapsed+delay}
      }
      last=key
    }
  })
  const done=r.finish
  assert.ok(peak<=.32)
  const data={delays,rate,gates:r.index,finish:!!done,time:fix(done?.time??f.elapsed),clean:!!done?.clean,
    medals:done?.medals||0,hits:f.hits,wing:f.wing,contacts:f.contacts,peak:fix(peak),turns,exits,clips}
  console.log(JSON.stringify(data))
  report.push(data)
}
console.log(JSON.stringify({runs:report.length,finished:sum(q=>q.finish),clean:sum(q=>q.clean),three:sum(q=>q.medals===7),
  hits:sum(q=>q.hits),wing:sum(q=>q.wing),contacts:sum(q=>q.contacts)}))
