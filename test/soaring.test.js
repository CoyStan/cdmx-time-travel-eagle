import assert from 'node:assert/strict'
import test from 'node:test'
import {glide,runs} from '../scripts/glide.mjs'
import {airAt} from '../src/native/air.js'
import {bird} from '../src/native/soaring.js'

test('Still-air glide spends height at trim and balances all aerodynamic work',()=>{
  const {summary:r}=glide(runs.glide)
  assert.ok(r.dy< -14&&r.dy> -21)
  assert.ok(-r.distance/r.dy>14&&-r.distance/r.dy<16)
  assert.ok(r.beats===0&&r.work===0&&r.error<1e-6)
  assert.ok(r.gain<1e-6)
})
test('No dive thrust at altitude or on water, even under linked control inputs',()=>{
  for(const setup of [runs.dive,runs.swoop,runs.level,runs.linked,runs.climb]){
    const {summary:r,trace}=glide(setup)
    assert.ok(r.gain<.000001)
    assert.ok(r.error<.001)
    for(const frame of trace)assert.ok(Number.isFinite(frame.lift)&&frame.y>=.235)
  }
  const {trace,summary:r}=glide(runs.swoop)
  assert.ok(r.fastest>25&&r.fastest<Math.sqrt(2*9.81*30+18*18))
  assert.ok(r.skim>20)
  assert.ok(Math.min(...trace.map(p=>p.area))<bird.area*.52)
  assert.ok(glide(runs.level).s.speed<25)
})
test('A dive can be traded back for a climb, followed by stall recovery',()=>{
  const {trace}=glide(runs.climb)
  assert.ok(trace.at(-1).y>Math.min(...trace.map(p=>p.y))+13)
  assert.ok(trace.at(-1).speed+6<trace[119].speed)
  const stall=glide(runs.stall)
  assert.ok(Math.max(...stall.trace.map(f=>f.stall))>.29)
  assert.ok(stall.s.stall<.08&&stall.s.speed>11.5)
})
test('One tap, repeated held strokes and the airborne recovery agree across refresh rates',()=>{
  for(const fps of [30,60,120]){
    const {s,summary:r,trace,beats}=glide({...runs.single,fps})
    assert.equal(r.beats,1)
    assert.ok(r.work>12&&r.work<27&&r.error<.000001)
    assert.ok(Math.max(...trace.map(f=>f.pressure))>3.34)
    assert.ok(beats[0]>.07&&beats[0]<.15)
    assert.ok(!s.beating&&s.strokePower===0&&s.pressure===0)
    const held=glide({...runs.hold,fps})
    assert.equal(held.summary.beats,9)
    assert.ok(held.summary.dy>10)
    assert.ok(held.summary.error<.000001)
    for(const [i,t] of held.beats.entries())if(i)assert.ok(t-held.beats[i-1]>.302&&t-held.beats[i-1]<.423)
  }
})
test('Roll leads heading, preserves momentum through reversal and tightens with tail flare',()=>{
  const slow=glide(runs.slow),fast=glide(runs.fast),tail=glide(runs.tail)
  const early=slow.trace[5]
  assert.ok(early.bank<-.15&&Math.abs(early.yaw)<.02)
  assert.ok(slow.summary.heading>34&&slow.summary.heading<60)
  assert.ok(slow.summary.heading>fast.summary.heading*1.7)
  assert.ok(tail.s.fan>slow.s.fan&&tail.summary.heading>slow.summary.heading*1.2)
  assert.ok(tail.summary.loss>slow.summary.loss&&slow.summary.dy<-.6)
  const {s,trace}=glide(runs.linked)
  assert.ok(trace[62].bank<-.71&&trace[91].bank>.79)
  assert.ok(Math.abs(s.bank)<.01)
})
test('The local wind does work and the center of a thermal gains altitude without beats',()=>{
  const start=[36,61,57,0,13.18]
  const hot=glide({start,duration:3.2,wind:airAt}),cold=glide({start,duration:3.2})
  assert.equal(hot.s.beats,0)
  assert.ok(cold.summary.dy<0&&hot.summary.dy>3)
  assert.ok(hot.summary.flow>39&&hot.summary.error<.0001)
})
test('The canopy brushes one wing, a bole redirects the body, the passage stays open',()=>{
  const {s}=glide(runs.wing)
  assert.ok(s.brushCount>0&&s.hitCount===0&&s.lastBrush.side<0)
  const tree=glide(runs.tree)
  assert.ok(tree.s.hitCount>0&&tree.s.lastHit.kind==='trunk')
  assert.ok(tree.s.beats===0&&tree.summary.peak===0)
  assert.ok(tree.s.lastHit.after<.715*tree.s.lastHit.speed)
  for(const f of tree.trace)assert.ok(Math.hypot(f.x,f.z)>.55)
  const wall=glide(runs.wall)
  assert.equal(wall.s.hitCount,1)
  assert.ok(wall.s.p.y>6&&wall.s.speed>11)
  assert.ok(wall.trace.every(f=>f.z>.3))
  const under=glide(runs.passage)
  assert.ok(under.trace.some(f=>f.under)&&under.s.hitCount===0)
})
test('Different displays integrate the same air mass and wing strokes',()=>{
  const replay=fps=>glide({fps,duration:6,wind:airAt,controls:t=>({
    vertical:t<.7?-.48:0,steer:t<.7?.45:t<2.2?-.65:0,soar:t>=.7&&t<2.2,stoop:t>=3.1&&t<4.9
  })}).s
  const a=replay(30),b=replay(120)
  assert.ok(a.p.distanceTo(b.p)<.03)
  assert.equal(a.beats,b.beats)
})
