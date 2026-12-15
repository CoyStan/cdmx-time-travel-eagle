import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
import {focusInput,resetTurn} from '../src/native/focus-turn.js'

function crossing({fps=60,side=1,angle=0,x=2.5,z=1.25,boat=true,vertical=0}={}){
  const c=Math.cos(angle),s=Math.sin(angle)
  const point=(u,v)=>[u*c+v*s,-u*s+v*c]
  const [bx,bz]=point(x*side,z)
  const canoe={id:19,x:bx,y:0,z:bz,a:angle,speed:1.48,size:1,moving:1,kind:1}
  let tap,first
  const [a,b]=point(side*1.84,24)
  const result=glide({fps,duration:1.72,start:[a,.34,b,angle,25],instinct:true,layout(g,city){
    if(boat)city.boats.push(canoe)
    for(const sign of [-1,1]){
      const [u,v]=point(7*sign,0)
      g.cover.block(u,0,v,2,1.65,95,angle)
    }
  },controls(t,pilot){
    const u=pilot.state
    const [xx,zz]=point(x*side,z+canoe.speed*t)
    canoe.x=xx;canoe.z=zz
    if(u.wall&&!first)first=t
    if(first&&tap==null&&t>=first+.13){
      tap=t;pilot.beat()
    }
    return {steer:tap?-side:side,soar:t-tap<.085,stoop:true,vertical:tap?vertical:0}
  }})
  return {...result,canoe}
}

test('a moving bow reached from either wall takes the impact without a free vault',()=>{
  for(const fps of [24,30,60,120])for(const side of [-1,1]){
    const {s,summary,trace,canoe}=crossing({fps,side,angle:side*.63})
    assert.equal(s.pushCount,1)
    assert.equal(s.lastPush.bow,undefined)
    assert.equal(s.lastPush.lifted,false)
    assert.equal(s.lastWreck?.craft,canoe.id)
    assert.ok(s.lastPush.at<s.lastWreck.at)
    assert.ok(trace.slice(0,Math.floor(s.lastWreck.at*fps)).every(r=>r.y<.54))
    assert.equal(s.line.counts.vault,undefined)
    assert.equal(s.line.counts.split,1)
    assert.ok(canoe.alarm>=.7)
    assert.ok(summary.error<1e-7)
  }
})

test('crossing a standing paddler no longer grants an automatic high launch',()=>{
  const {s,summary}=crossing({x:1,z:0})
  assert.equal(s.line.counts.vault,undefined)
  assert.equal(s.line.counts.split,1)
  assert.equal(s.spills,1)
  assert.ok(summary.error<1e-7)
})

test('open water stays flat and a deliberate low push never buys a free vault',()=>{
  const empty=crossing({boat:false})
  assert.ok(empty.trace.every(r=>r.y<.81))
  assert.equal(empty.s.lastPush.lifted,false)
  assert.ok(!empty.s.line.counts.vault)
  const low=crossing({vertical:-.37})
  assert.equal(low.s.lastPush?.bow,undefined)
  assert.ok(!low.s.moments.some(q=>q.label==='Quay vault'))
})

test('Focus can be loaded beside a quay, rolled out at once or carried past its end',()=>{
  const s={p:{y:.3},speed:28,impact:0,slope:0}
  resetTurn(s)
  const press={stoop:true,focus:true,steer:1}
  s.wallAim={wet:true,side:1,eta:.165,first:-3,clear:.61,end:1.56,closing:.15}
  focusInput(s,press,.016,0)
  assert.equal(s.focusTurn,0)
  focusInput(s,{...press,steer:-1},.016,0)
  assert.ok(s.focusTurn>.5&&s.focusAxis>.5)
  s.wallAim=null
  focusInput(s,press,.034,0)
  assert.ok(s.focusTurn>.84&&s.focusAxis<-.5)
})
