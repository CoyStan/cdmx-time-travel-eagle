// Offline review of complete paired traces. This script does not launch a player.
import {readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {numbers} from './paired-flight.mjs'
const [base='output/before',...rest]=process.argv.slice(2)
const load=(root,kind,id)=>JSON.parse(readFileSync(join(root,kind,id+'.json')))
const brief=q=>[q.n,q.median,q.p95,q.max].join(' / ')
const cases=['canal','vault','crew','turn','market','street','tree','quay']
for(const root of [base,...rest]){
  const label=root.split('/').at(-1)
  const gpu=[],cpu=[],intervals=[]
  let frames=0,live=0,hard=0,crop=0,cut=0,blocked=0,late=0
  const row=(r,q,at)=>Math.hypot(r[at]-q[at],r[at+1]-q[at+1],r[at+2]-q[at+2])
  const seen=[]
  for(const id of cases){
    const now=load(root,'paired',id),was=load(base,'paired',id)
    assert.equal(now.metrics.length,was.metrics.length)
    assert.equal(now.errors.length,0)
    let dist=0,eye=0,rate=0,yaw=0,pitch=0,missing=0
    for(const [i,a] of now.metrics.entries()){
      const b=was.metrics[i]
      assert.equal(a[0],b[0])
      dist=Math.max(dist,row(a,b,8))
      eye=Math.max(eye,row(a,b,24))
      rate=Math.max(rate,a[2]*60)
      yaw=Math.max(yaw,a[3])
      pitch=Math.max(pitch,a[4])
      cpu.push(a[1])
      if(a[5]>0)missing++
      if(a[17]<.5)blocked++
    }
    frames+=now.metrics.length
    gpu.push(...now.times.map(m=>m.total))
    hard+=now.hard;crop+=missing
    let perf=null
    if(existsSync(join(root,'live',id+'.json'))){
      const raw=load(root,'live',id)
      assert.equal(raw.errors.length,0)
      live+=raw.samples.length
      const ms=raw.samples.slice(1).map(a=>a[1])
      intervals.push(...ms)
      late+=ms.filter(t=>t>25).length
      cut+=raw.samples.filter(a=>a[16]>1).length
      perf={hard:raw.hard,wing:raw.wing,contact:raw.contacts,brush:raw.brush,score:raw.score,max:numbers(ms).max}
    }
    const {score,hard:hit,wing,contact,brush,skim,speed}=now
    const q={id,score,hit,wing,contact,brush,missing,dist,eye,rate,yaw,pitch,speed,skim,perf}
    if(!process.env.BRIEF)console.log(label,...Object.values(q).slice(0,-1).map(v=>typeof v==='number'?+v.toFixed(3):v))
    seen.push(q)
  }
  const info={frames,hard,crop,blocked,live,cut,late}
  console.log(label,info,'GPU',brief(numbers(gpu)),'submit',brief(numbers(cpu)),intervals.length?'rAF '+brief(numbers(intervals)):'')
  if(process.env.JSON)console.log(JSON.stringify({label,...info,flights:seen}))
}
