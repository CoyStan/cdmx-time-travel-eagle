import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'

// The first wall ends at z = -2. A recessed return begins
// two metres later at a shallow bend. At full speed the old
// heel can have only two milliseconds left on the clock.
function seam(side,fps,action){
  let planted,left,request
  const speed=32
  const {s,summary}=glide({fps,instinct:true,
    start:[7.14*side,4.7,11,-.263*side,speed],duration:1.35,
    layout(g){
      g.cover.block(10*side,0,8,2,12,20)
      const bend=.146,c=Math.cos(bend),d=Math.sin(bend)
      g.cover.block((10.56+c-20*d)*side,0,-4.21-20*c-d,2,12,40,bend*side)
    },
    controls(t,pilot){
      const q=pilot.state
      if(q.slide)planted=true
      if(planted&&!q.slide)left??=t
      const early=action==='heel'
      if(left&&!request&&t-left>=(early?.032:.099)){
        request=t
        if(action!=='ride')pilot.beat()
      }
      const bail=action==='brake'&&request&&t-request>.032
      return {tuck:true,steer:left&&!early?side:0,brake:bail,
        soar:action!=='ride'&&!!request&&t-request<.06}
    }})
  assert.ok(left&&request)
  assert.ok(summary.error<1e-6)
  // Q before contact stays a brake. No extra kick or switchback
  // can be spent on the new face until there is another press.
  assert.equal(s.hitCount+s.reversals,0)
  if(action==='brake')assert.ok(!s.slide&&s.speed<31&&s.vz< -22)
  assert.equal(s.wingHits+s.touches,0)
  return {s,request}
}

test('tucking and banking into the next facade spends Space on actual contact across the seam',()=>{
  for(const side of [-1,1])for(const fps of [30,60,90,120]){
    const {s,request}=seam(side,fps,'next')
    assert.equal(s.footKicks,1)
    assert.equal(s.pushCount,1)
    assert.equal(s.lastPush.side,side)
    assert.ok(s.lastPush.at-request>.116&&s.lastPush.at-request<.18)
    assert.ok(s.lastSlide.solid.x*side<9)
  }
})

test('an early heel kick, no kick and braking before the next wall remain distinct',()=>{
  for(const side of [-1,1])for(const fps of [30,60,90,120]){
    const {s,request}=seam(side,fps,'heel')
    assert.equal(s.footKicks,1)
    assert.ok(s.lastPush.at-request<.016)
    assert.equal(s.lastSlide.solid.x*side,10)
    for(const action of ['ride','brake']){
      const {s}=seam(side,fps,action)
      assert.equal(s.footKicks+s.pushCount,0)
    }
  }
})
