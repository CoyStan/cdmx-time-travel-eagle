import {test} from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
import {pivotInput,turnRate} from '../src/native/soaring.js'

const {abs,PI}=Math
function canal(g){
  g.add(-35,-10,-10.8,130,1.6)
  g.add(10.8,-10,35,130,1.6)
}

function reverse({side=1,fps=60,cut=.95,layout,delay=0,transfer,steer=0,
  soar=true,brake=true,tuck=false,stoop=false}={}){
  let exit
  const result=glide({
    instinct:true,start:[-side*3.2,1.42,60,0,21],duration:2.13,fps,layout,
    controls(t,{state:s}){
      if(t<cut-1e-8)return {steer:side,soar,brake,tuck,stoop}
      exit??={yaw:s.track,v:s.speed,bank:s.bank,pivot:s.pivot}
      if(t<cut+delay-1e-8)return transfer||{}
      return {stoop:true,steer}
    }
  })
  return {...result,exit,turns:result.s.moments.filter(e=>e.kind==='hairpin')}
}

test('Opposite power turns reverse in ten metres, emerge at speed and pay for the turn',()=>{
  for(const fps of [24,30,60,120,144])for(const side of [1,-1]){
    const {turns,s,trace,summary,exit}=reverse({fps,side})
    assert.equal(turns.length,1)
    const q=turns[0]
    assert.equal(q.side,-side)
    assert.ok(q.at>.95&&q.at<1.14&&q.start<.05)
    assert.ok(q.apex[2]<q.entry[2]-4&&abs(q.turn-PI)<.21)
    assert.ok(q.width<10.25&&q.width>9.3&&q.bank>1.21)
    assert.ok(exit.pivot>.97&&exit.v>16&&exit.v<18)
    assert.ok(-exit.bank*side>1.17&&abs(exit.yaw*side+PI)<.18)
    assert.ok(s.vz>18&&s.speed>19&&s.p.y<.35)
    assert.ok(trace.every(p=>p.y<2.23&&!p.contact&&!p.under))
    assert.ok(summary.error<1e-9&&summary.work>0&&summary.loss>summary.work)
    assert.ok(s.pivot===0&&s.settleUntil===0)
  }
})

test('Only an intentional powered reversal earns the move on release',()=>{
  for(const params of [{cut:.5},{cut:1.76},{cut:2.7},{brake:false},{soar:false},{tuck:true}]){
    const {turns,exit}=reverse(params)
    assert.equal(turns.length,0)
    if(params.soar===false||params.brake===false||params.tuck)assert.equal(exit.pivot,0)
  }
  const both={brake:true,soar:true}
  assert.equal(pivotInput({...both,steer:.39}),0)
  assert.ok(pivotInput({...both,steer:-.72})>.5)
  assert.equal(pivotInput({...both,steer:-1,plunge:true}),0)
  assert.ok(turnRate(38,1,0,1)<turnRate(18,1,0,1)*.52)
})

test('The tail opposing a late release cannot overwrite the turn that earned it',()=>{
  for(const side of [-1,1]){
    const {s,turns}=reverse({side,layout:canal,cut:.983})
    assert.equal(turns.length,1)
    assert.equal(turns[0].side,-side)
    assert.ok(turns[0].turn>Math.PI)
    assert.ok(s.speed>18&&!s.hitCount)
  }
})

test('releasing a power turn retains its heading regardless of the width of the banks',()=>{
  for(const side of [-1,1]){
    const armed={layout:canal,side,cut:.9}
    const wide=reverse({side,cut:.9}).s
    assert.equal(wide.settleUntil,0)
    assert.ok(wide.p.x*side>7)
    for(const transfer of [{},{brake:true,soar:true,stoop:true},{steer:side}]){
      const {s,turns}=reverse({...armed,delay:.1,transfer})
      const clear=reverse({...armed,layout:undefined,delay:.1,transfer}).s
      assert.equal(turns.length,1)
      assert.equal(s.settleUntil,0)
      assert.equal(s.exitTrim,0)
      assert.ok(abs(s.track-clear.track)<1e-6&&abs(s.p.x-clear.p.x)<1e-5)
      assert.ok(s.p.x*side>1.2&&s.vz>18&&!s.hitCount)
    }
    for(const steer of [.125,-.125]){
      const {s}=reverse({...armed,steer})
      assert.equal(s.settleUntil,0)
      assert.equal(s.powerUntil,0)
    }
    const expired=reverse({...armed,delay:.23}).s
    assert.equal(expired.settleUntil,0)
    const interrupted=reverse({...armed,delay:.08,transfer:{tuck:true}}).s
    assert.equal(interrupted.settleUntil,0)
  }
})
