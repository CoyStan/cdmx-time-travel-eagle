import assert from 'node:assert/strict'
import test from 'node:test'
import {readWall,resetWalls,pressWall} from '../src/native/wall-flight.js'
import {cover} from '../src/native/clearance.js'

// Mirror a turn already pointed away from a wall while the velocity
// still carries the breast into it. No camera, city or lesson state.
function commit({side=1,tangent=.584,gap=.837,age=.278,steer=-side,tuck=true,
  vertical=0,brake=false,end=32,speed=17,palm}={}){
  const dt=1/120,wall=cover().block(2*side,0,-end+32,2,9,64)
  const vx=speed*side*Math.sqrt(1-tangent**2),vz=-speed*tangent
  const s={p:{x:side*(1-gap),y:3.14,z:0},vx,vy:0,vz,dx:vx*dt,dy:0,dz:vz*dt,
    elapsed:2,manual:true,speed,bankRate:0,bank:-side*.78,impact:0,
    brakingWork:0,work:0,heldTuck:+tuck,hitCount:0,wingHits:0,touches:0,
    checkLeft:0,checkRight:0,moments:[],sequence:0}
  resetWalls(s)
  s.handSide=steer;s.handAt=s.elapsed-age
  if(palm)s.wallPalm={side,nx:-side*.93,nz:-.36756,skin:.592,reach:.97,x:s.p.x,z:s.p.z,
    at:s.elapsed-.043,...palm}
  const input={tuck,steer,brake,vertical}
  readWall(s,dt,input,1.6,[wall])
  const before=[s.vx,s.vy,s.vz,s.dx,s.dz]
  const reach=s.wallAim?.reach
  pressWall(s,dt,input,[])
  const loss=.5*(speed**2-s.vx*s.vx-s.vz*s.vz)
  assert.ok(Math.abs(loss-s.brakingWork)<1e-7)
  assert.equal(s.work,0)
  if(!s.wall)assert.deepEqual([s.vx,s.vy,s.vz,s.dx,s.dz],before)
  return {s,reach,wall,input,dt}
}
test('a small improvement in angle cannot cancel the outside catch at 55 percent tangent speed',()=>{
  for(const side of [-1,1])for(const tuck of [true,false]){
    let previous=.892
    for(const tangent of [.51,.535,.549,.55,.551,.569,.58,.61,.635,.646]){
      const {s,reach}=commit({tangent,side,tuck})
      assert.equal(s.wall?.side,side,tangent)
      assert.ok(Math.abs(s.vx)<.01&&s.vz< -14)
      assert.ok(reach<=previous+1e-6&&reach>=previous-.04)
      previous=reach
    }
  }
})
test('the turn needs an actual late bank, a visible face and a wrist within reach',()=>{
  for(const side of [-1,1]){
    for(const q of [{steer:0},{age:.43},{brake:true},{vertical:1},{gap:1.15},{tangent:.93},{end:-1},{speed:9}]){
      const {s}=commit({side,...q})
      assert.equal(s.wall,null,JSON.stringify(q))
      assert.equal(s.wallMetres,0)
    }
  }
})

test('a supported elbow can follow a shallow bend under the hand on a reversal',()=>{
  for(const side of [-1,1]){
    const probe=palm=>commit({side,palm,tangent:.932,gap:.581,age:.113}).s
    const s=probe({})
    assert.equal(s.wall?.side,side)
    assert.ok(s.vz< -16&&s.wallMetres>.11)
    for(const bad of [null,{at:1.75},{side:-side},{nx:-side,nz:0},{skin:1.25}])
      assert.equal(probe(bad).wall,null)
  }
})

test('the outward reach on a reversal is measured from the loaded wrist and is bounded',()=>{
  for(const side of [-1,1]){
    const fresh=commit({side,age:.379,palm:{at:1.721}})
    assert.equal(fresh.s.wall?.side,side)
    assert.equal(commit({side,age:.379}).s.wall,null)
    assert.equal(commit({side,age:.53,palm:{at:1.911}}).s.wall,null)
    assert.equal(commit({side,age:.38,palm:{at:1.57}}).s.wall,null)
  }
})

test('the shoulder takes over from the leading edge on the next step, only on that actual corner',()=>{
  for(const side of [-1,1])for(const support of ['same','none','next']){
    const {s,wall,input,dt}=commit({side,age:.19,tangent:.465,end:64.283,gap:.906})
    const start=s.wall
    assert.equal(start?.side,side)
    assert.ok(s.wallAim.corner)
    const before=s.wallMetres
    s.elapsed+=dt;s.p.x+=s.dx;s.p.z+=s.dz
    s.dx=dt*s.vx;s.dz=dt*s.vz
    const list=support==='same'?[wall]:support==='none'?[]:[{...wall}]
    readWall(s,dt,input,1.6,list)
    pressWall(s,dt,input,[])
    if(support==='same'){
      assert.equal(s.wall,start)
      assert.ok(s.wallMetres>before+.09)
    }else{
      assert.equal(s.wall,null)
      assert.equal(s.wallMetres,before)
    }
  }
})
