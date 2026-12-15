// Check sampled courses against real, previously recorded paths. Uses
// the same scoring function as a fresh flight, without the visual guide.
import {strict as assert} from 'node:assert'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {attempt,advance} from '../src/native/courses.js'
import {raceLine} from '../src/native/race-line.js'

const [folder,output]=process.argv.slice(2)
const results=[]
for(const name of readdirSync(folder).filter(k=>/^(free|course)-.*\.json$/.test(k))){
  const data=JSON.parse(readFileSync(join(folder,name)))
  const rows=data.timeline.slice(-576).map(([elapsed,x,y,z])=>{
    const hit=data.events.some(e=>e.kind==='strike'&&elapsed-e.at>=0&&elapsed-e.at<.32)
    return {elapsed,transforms:[x,y,z],impact:Number(hit),canFly:y>.22&&!hit}
  })
  const race=raceLine(rows)
  if(!race){console.log('Unavailable',name,rows.length);continue}
  const {course,first}=race
  const s={line:{counts:{}},elapsed:0,moments:[]}
  let run
  for(const r of rows){
    if(r.elapsed<first)continue
    const [x,y,z]=r.transforms
    s.elapsed=r.elapsed-first;s.p={x,y,z}
    if(!run)run=attempt(course,s)
    else advance(run,s)
  }
  assert.ok(run.finish,name)
  assert.deepEqual(run.finish.splits,course.reference.splits,name)
  assert.ok(run.finish.time===course.par)
  const below=course.gates.filter(g=>g.y<-.43).length
  results.push({name,first,passed:run.index,time:course.par,below,worst:Math.max(...run.passes.map(p=>p.radius))})
}
assert.ok(results.length>0)
writeFileSync(output,JSON.stringify(results,null,2)+'\n',{flag:'wx'})
console.log(results.length,'lines,',results.reduce((n,r)=>n+r.passed,0),'gates,',results.reduce((n,r)=>n+r.below,0),'under water')
console.log('Max deviation from centre',Math.max(...results.map(r=>r.worst)))
