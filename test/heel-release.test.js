import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'

// Change direction before the flap, just as two keyboard events
// can arrive on consecutive frames. Keep both banks symmetric.
function cross(fps,side,delay,action){
 let at,sent=false,where,free
 const result=glide({fps,instinct:true,start:[5*side,4.71,13,-.31*side,22],duration:1.35,
   layout(g){g.cover.block(side*10,0,0,2,14,200)},
   controls(t,pilot){
     const s=pilot.state
     if(at==null&&s.slide?.metres>7.12)at=t
     if(at!=null&&!s.slide)free??=t
     const age=at==null?-1:t-at
     if(!sent&&age>=delay-.0001&&action!=='coast'){
       where=9-side*s.p.x
       pilot.beat()
       sent=true
     }
     const back=age>.027&&action==='reverse'
     return {steer:age<0||back?side:-side,tuck:action!=='open',brake:action==='brake'&&age>=0}
   }})
 assert.ok(at>0&&free-at<.047)
 assert.ok(result.summary.error<1e-6)
 assert.equal(result.s.hitCount,0)
 return {where,...result.s}
}

test('a peeling heel can finish one stroke without delaying free steering',()=>{
 for(const fps of [30,60,90,120])for(const side of [-1,1]){
   const free=cross(fps,side,.074,'coast')
   assert.equal(free.pushCount,0)
   assert.ok(side*free.vx< -8)
   for(const action of ['open','tuck']){
     const s=cross(fps,side,.074,action)
     assert.ok(s.where>.72&&s.where<1.16)
     assert.equal(s.pushCount,1)
     assert.equal(s.footKicks,1)
     assert.ok(side*s.vx<side*free.vx-6)
     assert.ok(s.lastPush.foot&&s.lastPush.side===side)
   }
 }
})
test('braking, changing bank again or waiting clear of the wall cancels the launch',()=>{
 for(const fps of [30,60,90,120])for(const side of [-1,1]){
   for(const action of ['brake','reverse','late']){
     const s=cross(fps,side,action==='late'?.178:.074,action)
     if(action==='late')assert.ok(s.where>1.26)
     assert.equal(s.footKicks,0)
     assert.equal(s.pushCount,0)
   }
 }
})
