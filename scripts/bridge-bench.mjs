// Standalone playback of the real pilot/rig/traffic. Test phases instead
// of changing the city seed until the principal dive happens to be clear.
import {course,maneuvers,simulation} from './flight-bench.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
import {random} from '../src/native/math.js'
const root='output/playwright/v4/bench/'
mkdirSync(root,{recursive:true})
const name=process.argv[2]||'span'
const count=Number(process.argv[3])||96
const world=course(),rnd=random(19)
const log=[]
const trapped=['hard','deck','lens','wing','low','piling','deckEye','deckWing','occlude','trunk']
function check(type,attempt,scenario,config){
  const {result:r,trace,events}=simulation(world,scenario,config)
  const faults=trapped.filter(key=>r[key]>0)
  log.push({type,attempt,config,start:scenario.start,faults,result:r,events})
  if(faults.length&&log.filter(q=>q.faults.length).length<=4){
    const file=root+name+'-'+type+attempt+'.json'
    writeFileSync(file,JSON.stringify({result:r,trace,events}))
  }
}
for(let i=0;i<count;i++){
  const mode=i%3
  const offset=[7.1,0,4.29,8.3,14.61,25.3,56.74,102][i]??rnd()*480
  const fps=[60,90,60,30,120,60,60][i%7]
  check('launch',i,{...maneuvers.guided,duration:6.2},{fps,mode,offset})
  const x=rnd()*13-6.5
  const speed=20+rnd()*31,yaw=(rnd()-.5)*.146
  const height=rnd()**2*4.11+.236
  const power=i%3===0,at=(30+rnd()*14)/speed
  const s={start:[x,height,184.125,yaw,speed],duration:3.1,control:(t,k)=>{
    k.stoop=t<at||!power
    k.soar=power&&t>at
  }}
  check('canal',i,s,{fps,mode,offset})
  const direction=i%2?1:-1
  const steer=(rnd()-.5)*.09
  const r={start:[direction*34,height,600.13+rnd()*8.8-4.4,direction*Math.PI/2+steer,speed],duration:3.28,control:s.control}
  check('flume',i,r,{fps,mode,offset})
}
writeFileSync(root+name+'.json',JSON.stringify(log))
for(const key of ['launch','canal','flume']){
  const list=log.filter(r=>r.type===key)
  const bad=list.filter(f=>f.faults.length)
  const count=key=>list.filter(f=>f.result[key]>0).length
  const spin=list.map(f=>f.result.maxSpin).sort((a,b)=>a-b)
  console.log(key,list.length,'tunnels',count('under'),'wet',count('wet'),'collision runs',bad.length,
    'spin99',spin[Math.floor(.99*spin.length)],Object.fromEntries(trapped.filter(count).map(k=>[k,count(k)])))
  for(const o of bad.slice(0,3))console.log(o.attempt,o.faults,'at',o.events.slice(0,3).map(e=>[e.problem,e.t.toFixed(3),e.place.map(a=>a.toFixed(2))]))
}
