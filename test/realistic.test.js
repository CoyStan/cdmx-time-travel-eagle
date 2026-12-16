import assert from 'node:assert/strict'
import test from 'node:test'
import {glide} from '../scripts/glide.mjs'
import {field} from '../scripts/flight-lines.mjs'
import {glideDeparture} from '../src/native/sites.js'
import {launches} from '../src/native/courses.js'

// Exercise the game's native pilot, including its assist, contact and
// pose steps. Hold air still so any extra energy must come from strokes.
function run(controls,options={}){
  return glide({
    instinct:true,start:launches.canal,...options,
    controls(t,pilot){
      pilot.state.realistic=true
      return controls(t,pilot)
    }
  })
}
const pull={vertical:1}

test('Realistic · the canal restart lets a new player skim and pull up clear of the boats',()=>{
  const world=field()
  world.s.realistic=true
  const pass=world.run({
    start:glideDeparture,plunge:true,at:3,duration:8,
    input:t=>t<3.7?{stoop:true}:{vertical:1,soar:t>=4.2}
  })
  assert.equal(pass.hits,0)
  assert.ok(pass.skim>40)
  assert.ok(pass.position[1]>25)
})

test('Realistic · climbing on momentum rolls over into a glide while pull is still held',()=>{
  const {summary,trace}=run(()=>pull)
  const top=trace.reduce((a,b)=>a.y>b.y?a:b)
  assert.ok(top.y>launches.canal[1]+10&&top.speed<16)
  assert.ok(trace.some(f=>f.t>top.t&&f.vy< -1))
  assert.ok(trace.at(-1).y<top.y-1&&trace.at(-1).speed>top.speed)
  assert.equal(summary.beats,0)
  assert.equal(summary.work,0)
  assert.ok(summary.gain<1e-6&&summary.error<1e-6)
  const classic=glide({instinct:true,start:launches.canal,controls:pull})
  assert.ok(classic.summary.beats>0&&classic.summary.dy>summary.peak)
})

test('Realistic · dive to gain speed, skim, pull up, then flap to sustain the climb',()=>{
  let previous
  for(const fps of [30,60,120]){
    const rise=Math.round(3.7*fps),flap=Math.round(4.2*fps)
    const {trace,s,summary}=run((t,pilot)=>{
      const frame=Math.round(t*fps)
      if(frame<rise)return {stoop:true}
      if(frame<flap)return pull
      if(frame===flap)pilot.beat()
      return {vertical:1,soar:true}
    },{fps,duration:8})
    const skim=trace[rise-1],coast=trace[flap-1]
    assert.ok(summary.fastest>launches.canal[4]+.5)
    assert.ok(skim.y<.4&&summary.skim>15)
    assert.ok(coast.y>skim.y+1&&coast.speed<skim.speed&&coast.vy>4)
    assert.ok(trace.slice(0,flap).every(f=>f.stroke===0))
    assert.ok(s.p.y>coast.y+20&&s.vy>1&&s.beats>=6&&s.beats<=8)
    assert.ok(summary.work>0&&summary.error<1e-6)
    if(previous)assert.ok(previous.distanceTo(s.p)<.01,`flight drift ${previous.distanceTo(s.p)} m at ${fps}Hz`)
    previous=s.p
  }
})

test('Realistic · the bank leads the turn and eases out after the key is released',()=>{
  const {trace,summary}=run(t=>t<1.5?{steer:1}:{},{duration:2.5})
  const first=trace[5],release=trace[89],end=trace.at(-1)
  assert.ok(first.bank<-.1&&Math.abs(first.yaw-launches.canal[3])<.05)
  assert.ok(release.bank<-.8&&end.yaw<release.yaw-.05)
  assert.ok(Math.abs(end.bank)<.01&&summary.beats===0)
})

test('Realistic · one Space tap delivers one smooth, complete stroke and settles',()=>{
  const {summary,s,trace}=run(()=>({}),{tap:true,duration:2})
  assert.equal(summary.beats,1)
  assert.ok(summary.work>0&&summary.error<1e-6)
  assert.ok(trace.some(f=>f.stroke>.7))
  assert.ok(trace.filter(f=>f.stroke>0).length>28)
  assert.equal(s.strokePower,0)
  assert.equal(s.beating,false)
})
