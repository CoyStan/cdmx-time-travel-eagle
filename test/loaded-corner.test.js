import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
import {pressWall,readWall,resetWalls} from '../src/native/wall-flight.js'
import {cover} from '../src/native/clearance.js'

// No tuck, skim, focus or brake. The wall is at x = ±9.
function bank(side,action,fps,heading=.55){
  let first,release,off,tapped
  const q=glide({fps,instinct:true,start:[4.6*side,3.94,32,-side*heading,23],duration:1.35,
    layout(g){
      g.cover.block(0,0,0,260,1.6,260)
      g.cover.block(10*side,0,0,2,10,290)
    },
    controls(t,pilot){
      const s=pilot.state
      if(s.wall)first??=t
      if(first!=null&&t-first>.108&&action!=='hold')release??=t
      if(release!=null&&!s.wall)off??=t
      if(action==='kick'&&t-release>.073&&!tapped){pilot.beat();tapped=t}
      return {steer:release==null?side:action==='turn'?-side:0,soar:t-tapped<.081}
    }})
  return {...q,first,release,off}
}
test('a plain held bank stays planted through a long facade run with one scored contact',()=>{
  for(const side of [1,-1])for(const fps of [24,60,120])for(const angle of [.05,.55,1.1]){
    const {s,summary}=bank(side,'hold',fps,angle)
    assert.equal(s.wall?.side,side)
    assert.equal(s.line.counts.wall,1)
    assert.equal(s.hitCount+s.wingHits+s.pushCount,0)
    assert.ok(s.wallMetres>14&&s.speed>17&&summary.error<1e-6)
    const dust=s.moments.filter(e=>e.kind==='scuff')
    assert.ok(dust.length>=9)
    for(const e of dust)assert.ok(Math.abs(e.x*side-9)<1e-5)
  }
})
test('the same bank can unwind, reverse or spend a late beat without a modifier',()=>{
  for(const side of [1,-1])for(const fps of [30,60,120]){
    const free=bank(side,'free',fps),turn=bank(side,'turn',fps),kick=bank(side,'kick',fps)
    for(const {s,release,off,summary} of [free,turn,kick]){
      assert.ok(off>release&&off-release<=1/fps+1e-8)
      assert.equal(s.hitCount+s.wingHits,0)
      assert.ok(summary.error<1e-6)
    }
    assert.equal(free.s.pushCount+turn.s.pushCount,0)
    assert.ok(side*turn.s.vx<side*free.s.vx-8)
    assert.equal(kick.s.pushCount,1)
    assert.equal(kick.s.lastPush.side,side)
    assert.ok(kick.s.lastPush.after>kick.s.lastPush.before+5)
  }
})

const dt=1/120
function wrist(x=0){
  const s={p:{x,y:3,z:0},vx:2,vy:0,vz:-22,dx:2*dt,dy:0,dz:-22*dt,
    elapsed:2,manual:true,speed:22,bankRate:0,bank:0,impact:0,
    brakingWork:0,work:0,heldTuck:1,hitCount:0,wingHits:0,touches:0,
    checkLeft:0,checkRight:0,moments:[],sequence:0}
  resetWalls(s)
  return s
}
test('a projecting post cannot push the bird off an untouched wall several metres ahead',()=>{
  const space=cover()
  const wall=space.block(2.34,0,0,2,8,48)
  const post=space.post(.83,0,-2.1,.253,7)
  const s=wrist(),input={tuck:true,steer:1}
  readWall(s,dt,input,1.6,[wall,post])
  assert.equal(s.wallAim?.solid,wall)
  const free=[s.vx,s.vz,s.dx,s.dz]
  pressWall(s,dt,input,[])
  assert.deepEqual([s.vx,s.vz,s.dx,s.dz],free)
  assert.equal(s.wall,null)
  assert.equal(s.brakingWork+s.work,0)
})
test('a queued return reaches a real trailing edge but not a vanished face or the far side of a door',()=>{
  function edge(first,end,skin,closing){
    const s=wrist()
    s.vx=closing;s.dx=s.vx*dt
    s.lastPush={at:1.47,side:-1,hits:0,nx:1,nz:0,chain:1,momentum:1}
    s.wallTap=2.24;s.pushSide=1
    s.wallAim={side:1,nx:-1,nz:0,tx:0,tz:-1,eta:.01,first,end,skin,clear:skin,
      solid:{lo:1,hi:8},closing,across:4.5}
    pressWall(s,dt,{steer:0},[])
    return s
  }
  for(const end of [.1,-.011,-.24]){
    const s=edge(-3,end,.895,21)
    assert.equal(s.pushCount,1)
    assert.equal(s.rebounds,2)
    assert.ok(s.vx<0)
    const mark=s.moments.find(q=>q.kind==='scuff')
    assert.ok(Math.abs(mark.z+Math.min(0,end))<1e-6)
  }
  for(const miss of [edge(-3,-.6,.56,21),edge(-3,-.32,1.08,21),edge(.43,4,.52,7)]){
    assert.equal(miss.pushCount+miss.brakingWork+miss.work,0)
    assert.equal(miss.wall,null)
  }
})

