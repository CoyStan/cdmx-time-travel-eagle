// Simulate the delay from a cue as displayed to a key event. The game
// still owns every flight step. Run separately from live input capture.
import {strict as assert} from 'node:assert'
import {field} from './flight-lines.mjs'
import {guide} from '../src/native/route-guide.js'
import {courses,attempt,advance} from '../src/native/courses.js'
const list=process.argv.slice(2)
const {run}=field()
const set=(name,normal)=>(process.env[name]||normal).split(',').map(Number)
let missed=0
for(const name of list.length?list:['corner','twin','loop']){
  const c=courses.find(o=>o.key===name)
  assert.ok(c.turns||c.climb)
  for(const fps of set('RATES','30,60,120'))for(const ms of set('LATENCY','155')){
    let r,prompt,active='',at=-1
    const presses=[]
    const control={stoop:true}
    const result=run({start:c.start,plunge:c.plunge,duration:c.par+5,fps,
      input:(t,s)=>{
        r??=attempt(c,s)
        if(prompt&&t>=prompt.at-1e-6){
          presses.push([prompt.key,+s.elapsed.toFixed(2),+s.p.x.toFixed(1),+s.p.z.toFixed(1),+s.heading.toFixed(3)])
          control.steer=prompt.key==='right'?1:0
          control.vertical=prompt.key==='climb'?1:0
          control.soar=prompt.key==='climb'
          prompt=null
        }
        return control
      },
      after(s){
        const pass=advance(r,s)
        if(r.behind||r.finish)return false
        if(!pass&&s.elapsed-at<.024)return
        at=s.elapsed
        const {mode,value}=guide(r,s,false)
        const key=mode==='level'?'release':mode!=='go'?'':value.includes('Climb')?'climb':value.includes('Shift')?'dive':value.includes('Bank')?'right':''
        if(active!==key&&key){
          prompt={key,at:s.elapsed+ms/1000}
        }
        active=key
      }
    })
    const {hits,wing,contacts,best,elapsed,skim}=result
    const f=r.finish
    console.log(name,fps,ms,f?.medals||0,r.index,+(f?.time??elapsed).toFixed(3),hits,wing,contacts,Math.round(skim),best,JSON.stringify(presses))
    if(!f?.clean||f.medals!==7)missed++
  }
}
if(!process.env.MEASURE)assert.equal(missed,0)
