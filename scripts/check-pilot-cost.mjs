// Per-display CPU cost of flight only. No renderer and no population
// update in the timed region. Warm once. Process scheduling, frequency,
// collection, driver and browser behaviour limit comparisons.
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const {field,flights}=await import(pathToFileURL(resolve(process.env.BASE||'.','scripts/flight-lines.mjs')))
const {pilot,run}=field()
const w=pilot.world,labels={},data={}
const cost=()=>{const q=process.threadCpuUsage();return q.user+q.system}
for(const [key,obj,fn] of [['gather',w,'gather'],['flex',w,'flex'],['forces',w,'fly'],['pilot',pilot,'update']]){
  const f=obj[fn]
  obj[fn]=(...args)=>{
    const t=cost(),result=f(...args)
    labels[key]=(labels[key]||0)+cost()-t
    return result
  }
}
const [out,...cases]=process.argv.slice(2)
const tests=cases.length?cases:['tree','quay','street','canal']
const rate=+(process.env.RATE||60),runs=+(process.env.REPEAT||2)
for(const name of tests){
  const key={...flights[name],fps:rate,plunge:true}
  const rows=[]
  for(let pass=0;pass<=runs;pass++){
    run({...key,after(s){
      if(pass)rows.push({at:s.elapsed,...labels})
      for(const q in labels)labels[q]=0
    }})
  }
  const summary={}
  for(const k in labels){
    rows.sort((a,b)=>a[k]-b[k])
    const at=p=>rows[Math.floor(rows.length*p)][k]/1000
    summary[k]={mean:+(rows.reduce((n,q)=>n+q[k],0)/rows.length*.001).toFixed(4),
      p50:at(.5),p95:at(.95),p99:at(.99),worst:rows.at(-1)[k]/1000,when:+rows.at(-1).at.toFixed(4)}
  }
  data[name]={summary,rows}
  console.log(name,JSON.stringify(summary.pilot),'flex',summary.flex.p95,summary.flex.worst)
}
writeFileSync(out,JSON.stringify({runs,rate,version:process.version,data}))
