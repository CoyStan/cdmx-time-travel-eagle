import test from 'node:test'
import assert from 'node:assert/strict'
import {launchPieces,piecePose,flotsam} from '../src/native/flotsam.js'
import {dot} from '../src/native/pieces.js'
import {canBreak,lostHull} from '../src/native/wreck.js'
import {clearEncounters} from '../src/native/encounters.js'
import {glide} from '../scripts/glide.mjs'
const event={at:2,x:1,y:.38,z:-2,cx:2,cz:1,heading:.3,craft:1,size:1.15,color:0x906020,length:6,deck:.5,
  vx:2,vy:0,vz:22,speed:22,seed:51,force:.96,cruise:1.2,model:'boat'}
const groups=['wood','load','chip'].map((kind,i)=>({kind,centre:[.16*i,.23+i*.1,-.97*i],span:[.5,.27,1.2]}))
test('only a fast, direct hit on a hull breaks it',()=>{
 const o={kind:'boat',craft:{id:0}}
 assert.ok(canBreak(o,20,23,.05,.13))
 for(const q of [[9,9,0,.1],[14,30,0,.1],[22,23,.97,.18],[22,23,0,-.43]])assert.ok(!canBreak(o,...q))
 for(const kind of ['canal','person','pole','cargo'])assert.ok(!canBreak({...o,kind},20,23,0,.1))
})
test('a committed skim breaks once, loses momentum, throws the crew and restores the fleet on retry',()=>{
 for(const fps of [30,60,120]){
   const craft={id:0,x:0,z:0,a:0,size:1,kind:0,speed:0,moving:0}
   const {s}=glide({instinct:true,fps,duration:2.1,start:[0,.53,29,0,23],layout(g,c){c.boats.push(craft)},controls(){return {stoop:true}}})
   const events=s.moments.filter(e=>e.kind==='wreck')
   assert.equal(events.length,1)
   assert.equal(s.hitCount,1)
   assert.equal(s.lastHit.grade,'wreck')
   assert.equal(s.line.counts.split,1)
   assert.equal(s.wrecks.size,1)
   assert.equal(lostHull(s,craft),events[0])
   assert.equal(craft.wreck,events[0])
   assert.ok(s.moments.some(e=>e.kind==='capsize'))
   assert.ok(s.speed>13&&s.p.z< -7)
   assert.ok(!canBreak({kind:'boat',craft},20,23,0,.1))
   clearEncounters(s)
   assert.equal(s.wrecks.size,0)
   assert.equal(craft.wreck,null)
   assert.equal(lostHull(s,craft),null)
 }
})
test('split geometry starts joined, then separates, splashes down and replays at the same pose',()=>{
 const bodies=launchPieces(event,groups),a=new Float32Array(20),b=new Float32Array(20)
 for(const p of bodies){
   piecePose(a,0,p,0)
   if(!p.chip){
     assert.ok(Math.abs(a[3]-event.cx)<1e-5&&Math.abs(a[7])<1e-5&&Math.abs(a[11]-event.cz)<1e-5)
     assert.ok(Math.abs(a[0]-Math.cos(event.heading)*event.size)<1e-5)
   }
   const positions=[]
   for(const t of [.29,p.water,p.water+.37,p.life+.01]) {
     piecePose(a,0,p,t)
     assert.ok(Array.from(a).every(Number.isFinite))
     positions.push([a[3]+dot(a,0,p.x,p.y,p.z),a[7]+dot(a,4,p.x,p.y,p.z),a[11]+dot(a,8,p.x,p.y,p.z)])
   }
   assert.ok(positions[0][1]>.2&&Math.abs(positions[1][1])<1e-5&&Math.abs(positions[2][1])<.27)
   assert.equal(a[12],-1)
   piecePose(a,0,p,.29)
   piecePose(b,0,launchPieces(event,groups)[bodies.indexOf(p)],.29)
   assert.deepEqual(a,b)
 }
})
test('one batch per visible wreck, paired motion poses, bounded even if six boats overlap',()=>{
 let n=0
 const values=new Float32Array(120*5)
 const draw=flotsam({pack:{brokenFleet:{boat:{tag:'wreck',groups}}},reserve(){},
   place(){return n++},fragments(owner,m){assert.equal(m,6);return {values,start:6*owner}}})
 const wrecks=new Map(Array.from({length:6},(_,id)=>[id,{...event,craft:id}]))
 const view={position:{x:0,y:1,z:0}}
 for(const elapsed of [1.99,2.15,10.2]){
   n=0;draw({elapsed,wrecks},view)
   assert.equal(n,elapsed===2.15?5:0)
 }
 for(let k=0;k<values.length;k+=20)assert.equal(values[k+12],1)
})
