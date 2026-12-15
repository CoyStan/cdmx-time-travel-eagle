import assert from 'node:assert/strict'
import test from 'node:test'
import {heights} from '../src/flight.js'
import {cornerLook,carveSeat,loadCarve,resetCarve} from '../src/native/carve.js'
const {abs}=Math
const state=side=>({
  p:{x:0,y:3.5,z:3.55},speed:23,altitude:2,elapsed:1.25,handAt:1.08,handSide:side,
  vx:0,vy:0,vz:-23,bank:-side*.64,yaw:0,slip:0,hitCount:0,wingHits:0,touches:0,wallTap:-1
})
test('a fresh bank can see around solid masonry, a neutral pilot sees the approach head on',()=>{
  const g=heights(),w=g.cover.block(0,0,-1,16,8,2)
  for(const side of [-1,1]){
    const s=state(side)
    const snapshot=structuredClone(s)
    assert.ok(cornerLook(s,[w])*side<-.44)
    assert.deepEqual(s,snapshot)
    for(const change of [{handSide:0},{handAt:.65},{windowPass:{}},{waterRun:{}},{impact:.91}])
      assert.equal(abs(cornerLook({...s,...change},[w])),0)
    for(const o of [g.cover.block(0,0,-1,1,8,2),g.cover.block(0,0,-14,22,8,2),
      {...w,kind:'boat'},{...w,crossing:true},{...w,round:true},g.cover.block(0,6,-1,16,8,2)])
      assert.equal(abs(cornerLook(s,[o])),0)
    const acute={...s,vx:-side*13,vz:-19}
    assert.ok(cornerLook(acute,[w])*side>0)
  }
})
test('a queued return stroke discloses the exit without spending the stroke or changing velocity',()=>{
  for(const side of [-1,1]){
    const s=state(0)
    Object.assign(s,{wallTap:1.6,pushSide:side,wallAim:{tx:-side,tz:-.23,side,closing:19,eta:.097}})
    resetCarve(s)
    for(let i=0;i<14;i++)loadCarve(s,1/120,[])
    const q=carveSeat(s)
    assert.ok(q.look*side>.2&&q.yaw*side>.35)
    assert.equal(q.kick,0)
    assert.equal(q.load,0)
    assert.equal(s.wallTap,1.6)
    assert.deepEqual([s.vx,s.vy,s.vz,s.yaw],[0,0,-23,0])
    s.wallTap=-1
    for(let i=0;i<28;i++)loadCarve(s,1/120,[])
    assert.ok(abs(carveSeat(s).yaw)<.02)
  }
})
test('a stroke spent at the first touch still compresses and extends, with no camera jump',()=>{
  for(const side of [-1,1]){
    const s=state(side)
    s.lastPush={at:s.elapsed,hits:0,side,metres:.151}
    resetCarve(s)
    let load=0,kick=0,gap=1
    for(let i=1;i<=72;i++){
      s.elapsed+=1/120
      loadCarve(s,1/120,[])
      const q=carveSeat(s)
      assert.ok(abs(q.distance-gap)<.145)
      gap=q.distance
      load=Math.max(load,q.load)
      kick=Math.max(kick,q.kick)
    }
    assert.ok(load>.58&&kick>.98&&s.carveLoad<.002&&abs(s.carveKick)<.01)
  }
})
