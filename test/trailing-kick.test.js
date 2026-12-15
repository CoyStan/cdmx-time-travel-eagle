import test from 'node:test'
import assert from 'node:assert/strict'
import {cover} from '../src/native/clearance.js'
import {pressWall,readWall,resetWalls,wallTap} from '../src/native/wall-flight.js'

// The shoulder has just passed the end of a facade. At 15 m/s each
// 120 Hz force interval puts another 125 mm behind the breast.
function afterCorner({side=1,gap=.896,behind=.14,held=gap,age=.031,dy=0,hit=0,tap=true}={}){
  const dt=1/120
  const s={p:{x:0,y:3,z:0},manual:true,speed:15,elapsed:2,impact:0,bank:0,bankRate:0,
    vx:0,vy:0,vz:-15,dx:0,dy:0,dz:-15*dt,work:0,brakingWork:0,heldTuck:1,
    hitCount:hit,wingHits:0,touches:0,checkLeft:0,checkRight:0,moments:[],sequence:0}
  resetWalls(s)
  s.wallPalm={side,nx:-side,nz:0,at:2-age,x:0,z:age*15,skin:held,lo:0,hi:7,reach:.994}
  s.lastPress={side,nx:-side,nz:0,at:1.83,last:2-age,metres:1.53,hits:0}
  const face=cover().block(side*(gap+1),dy,3+behind,2,7,6)
  const input={steer:-side,tuck:true}
  if(tap)wallTap(s)
  readWall(s,dt,input,0,[face])
  pressWall(s,dt,input,[])
  return s
}

test('the last primary can finish a late kick off a real outside corner',()=>{
  for(const side of [-1,1])for(const behind of [.062,.14,.28,.38]){
    const s=afterCorner({side,behind})
    assert.equal(s.pushCount,1)
    assert.ok(s.vx*side<0&&s.lastPush.after>20)
    const mark=s.moments.find(q=>q.kind==='scuff')
    assert.ok(Math.abs(mark.z-behind)<1e-6&&Math.abs(mark.x-side*.896)<1e-6)
    assert.ok(!wallTap(s))
  }
})

test('trailing feather cannot kick from empty air or an unrelated plane',()=>{
  for(const side of [1,-1])for(const miss of [
    {tap:false},{behind:.4},{gap:.954,behind:.36},{held:.64},{age:.18},{dy:4},{hit:1}
  ]){
    const s=afterCorner({side,...miss})
    assert.equal(s.pushCount,0)
    assert.deepEqual([s.vx,s.vz,s.work,s.brakingWork],[0,-15,0,0])
  }
})
