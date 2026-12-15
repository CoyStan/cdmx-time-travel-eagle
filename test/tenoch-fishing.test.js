import test from 'node:test'
import assert from 'node:assert/strict'
import {finCrossing,resetFishing,openTalons,takeFish,caughtPose} from '../src/native/fishing.js'
const leap={id:9,i:2,seed:2.5,length:.352,at:1,flight:.581,x:0,z:0,vx:.9,vz:1.7,vy:.581*4.905,yaw:1}
function frame(held=true){
  const p={x:.18,y:.5,z:.34}
  const s={p,manual:true,elapsed:1.2,speed:28,reach:0,sequence:0,moments:[],vx:0,vy:0,vz:28,
    floor:0,impact:0,leaps:[leap]}
  const foot={x:.18,y:.2*(leap.vy-.981),z:.34}
  const eagle={talons:[foot,{x:.6,y:.41,z:.34}]}
  resetFishing(s)
  openTalons(s,{snatch:held},1/120)
  return {s,eagle}
}
test('the actual toe crosses a leaping fish, never an inactive or submerged one',()=>{
 const {s,eagle}=frame()
 assert.ok(finCrossing(leap,s.elapsed,eagle.talons[0],1/120,0,0,28).d<.001)
 assert.equal(finCrossing(leap,.997,eagle.talons[0],1/120,0,0,28),null)
 assert.equal(finCrossing(leap,1.617,eagle.talons[0],1/120,0,0,28),null)
 takeFish(s,eagle,1/120)
 assert.equal(s.fishCount,1)
 assert.equal(s.fishCatch.foot,0)
 assert.equal(s.fishCatch.leap,leap)
 assert.ok(s.moments.find(e=>e.kind==='fish'))
 s.elapsed+=.267
 openTalons(s,{snatch:false},1/120)
 takeFish(s,eagle,1/120)
 assert.equal(s.fishCatch,null)
 const q=s.releasedFish
 assert.ok(q.flight>.15)
 const out=new Float32Array(12)
 caughtPose(out,0,q,q.drop+q.flight,null,0,0,0,0,0)
 assert.ok(Math.abs(out[1])<.001&&Array.from(out).every(Number.isFinite))
})
test('a close pass needs J and a free foot, and never changes heading',()=>{
 for(const condition of [{},{impact:.25},{target:{}},{carry:{}},{waterRun:{}},{manual:false},{speed:6}]){
   const {s,eagle}=frame(false)
   Object.assign(s,condition)
   openTalons(s,{snatch:Object.keys(condition).length>0},1/120)
   takeFish(s,eagle,1/120)
   assert.equal(s.fishCount,0)
   assert.deepEqual([s.vx,s.vy,s.vz],[0,0,28])
 }
 const {s,eagle}=frame()
 s.leaps=[{...leap,x:1.083}]
 takeFish(s,eagle,1/120)
 assert.equal(s.fishCount,0)
})
