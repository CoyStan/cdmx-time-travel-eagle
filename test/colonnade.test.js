import {test} from 'node:test'
import assert from 'node:assert/strict'
import {traceArcade} from '../src/native/colonnade.js'
import {clearEncounters} from '../src/native/encounters.js'
import {resetLine} from '../src/native/lines.js'
const run=(direction=1,disrupt=null,face=.8)=>{
  const c=Math.cos(face),s=Math.sin(face)
  const h={x:7,y:6,z:67,id:'columns',bays:12,pitch:4.13,c,s,front:3,row:8}
  const fly={elapsed:0,touches:0,wingHits:0,hitCount:0,manual:true,p:{},heldTuck:1,speed:26,vx:26*c*direction,vz:-26*s*direction}
  clearEncounters(fly);resetLine(fly)
  const counts=[]
  for(let j=0;j<293;j++){
    fly.elapsed+=1/120
    const u=direction*(-29+fly.elapsed*26),v=5.66
    Object.assign(fly.p,{x:h.x+c*u+s*v,y:h.y+2,z:h.z-s*u+c*v})
    if(j===120)disrupt?.(fly)
    traceArcade(fly,1/120,[h])
    if(fly.arcade&&fly.arcade.bays!==counts.at(-1))counts.push(fly.arcade.bays)
  }
  return {fly,counts}
}
test('every pillar passes once, in either direction along a rotated colonnade',()=>{
  for(const sign of [1,-1])for(const angle of [0,-1.3,Math.PI/2]){
    const {fly,counts}=run(sign,null,angle)
    assert.equal(fly.lastArcade.hall,'columns')
    assert.equal(fly.lastArcade.bays,12)
    assert.deepEqual(counts,Array.from({length:12},(_,n)=>n))
    assert.ok(Math.abs(fly.lastArcade.elapsed-12*4.13/26)<.009)
    assert.equal(fly.line.counts.arcade,1)
  }
})
test('a departure through the pillars, contact, flying above the roof and letting go all end a run',()=>{
  for(const alter of [s=>s.p.x+=6,s=>s.wingHits++,s=>s.touches++,s=>s.hitCount++,s=>s.p.y+=3,s=>s.heldTuck=0]){
    const {fly}=run(-1,alter)
    assert.ok(!fly.lastArcade)
    assert.ok(!fly.line.total)
  }
})
