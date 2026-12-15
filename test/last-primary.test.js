import assert from 'node:assert/strict'
import test from 'node:test'
import {saveLine,resumeLine} from '../src/native/saved-line.js'
import {cover} from '../src/native/clearance.js'
import {pressWall,readWall,resetWalls,wallTap,plantedTip} from '../src/native/wall-flight.js'

test('one trailing finger can still be loaded on the edge of a recessed course for one sample',()=>{
  for(const side of [-1,1]){
    const o=cover().block(1.78*side,0,3,2,8,6)
    const last={side,x:0,z:.15,nx:-side,nz:0,skin:.78,at:1.992,lo:0,hi:8}
    const current={...last,skin:.85,z:-.03,at:2}
    const s={wallPalm:current,lastPalm:last,elapsed:2,wall:{side},carveSide:side*.8,vx:0,vz:-21}
    const tip={x:.758*side,y:3,z:.181}
    const touch=(q={},a=o,b=tip)=>plantedTip({...s,...q},a,side,b)
    assert.equal(touch(),true)
    for(const change of [{lastPalm:null},{wall:null},{wall:{side:-side}},{elapsed:2.008},
      ...[{nx:-side*.93},{side:-side},{at:1.975},{at:2.001},{at:2},{z:1.05},{skin:.73}].map(k=>({lastPalm:{...last,...k}}))]){
      assert.equal(touch(change),false,JSON.stringify(change))
    }
    assert.equal(touch({},o,{...tip,x:side*.68}),false)
    assert.equal(touch({},{...o,x:side*1.715}),false)
    const saved=saveLine(s)
    const next={elapsed:0}
    resumeLine(next,saved)
    assert.ok(plantedTip(next,o,side,tip))
    assert.notEqual(saved.lastPalm,next.lastPalm)
    assert.equal(saveLine({...s,elapsed:2.008}).lastPalm,undefined)
    assert.equal(saveLine({...s,wall:null}).lastPalm,undefined)
    resetWalls(s)
    assert.equal(s.lastPalm,null)
  }
})

test('a stacked panel can carry a rising wrist only on the same face and adjoining height',()=>{
  for(const side of [-1,1]){
    const old={side,x:0,z:.15,nx:-side,nz:0,skin:.78,at:2,lo:0,hi:3}
    const tip={x:.745*side,y:3.24,z:.181}
    const s={wallPalm:old,wall:{side},elapsed:2,carveSide:side*.71,vx:0,vz:-20}
    const o=cover().block(1.78*side,3,0,2,3,5)
    assert.equal(plantedTip(s,o,side,tip),true)
    assert.equal(plantedTip({...s,wall:null},o,side,tip),false)
    for(const change of [{lo:3.14},{hi:3.6},{w:1,d:1},{x:1.83*side},{kind:'rail'},{round:true}]){
      assert.equal(plantedTip(s,{...o,...change},side,tip),false,JSON.stringify(change))
    }
  }
})

// At 20 m/s the open hand can meet the recessed wall just under six
// metres ahead during a kick. There is no reason to push against a
// cross street, an unconnected roof, or a wall beyond that reach.
function stroke(side,steer,{z=-6,offset=2.7,type='wall',lo=0,deep=1,tap=true}={}){
  const dt=1/120
  const s={p:{x:0,y:3,z:0},manual:true,speed:20,elapsed:2,impact:0,bank:0,bankRate:0,
    vx:0,vy:0,vz:-20,dx:0,dy:0,dz:-20*dt,work:0,brakingWork:0,heldTuck:1,
    hitCount:0,wingHits:0,touches:0,checkLeft:0,checkRight:0,moments:[],sequence:0}
  resetWalls(s)
  s.wallPalm={side,nx:-side,nz:0,at:1.994,x:0,z:.12,skin:.715,lo:0,hi:7,reach:.994}
  s.lastPress={side,nx:-side,nz:0,at:1.9,last:1.994,metres:1.71,hits:0}
  const g=cover()
  const face=g.block(side*1.715,0,0,2,7,30)
  const other=g.block(-side*(offset+1),lo,z,2,7,deep)
  other.kind=type
  if(tap)assert.ok(wallTap(s))
  const input={steer,tuck:true}
  readWall(s,dt,input,0,[face,other])
  pressWall(s,dt,input,[])
  return s
}
test('only a deliberate outside kick can meet the opposite wall with the leading primary',()=>{
  for(const side of [-1,1]){
    const a=stroke(side,-side),b=stroke(side,-side,{z:-8})
    assert.equal(a.pushCount,1)
    assert.ok(a.lastPush.bracing)
    assert.ok(-side*a.vx>0&&-side*a.vx< -side*b.vx-.9)
    assert.ok(Math.abs(a.lastPush.after-b.lastPush.after)<.001)
    assert.ok(Math.abs(a.work-b.work)<.001)
    for(const change of [{lo:6},{z:-9},{type:'rail'}]){
      const c=stroke(side,-side,change)
      assert.deepEqual([c.vx,c.vz,c.work],[b.vx,b.vz,b.work])
    }
    for(const steer of [0,side]){
      const a=stroke(side,steer),b=stroke(side,steer,{z:-8})
      assert.deepEqual([a.vx,a.vz,a.work],[b.vx,b.vz,b.work])
    }
    const free=stroke(side,-side,{tap:false})
    assert.deepEqual([free.vx,free.vz,free.work],[0,-20,0])
  }
})