test('an open low hand reaches the quay over the water, a folded hand takes the close line',()=>{
  for(const side of [-1,1]){
    const run=tuck=>glide({instinct:true,start:[side*4,.36,32,0,23],duration:1.59,
      layout(g){g.cover.block(side*10,0,0,2,1.82,145)},
      controls:{steer:side,stoop:true,tuck}})
    const open=run(false),narrow=run(true)
    assert.ok(open.s.wallMetres>12&&open.s.line.counts.wall===1)
    assert.ok(open.s.wallPalm.skin>.891&&open.s.wallPalm.skin<.93)
    assert.ok(side*(narrow.s.p.x-open.s.p.x)>.12)
    for(const {s,summary} of [open,narrow]){
      assert.equal(s.hitCount+s.wingHits,0)
      assert.ok(summary.error<1e-6)
    }
  }
})

test('a late bank can brush the finite leading edge, and neutral hands still fly straight',()=>{
  function corner(first,d,steer){
    const s=wrist()
    s.vx=17;s.vz=-9;s.dx=s.vx*dt;s.dz=s.vz*dt
    const space=cover()
    const a=space.block(d+1,0,-first-2,2,7,4)
    // The far wall is the best forecast, but the nearer return is
    // the only thing the leading edge can reach.
    const far=space.block(3.4,0,-2.72,2,7,4)
    readWall(s,dt,{steer,tuck:true},1.6,[far,a])
    pressWall(s,dt,{steer,tuck:true},[])
    return s
  }
  const a=corner(.39,.511,1)
  assert.equal(a.wall?.side,1)
  assert.ok(a.vx<=0&&a.vz< -15)
  const dust=a.moments.find(e=>e.kind==='scuff')
  assert.ok(Math.abs(dust.x-.511)<1e-6&&Math.abs(dust.z+.39)<1e-6)
  for(const b of [corner(.39,.511,0),corner(.51,.511,1),corner(.415,.974,1)]){
    assert.equal(b.wall,null)
    assert.deepEqual([b.vx,b.vz,b.work,b.brakingWork],[17,-9,0,0])
  }
})

test('a bank regains its free turn as the loaded wrist clears a real end within one force step',()=>{
  function run(part){
    const s=wrist()
    s.wall=s.lastPress={at:1.9,nx:-1,nz:0,side:1,last:2,open:true,metres:1,hits:0,awarded:false}
    s.wallAim={side:1,nx:-1,nz:0,tx:0,tz:-1,eta:0,first:-4,end:-.115-part*s.dz,skin:.723,clear:.723,
      solid:{lo:1,hi:8},closing:2}
    const initial=.5*(s.vx*s.vx+s.vz*s.vz)
    pressWall(s,dt,{steer:1},[])
    assert.ok(Math.abs(initial-(s.brakingWork+.5*(s.vx*s.vx+s.vz*s.vz)))<1e-8)
    return s
  }
  for(const u of [.02,.23,.5,.87,.99,1,1.6]){
    const s=run(u)
    assert.ok(Math.abs(s.vx-2*(1-Math.min(1,u)))<1e-5)
    assert.ok(Math.abs(s.wallMetres+s.vz*dt*Math.min(1,u))<1e-5)
  }
  assert.equal(run(-.06).wall,null)
})

test('a held bank keeps its first reach before the wrist draws in at a corner',()=>{
  const space=cover()
  const slab=space.block(1.909,0,0,2,8,30)
  const input={steer:1,tuck:true}
  function touching(age){
    const s=wrist()
    s.handSide=1
    s.handAt=s.elapsed-age
    s.vx=4.1;s.dx=dt*s.vx
    readWall(s,dt,input,1.6,[slab])
    pressWall(s,dt,input,[])
    return !!s.wall
  }
  assert.equal(touching(.3),true)
  assert.equal(touching(.345),false)
})
