import test from 'node:test'
import assert from 'node:assert/strict'
import {gauges} from '../scripts/raptor/length.mjs'
import {raptor} from '../src/native/raptor.js'
import {resetCarve,loadCarve,carveSeat} from '../src/native/carve.js'

const hand=gauges()
const pose={manual:true,speed:23,altitude:4,pitch:0,skim:0,tuck:.974,heldTuck:1,strokePower:0,phase:0}
function measure(hz,bank,extra={}){
  const bird=raptor(hand)
  for(let i=0;i<hz;i++)bird.update(1/hz,{...pose,time:i/hz,bank,...extra})
  const all=hand(bird.palette)
  return [0,27].map(n=>{
    const tips=all.slice(n,n+10)
    for(const {tip,curve} of tips){
      assert.ok(tip[0]*(n?1:-1)>61)
      assert.ok(Math.abs(1-curve)<.02)
    }
    return {width:Math.max(...tips.map(t=>Math.abs(t.tip[0]))),aft:Math.max(...tips.map(t=>t.tip[2]))}
  })
}

test('tucked primaries stream aft and only the high hand rows in a clear turn',()=>{
  for(const hz of [30,60,120]){
    for(const {width,aft} of measure(hz,0)){
      assert.ok(width>309&&width<370)
      assert.ok(aft>710)
    }
    for(const sign of [-1,1]){
      const turn=measure(hz,sign),high=sign>0?1:0
      assert.ok(turn[high].width>451&&turn[high].width<550)
      assert.ok(turn[1-high].width<350)
      const wall=measure(hz,sign,{gapLeft:.54,gapRight:.54})
      assert.ok(wall[high].width<390)
      for(const extra of [{compress:1},{windowFold:1,windowView:1}]){
        for(const {width,aft} of measure(hz,sign,extra)){
          assert.ok(width<320&&aft<660)
        }
      }
    }
  }
})

test('the camera follows through an open departure and yields to the next bank or opening',()=>{
  for(const hz of [30,60,120])for(const side of [-1,1]){
    const view=(extra={})=>{
      const s={elapsed:2,handSide:0,handAt:0,bank:0,speed:23,altitude:4,p:{x:0,y:4,z:0},
        vx:0,vy:0,vz:-23,heldTuck:1,hitCount:0,touches:0,wingHits:0,impact:0,
        yaw:0,slip:0,brake:0,lastPush:{side,at:2,hits:0,metres:4},...extra}
      resetCarve(s)
      for(let j=0;j<hz*.6;j++){
        s.elapsed+=1/hz
        loadCarve(s,1/hz)
      }
      const q={...carveSeat(s),sweep:s.foldSweep}
      assert.deepEqual([s.p,s.vx,s.vy,s.vz,s.yaw],[{x:0,y:4,z:0},0,0,-23,0])
      resetCarve(s)
      assert.equal(s.foldSweep,0)
      assert.equal(s.foldView,0)
      return q
    }
    const wide=view(),idle=view({lastPush:null})
    assert.ok(-side*wide.yaw>.29&&side*wide.roll>.063)
    assert.ok(wide.pitch<idle.pitch-.05&&wide.distance<idle.distance)
    for(const change of [{bank:1.12},{compress:1},{ceiling:5},{windowView:1},
      {heldTuck:0},{altitude:.63},{wingHits:1},{lastPush:null}]){
      assert.equal(Math.abs(view(change).sweep),0)
    }
  }
})
