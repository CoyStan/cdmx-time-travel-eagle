import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
import {skipCall} from '../src/native/skipping.js'
import {trailing,shedPetals,petal} from '../src/native/flower-skip.js'
import {wingWaves} from '../src/native/downwash.js'
import {highlights} from '../src/native/replay.js'

function approach(fps,press=true){
  const boat={id:19,x:0,y:0,z:0,a:0,angle:0,speed:1.18,size:1,moving:1,kind:1}
  let call=Infinity,tap=Infinity,first
  const result=glide({fps,duration:3.53,start:[0,2.61,30,0,22],instinct:true,layout:(_,city)=>city.boats.push(boat),
    controls(t,pilot){
      const s=pilot.state
      boat.z=boat.speed*t
      if(s.carry&&s.petals.length&&!first)first=s.petals
      if(s.carry&&skipCall(s))call=Math.min(t,call)
      if(press&&tap===Infinity&&t>=call+.184){tap=t;pilot.beat()}
      return {snatch:!s.lastSnatch,stoop:true,soar:t-tap<.082}
    }})
  return {...result,first,call,tap}
}

test('a loaded skip releases wet flowers once and keeps the ordinary forward impulse',()=>{
  for(const fps of [24,30,60,120]){
    const {s,summary,tap,first}=approach(fps)
    const [e]=s.moments.filter(e=>e.kind==='skip')
    assert.ok(e?.precise&&e.torn>tap&&e.torn<tap+.29)
    assert.equal(e.label,'Flower skip')
    assert.equal(e.blossom,s.lastSnatch.id)
    assert.equal(s.carry,null)
    assert.equal(s.loose.length,1)
    assert.equal(s.petals.filter(p=>p.release).length,1)
    const q=s.loose[0]
    assert.ok(q.release&&s.petals.at(-1)===q&&q.at===e.torn)
    assert.ok(first.length===1&&!first[0].release)
    // The request may fall on a returning wing. Include skim drag
    // while the pilot waits, but require the whole 63.5 J/kg stroke.
    assert.ok(e.outgoing-e.incoming>1.5&&Math.abs(e.work-63.5)<.001)
    assert.ok(summary.error<1e-7)
    assert.equal(s.touches+s.wingHits+s.hitCount,0)
    assert.ok(highlights(s.moments,e).includes(e))
    const src=[]
    wingWaves({...s,elapsed:q.at+.035},src,.02)
    assert.ok(src.some(w=>w.foam>.35&&w.amplitude<0))
  }
})

test('a continuous skim can brush petals off but cannot score a skip without a tap',()=>{
  const {s,first}=approach(60,false)
  assert.ok(first.length&&s.petals.length>4)
  assert.ok(s.petals.every(q=>!q.release))
  assert.equal(s.line.counts.skip,undefined)
  assert.ok(s.carry||s.loose[0].at-s.lastSnatch.at>=2.32)
})

test('dry toes, a quay, an old stroke and an interrupted dive cannot tear the wet tie',()=>{
  const e={size:1,at:1,id:5,foot:1}
  const test=(y,change={})=>{
    const s={yaw:1,bank:.05,skim:.7,floor:0,speed:21,vx:0,vy:0,vz:21,elapsed:2,impact:0,petals:[],loose:[],
      carry:e,waterDrive:{request:1.8,start:1.9,spent:7,strength:.8},...change}
    const f={x:2,y,z:-3}
    assert.ok(trailing(s,e,f).y<y+.05)
    shedPetals(s,e,f)
    return s
  }
  for(const s of [test(.33),test(.063,{floor:1.1}),test(.063,{waterRun:true}),test(.063,{impact:.151}),
    test(.063,{waterDrive:{request:.8,start:1.9,spent:25}}),test(.063,{waterDrive:{request:1.8,start:1.9,spent:2}})]){
    assert.ok(s.carry===e&&s.loose.length===0)
  }
  const p=test(.01).loose[0],a={},b={}
  assert.ok(p)
  assert.equal(petal(p,6,1.99,a),false)
  assert.ok(petal(p,6,2.277,a))
  assert.ok(petal(p,6,3.13,b)&&b.y>0&&b.y<.044)
  petal(p,6,2.277,b)
  assert.deepEqual(a,b)
  assert.equal(petal(p,6,4,b),false)
})
