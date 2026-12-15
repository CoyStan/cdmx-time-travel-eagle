import test from 'node:test'
import assert from 'node:assert/strict'
import {raceLine} from '../src/native/race-line.js'
import {attempt,advance} from '../src/native/courses.js'

function fly(fn,rate=60,last=8){
  const rows=[]
  for(let i=0;i<=rate*last;i++){
    const t=i/rate
    rows.push({elapsed:t+12,raceTime:t+14,transforms:fn(t),canFly:true,impact:0})
  }
  return rows
}
function follow(rows,{first,course}){
  const start=rows.findIndex(r=>r.elapsed===first),origin=rows[start]
  const s={line:{counts:{}},p:{},elapsed:0,raceTime:0,moments:[]}
  let run
  for(let i=start;i<rows.length;i++){
    const r=rows[i]
    s.elapsed=r.elapsed-first;s.raceTime=r.raceTime-origin.raceTime
    const [x,y,z]=r.transforms
    s.p={x,y,z}
    if(!run)run=attempt(course,s)
    else advance(run,s)
  }
  assert.equal(run.index,course.gates.length)
  assert.ok(run.finish)
  assert.deepEqual(run.finish.splits,course.reference.splits)
  assert.equal(run.finish.time,course.par)
  assert.ok(run.passes.every(p=>p.radius<.001))
  return run
}

test('a quick replay, a steep vertical drop and a run with no clear start have no race',()=>{
  const line=t=>[12,4,-t*25]
  assert.equal(raceLine([]),null)
  assert.equal(raceLine(fly(line,60,1.3)),null)
  assert.equal(raceLine(fly(t=>[0,300-t*24,1])),null)
  assert.equal(raceLine(fly(line).map(r=>({...r,canFly:false}))),null)
})

test('planes bisect the recorded path on fast reversals at different capture rates',()=>{
  const line=t=>[3.31*Math.sin(4*t),2.4+.48*Math.sin(t*3),-22*t]
  for(const rate of [24,29,30,57,60,65]){
    const rows=fly(line,rate),race=raceLine(rows)
    assert.ok(race.course.gates.length>=8)
    follow(rows,race)
    const saved=JSON.stringify(race)
    for(const row of rows)row.transforms.fill(0)
    assert.equal(JSON.stringify(race),saved)
  }
})

test('the plunge has a submerged gate and compares the unscaled race clocks',()=>{
  const rows=fly(t=>[14,3.1-5.5*Math.exp(-((t-4)**2)*1.4),-20*t])
  for(const q of rows){
    q.canFly=q.elapsed>=12.5
    q.raceTime+=Math.min(2,Math.max(0,(q.elapsed-14)*2))
  }
  const race=raceLine(rows)
  assert.equal(race.first,12.5)
  assert.ok(race.course.gates.some(g=>g.y< -1.6&&g.y+g.radius<.25))
  assert.ok(race.course.par>9.2)
  follow(rows,race)
})

test('an identical time on the clock earns the pace feather, a slower one does not',()=>{
  const rows=fly(t=>[12,4,-t*25]),{course}=raceLine(rows)
  function finish(seconds){
    const s={p:{x:12,y:4,z:0},elapsed:0,moments:[],line:{counts:{}}}
    const run=attempt(course,s)
    for(const g of course.gates){
      s.p={x:g.x,y:g.y,z:g.z}
      s.elapsed=-g.z/25*seconds/course.par
      advance(run,s)
    }
    return run.finish.medals
  }
  assert.equal(finish(course.par+.000001),7)
  assert.equal(finish(course.par+.02),5)
})

test('a roll around the end of a canoe still scores when the return is close to the approach',()=>{
  const rows=fly(t=>{
    const a=(t-2)*2.4
    if(a<0)return [6,1.1,-24*t]
    if(a<Math.PI)return [6*Math.cos(a),1.1+1.9*Math.sin(a),-48-6*Math.sin(a)]
    return [-6,1.1,-48+24*(t-2-Math.PI/2.4)]
  })
  const race=raceLine(rows)
  assert.ok(race.course.gates.some(g=>g.nz<-.85))
  assert.ok(race.course.gates.some(g=>g.nz>.85))
  follow(rows,race)
})
