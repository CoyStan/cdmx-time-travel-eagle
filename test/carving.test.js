import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'

function flick(fps,side,action){
 let sent=false
 return glide({fps,instinct:true,start:[side*5,4.71,12,-.33*side,21],duration:.831,
   layout(g){g.cover.block(side*10,0,0,2,12,142)},
   controls(t,pilot){
    if(action==='launch'&&!sent&&t>.524){pilot.beat();sent=true}
    const steer=action==='free'?0:t<.218?side:action==='bail'&&t>.473?-side:0
    return {steer}
   }})
}

test('neutral contact coasts, a reach catches earlier and can launch or peel off',()=>{
 for(const fps of [30,60,90,120])for(const side of [-1,1]){
  for(const action of ['free','launch','brush','bail']){
   const {s,summary}=flick(fps,side,action)
   assert.ok(summary.error<1e-6)
   assert.equal(!!s.slide,action==='free')
   assert.equal(s.slideCount,1)
   assert.equal(s.hitCount,0)
   if(action==='free')assert.ok(s.slide.free&&s.slide.at>.5&&Math.abs(s.vx)<.04)
   assert.equal(s.footKicks,action==='launch'?1:0)
   if(action==='brush'){
    assert.ok(s.slideTotal>6&&s.slideTotal<9)
    assert.ok(Math.abs(s.vx)<.31&&s.vz< -20)
   }
   if(action==='launch'||action==='bail')assert.ok(s.vx*side< -8)
  }
 }
})

test('a square bridge catch carries over or accepts a late turn and kick',()=>{
 for(const fps of [30,60,90,120])for(const retry of [false,true]){
  let sent=false
  const {s,summary}=glide({fps,instinct:true,start:[0,.68,8,0,23],duration:1.31,
   layout(g){g.cover.block(0,-.6,0,18,7,2,0,'bridge').crossing=true},
   controls(t,p){
    if(retry&&t>.492&&!sent){p.beat();sent=true}
    return {steer:retry&&t>.338&&t<.628?1:0}
   }})
   assert.equal(s.hitCount,0)
   assert.equal(s.wallClamps,1)
   assert.ok(s.moments.some(e=>e.kind==='brace'&&e.surface==='bridge'))
   assert.equal(s.footKicks,1)
   assert.ok(s.speed>21&&!s.wallChoice)
   if(retry)assert.ok(s.p.x>12&&s.vz>20&&s.p.y<3)
   else assert.ok(s.p.y>7&&s.vz< -21&&Math.abs(s.p.x)<.01)
  assert.ok(summary.error<1e-5)
 }
})
