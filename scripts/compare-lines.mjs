// Compare only approaches with the same specification, display rate,
// start and duration. Report both improvements and new failures.
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const key=o=>JSON.stringify([o.name,o.start,o.at,o.mode,o.fps,o.n])
export const family=({spec:q})=>q.offset!=null?'lane':q.extra!=null?'speed':q.at!=null?'clock':'default'
export const clean=q=>!q.hard&&!q.wing&&!q.contacts
const tally=(a,f)=>a.reduce((v,q)=>v+Number(f(q)),0)
const r=x=>+x.toFixed(3)
export function lines(path){
  return readFileSync(path,'utf8').trim().split('\n').filter(Boolean).map(v=>JSON.parse(v))
}
export function stats(a){
  const count=f=>tally(a,f),mean=f=>r(count(f)/a.length)
  const hit=k=>count(q=>q[k]>0)
  const pct=(k,p)=>a.map(q=>q[k]).sort((a,b)=>a-b)[Math.ceil(a.length*p)-1]
  return {n:a.length,clean:count(clean),hard:hit('hard'),wing:hit('wing'),people:hit('contacts'),
    impacts:count(q=>q.hard),strikes:count(q=>q.wing),touches:count(q=>q.contacts),
    brushes:count(q=>q.brush),clipped:hit('cropped'),framesClipped:count(q=>q.cropped),
    danger:hit('danger'),maxHand:pct('tip',1),p95Hand:pct('tip',.95),
    fastLowPct:r(100*count(q=>q.low)/count(q=>q.n)),fastDeepPct:r(100*count(q=>q.deep)/count(q=>q.n)),
    avgSpeed:mean(q=>q.speed),minSpeed:pct('min',.01),slow:hit('slow'),skim:mean(q=>q.skim),
    maxAngular:pct('maxAngular',1),maxCam:pct('eyeSpeed',1),maxEdge:pct('peak',1)}
}
export function compare(ref,b){
  const byID=new Map(ref.map(q=>[key(q),q]))
  const groups={}
  for(const q of b){
    const v=byID.get(key(q))
    if(!v)throw Error('Unmatched probe '+key(q))
    for(const name of [family(q)+'/'+q.name,family(q),'total']){
      const set=groups[name]??={before:[],after:[]}
      set.before.push(v);set.after.push(q)
    }
  }
  const view={}
  for(const [name,{before,after}] of Object.entries(groups)){
    const fixed=[],worse=[],both=[]
    for(const [i,q] of after.entries()){
      if(clean(q)!==clean(before[i]))(clean(q)?fixed:worse).push(q.spec)
      else if(!clean(q))both.push(q.spec)
    }
    view[name]={before:stats(before),after:stats(after),fixed,worse,both}
  }
  return view
}
if(fileURLToPath(import.meta.url)===process.argv[1]){
  const [reference,file,...filters]=process.argv.slice(2)
  const ref=lines(reference)
  const result=compare(ref,(file?lines(file):ref).filter(q=>!filters.length||filters.includes(q.name)))
  if(process.env.JSON)console.log(JSON.stringify(result,null,2))
  else{
    console.log('suite flights clean hard wing people clipped peakHand fastLow% meanSpeed fixed/new/still')
    for(const [name,{before:b,after:a,fixed,worse,both}] of Object.entries(result)){
      console.log(name,a.n,...['clean','hard','wing','people','clipped','maxHand','fastLowPct','avgSpeed'].map(k=>b[k]===a[k]?a[k]:b[k]+'→'+a[k]),[fixed.length,worse.length,both.length].join('/'))
    }
  }
}
