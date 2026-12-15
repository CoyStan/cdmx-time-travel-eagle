import assert from 'node:assert/strict'
import test from 'node:test'
import {glide} from '../scripts/glide.mjs'
import {focusClock} from '../src/native/focus.js'
import {Camera} from '../src/native/math.js'
import {flight,heights} from '../src/flight.js'
import {raptor} from '../src/native/raptor.js'
import {stillAir} from '../src/native/soaring.js'

function bend({side=1,angle=0,fps=60,seconds=.8,hold=.3,speed=21,height=.36,focus=true,layout=true,steer=1,entry=0}={}){
 const c=Math.cos(angle),k=Math.sin(angle),x=side
 const q=glide({start:[k*4.15,height,c*4.15,angle,speed],instinct:true,fps,duration:seconds,
  ...(layout?{layout(g){
    for(const [u,v,w,d] of [[0,-6,160,3],[-6,0,3,160],[44.5,44.5,80,80]]){
      g.cover.block(u*x*c+v*k,0,v*c-u*x*k,w,16,d,angle)
    }
  }}:{}),
  controls(t){return {focus:t<hold+entry&&focus,steer:side*steer*(t>=entry&&t<hold+entry),stoop:true}}})
 return {q,across:p=>x*(p.x*c-p.z*k),along:p=>p.z*c+p.x*k}
}

test('the same bank fits a nine metre elbow under Focus that a cruising bank cannot make',()=>{
  for(const side of [-1,1])for(const angle of [0,1.37,2.96]){
    const {q:{summary,s,trace},across,along}=bend({side,angle})
    assert.ok(s.focusCount===1&&s.lastCorner)
    assert.ok(s.lastCorner.turn>1.50&&s.lastCorner.turn<1.68)
    assert.equal(s.lastCorner.side,-side)
    assert.equal(s.lastCorner.reverse,false)
    assert.equal(s.hitCount+s.wingHits,0)
    assert.ok(summary.error<1e-8)
    assert.ok(across(s.p)>12&&Math.abs(along(s.p))<.6)
    assert.ok(trace.every(p=>p.arm>.97&&p.speed>17.9&&p.y<.75))
    const missed=bend({side,angle,focus:false}).q.s
    assert.equal(missed.wallClamps,1)
    assert.equal(missed.hitCount,0)
    assert.equal(missed.focusCount,0)
  }
})

test('stick time selects an arbitrary arc and heading, scored only once on release',()=>{
  for(const side of [-1,1])for(const [hold,turn,kind] of [[.1,31],[.2,61],[.3,92,'quarter'],[.4,123],[.58,180,'reverse'],[1.5,462]]){
    const {q:{summary,s}}=bend({side,hold,layout:false,seconds:hold+.33})
    assert.ok(Math.abs(summary.heading*side-turn)<3)
    assert.equal(s.focusCount,Number(!!kind))
    assert.equal(s.line.counts.corner||0,s.focusCount)
    assert.ok(summary.error<1e-8&&s.speed<21)
    if(kind)assert.equal(s.lastCorner.reverse,kind==='reverse')
  }
  const {q:{s}}=bend({hold:.31,seconds:.31})
  assert.ok(s.focusSweep>1.45)
  assert.equal(s.focusCount,0)
  const struck=bend({hold:.58}).q.s
  assert.ok(struck.wallClamps&&!struck.focusCount)
})

test('focus needs a loaded steering input and enough speed near the ground',()=>{
  for(const constraint of [{speed:6},{height:60},{steer:.2},{steer:0},{focus:false}]){
    const {q:{s}}=bend({...constraint,layout:false,hold:.3,seconds:.3})
    assert.equal(s.focusCount,0)
    assert.equal(s.focusTurn,0)
  }
})

test('quarter time with the same real key timings has a stable exit on different display clocks',()=>{
  for(const fps of [24,30,60,90,120,144]){
    const clock=focusClock()
    const pilot=flight({boats:[],bridges:[],markets:[],standards:[]},heights(),new Camera(),raptor(),{instinct:true,wind:stillAir})
    const s=pilot.state
    pilot.reset(0,.36,4.15,0,21)
    let time=0
    for(let i=0;i<2*fps;i++){
      const focus=i<Math.round(1.1*fps)
      const dt=clock.tick(1/fps,focus)
      time+=dt
      pilot.update(dt,time,{stoop:true,focus,steer:+focus},true,0)
    }
    assert.ok(Math.abs(time+clock.delay-2)<1e-8)
    assert.ok(Math.abs(s.yaw+Math.PI*.5)<.067,'heading at '+fps+' Hz')
    assert.equal(s.focusCount,1)
  }
})
