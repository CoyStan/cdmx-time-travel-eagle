import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'

// Two stones meet at a 20.6 degree bend. The short one at the
// joint projects into the water by roughly one claw length.
function quay(g,side,lip,stone){
 const h=1.32,k='quay'
 const a=-.36*side,c=Math.cos(a),d=Math.sin(a)
 g.cover.block(9.5*side,0,lip+18,1,h,36,0,k)
 g.cover.block((9+.5*c)*side-16*d,0,lip-.5*side*d-16*c,1,h,32,a,k)
 if(stone)g.cover.block(8.997*side,0,lip+.1,.105,h,.192,.71*side,k)
}

function pass(fps,side,move,lip=null,stone=true,high=false){
 let beat,stroke
 const {s,summary}=glide({instinct:true,start:[4.5*side,high?4.82:1,14,-.38*side,20],fps,duration:1.24,
   layout(g){
     if(lip!=null)quay(g,side,lip,stone)
     else g.cover.block(10*side,0,0,2,high?11:1.32,144,0,high?'wall':'quay')
   },
   controls(t,pilot){
     const s=pilot.state
     if(!beat&&s.slide?.metres>1.36){
       beat=t
       if(move!=='off')pilot.beat()
     }
     if(!stroke&&s.lastPush)stroke={out:-s.vx*side,run:-s.vz,nz:s.lastPush.nz}
     const k=beat?t-beat:-1
     const steer=!beat?side:move==='out'?-side:move==='neutral'||move==='off'?0:k<.08?side:0
     return {steer,tuck:move==='tuck'&&k>=0,soar:beat&&k<.05&&move!=='off'}
   }})
 assert.ok(beat&&summary.error<1e-6)
 assert.equal(s.hitCount+s.wingHits+s.touches,0)
 assert.equal(s.footKicks,move==='off'?0:1)
 assert.equal(s.pushCount,s.footKicks)
 return stroke
}

test('steering the low kick selects a sprint, a crossing or a cutback',()=>{
 for(const fps of [30,60,90,120])for(const side of [-1,1]){
   const jab=pass(fps,side,'jab')
   const tuck=pass(fps,side,'tuck')
   const across=pass(fps,side,'neutral')
   const hard=pass(fps,side,'out')
   assert.ok(jab.out>.8&&jab.out<1.1&&jab.run>23)
   assert.ok(tuck.out>8&&tuck.out<across.out&&across.out<hard.out)
   assert.ok(hard.out>16&&hard.run>15)
   assert.ok(pass(fps,side,'jab',null,false,true).out>4)
   assert.equal(pass(fps,side,'off'),undefined)
 }
})

test('the last step follows a real slanted joint without throwing the bird across the canal',()=>{
 for(const fps of [30,60,90,120])for(const side of [-1,1])for(const stone of [true,false]){
   const before=pass(fps,side,'jab',5.71,stone)
   const after=pass(fps,side,'jab',6.7,stone)
   assert.ok(Math.abs(before.nz)<1e-6&&after.nz<-.34)
   assert.ok(Math.abs(before.out-after.out)<.14)
   assert.ok(Math.abs(before.run-after.run)<.17)
 }
})
