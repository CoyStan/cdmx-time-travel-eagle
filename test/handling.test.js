import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'

test('A tap produces visible bank, then checks the turn without a long coast',()=>{
  for(const fps of [30,60,120]){
    const {s,trace,summary}=glide({
      start:[0,.31,60,0,20],duration:.8,instinct:true,fps,
      controls:t=>({steer:t<.1?1:0,stoop:true})
    })
    const release=trace[fps/10-1]
    assert.ok(release.yaw<-.054&&release.bank<-.323)
    assert.ok(s.yaw<release.yaw&&release.yaw-s.yaw<.04)
    assert.ok(Math.abs(s.bank)<.001&&Math.abs(s.yaw)<.11)
    assert.ok(summary.error<.00001)
  }
})

function corner(fps,side,{brake=false,lake=false,boat=false,counter=false}={}){
  const duration=brake?.68:1.269
  return glide({
    start:[0,.328,brake?22:29,0,20.5],fps,instinct:true,duration:4.1,
    controls:t=>{
      const turning=t>=.6&&t<.6+duration
      const returning=counter&&t>1.57&&t<1.73
      return {stoop:true,steer:turning?side:returning?-side:0,brake:brake&&turning}
    },
    layout:(terrain,city)=>{
      if(!lake)for(const [a,b] of [[6.4,64],[-64,-6.4]]){
        terrain.add(10,a,140,b,1.64)
        terrain.add(-140,a,-10,b,1.64)
      }
      if(boat)city.boats.push({x:side*4.6,z:1,a:0,size:1,speed:0,kind:1,id:43,risk:.6,courage:.81})
    }
  })
}
test('Either bank can turn across the canal. A canoe on the low line is a real impact',()=>{
  for(const fps of [30,60,120])for(const side of [-1,1]){
    const {s,summary}=corner(fps,side)
    assert.ok(summary.error<.00001)
    assert.equal(s.hitCount+s.touches,0)
    assert.ok(s.p.x*side>57&&Math.abs(s.p.z)<3.1&&s.p.y<.355)
    assert.ok(s.speed>18&&s.skim>.59)
    assert.ok(Math.abs(summary.heading*side-90)<2.5)
    const hit=corner(fps,side,{brake:true,boat:true})
    assert.equal(hit.s.lastWreck?.craft,43)
    assert.equal(hit.s.line.counts.split,1)
    assert.equal(hit.s.line.counts.vault,undefined)
    assert.ok(hit.s.speed>18&&hit.s.p.x*side>53&&hit.summary.error<.00001)
  }
})

test('The same stick produces the same heading over the lake and in the channel up to contact',()=>{
  for(const counter of [false,true]){
    const water=corner(60,1,{lake:true,counter,brake:true})
    const street=corner(60,1,{counter,brake:true})
    assert.equal(street.s.settleUntil,0)
    assert.equal(water.s.settleUntil,0)
    assert.ok(street.s.moments.some(e=>e.kind==='plant'))
    assert.ok(street.s.lastSlide?.solid.kind==='wall')
    assert.equal(street.s.hitCount+street.s.pushCount,0)
    assert.equal(water.s.hitCount,0)
    for(let i=0;i<60*2.05;i++){
      assert.ok(Math.abs(water.trace[i].yaw-street.trace[i].yaw)<.0001)
      assert.ok(Math.abs(water.trace[i].x-street.trace[i].x)<.005)
    }
  }
})

function coast(fps,side,override={},start=27.3){
  let trim=0,peak=0,first=null,sent=false
  const flight=glide({
    start:[0,.328,start,0,20.5],duration:4.05,fps,instinct:true,
    controls(t,{state:s}){
      if(t<2.12){
        peak=Math.max(peak,Math.abs(s.settleTurn))
        trim=Math.max(trim,Math.abs(s.exitTrim))
      }
      if(sent)first??={until:s.settleUntil,control:s.settleTurn}
      sent=t>=2.15
      return {stoop:true,steer:t>=.6&&t<1.87?side:0,...(sent?override:{})}
    },
    layout(terrain){
      for(const [a,b] of [[6.4,64],[-64,-6.4]]){
        terrain.add(10,a,140,b,1.64)
        terrain.add(-140,a,-10,b,1.64)
      }
    }
  })
  return {...flight,trim,peak,first}
}

test('A late bank carries its actual heading. Moving the banks never recentres the line.',()=>{
  for(const fps of [30,60,120])for(const sign of [-1,1]){
    const run=coast(fps,sign)
    assert.equal(run.trim+run.peak,0)
    assert.ok(Math.abs(run.s.p.z)>2&&Math.abs(run.summary.heading*sign-90)<3)
    assert.ok(run.summary.error<.00001)
    const straight=coast(fps,sign,{},30.3)
    assert.equal(straight.trim+straight.peak,0)
    assert.ok(Math.abs(straight.s.p.z-run.s.p.z-3)<.15)
  }
})

test('No channel trim precedes or competes with any pilot command',()=>{
  for(const command of [{brake:true},{tuck:true},{vertical:1},{vertical:-1},{steer:-.07},{stoop:false},{soar:true}]){
    const result=coast(120,1,command)
    assert.equal(result.trim+result.peak,0)
    assert.deepEqual(result.first,{until:0,control:0})
  }
})

test('Skimming past a canoe gathers the near wrist, leaving the other deployed and the feet low',()=>{
  for(const side of [-1,1])for(const fps of [30,60,120]){
    function wingPass(x,vertical=0){
      let inner=0,outer=0
      const flight=glide({
        start:[0,.32,24,0,21],fps,instinct:true,duration:2.45,
        controls(t,{state:s}){
          inner=Math.max(inner,side<0?s.checkLeft:s.checkRight)
          outer=Math.max(outer,side>0?s.checkLeft:s.checkRight)
          return {stoop:true,vertical}
        },
        layout(terrain,city){
          city.boats.push({a:0,x:x*side,z:0,id:25,kind:5,speed:0,size:1,risk:.2,courage:.5})
        }
      })
      return {...flight,inner,outer}
    }
    const near=wingPass(1.035)
    assert.ok(near.inner>.95)
    assert.equal(near.outer,0)
    assert.equal(near.s.hitCount+near.s.wingHits+near.s.touches,0)
    assert.ok(near.summary.peak<.08&&near.summary.error<.00001)
    assert.ok(near.s.checkLeft+near.s.checkRight<.06)
    assert.equal(wingPass(2.1).inner,0)
    const low=wingPass(.91,-1)
    const hits=low.s.moments.filter(e=>e.kind==='wing')
    assert.equal(low.s.wingHits,2)
    assert.ok(hits[1].at-hits[0].at>.18)
    assert.equal(low.s.lastWing.kind,'boat')
    assert.equal(low.s.hitCount,0)
  }
})
