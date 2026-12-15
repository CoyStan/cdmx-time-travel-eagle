import {test} from 'node:test'
import assert from 'node:assert/strict'
import {focusClock,frameDelta} from '../src/native/focus.js'
import {glance} from '../src/native/glance.js'
import {V3,Camera,smooth} from '../src/native/math.js'
import {heights} from '../src/flight.js'

test('A repeated display cadence reaches identical physics ticks later in a long session',()=>{
  for(const hz of [24,25,30,48,50,60,72,90,100,120,144,180,240]){
    for(let start of [0,641.641,16432.65,6e6,8.64e7]){
      for(let i=0;i<100;i++){
        const now=start+1000/hz
        assert.equal(frameDelta(now-start),1/hz)
        start=now
      }
    }
  }
  for(const ms of [0,3.756,1000/60+.00001,1000/60-.00001,33.22,66.618])
    assert.equal(frameDelta(ms),ms*.001)
  assert.equal(frameDelta(-1),0)
  assert.equal(frameDelta(100),.068)
})

test('Focus changes the time available to steer without shortening a race',()=>{
  const results=[]
  for(const hz of [30,60,120,240]){
    const clock=focusClock()
    let wall=0,played=0
    for(const held of [false,true,false]){
      for(let i=0;i<hz;i++){
        const dt=1/hz
        wall+=dt
        const flight=clock.tick(dt,held)
        assert.ok(flight>=dt*.25-1e-8&&flight<=dt+1e-8)
        played+=flight
        assert.ok(Math.abs(wall-played-clock.delay)<1e-10)
        if(held&&i/hz>.12)assert.ok(clock.speed<.27)
        if(!held&&i/hz>.26)assert.ok(clock.speed>.98)
      }
      results.push(played)
    }
    clock.clear()
    assert.equal(clock.speed,1)
    assert.ok(clock.delay>.75)
    clock.restart()
    assert.equal(clock.delay,0)
  }
  for(const [i,t] of results.entries())assert.ok(Math.abs(t-results[i%3])<1e-7)
})

function gaze(){
  const camera=new Camera(),eagle={root:{visible:false}},city={bridges:[],boats:[]}
  const ground=heights(),life={near:[]},pilot={world:{ray:()=>1}}
  const view={count:0,resetHistory(){this.count++}}
  const p=new V3(2,.46,16)
  const s={p,speed:23,elapsed:2.2,vx:0,vy:0,vz:-23,glide:0,yaw:0,bank:0}
  camera.position.set(2,1.4,20)
  camera.rotation.set(.2,.1,.04)
  camera.fov=48.35
  function person(id){
    const a={id,drawX:2,drawZ:18,width:1,size:1,job:0,y:1.6}
    a.response={noted:id,side:1,at:2,down:.27,rate:1,a:0}
    s.lastTouch={at:2,id,actor:id}
    s.responders??=new Set()
    s.responders.add(a)
    life.near.push(a)
    return a
  }
  const lens=glance({camera,eagle,city,ground,pilot,view,life})
  return {lens,camera,eagle,view,s,world:pilot.world,person}
}

test('Look back follows a rolling rail through the spill, then yields to steering or an approaching wall',()=>{
  for(const exit of ['steer','wall','water','released']){
    const {lens,camera,eagle,s,world}=gaze()
    const pos=camera.position.clone(),rot=camera.rotation.clone()
    const event=s.lastHull={at:2,flip:true}
    s.lastHit={at:2}
    const b={hull:event,x:2,z:17,a:1.35}
    s.hulls=new Set([b])
    for(let i=0;i<46;i++){
      b.x+=.007;s.elapsed+=1/60
      lens.apply(s,1/60,true,false)
      assert.equal(lens.mode,'watch')
      assert.ok(camera.position.distanceTo(s.p)>3.73&&eagle.root.visible)
      const forward=camera.getWorldDirection()
      const reach=(.563-camera.position.y)/forward.y
      assert.ok(Math.abs(camera.position.x+forward.x*reach-b.x)<.00001)
      assert.ok(Math.abs(camera.position.z+forward.z*reach-b.z)<.00001)
      lens.restore()
      assert.deepEqual(camera.position,pos)
      assert.deepEqual(camera.rotation,rot)
    }
    if(exit==='wall')world.ray=()=>.61
    if(exit==='water')s.waterRun={}
    lens.apply(s,1/60,exit!=='released',exit==='steer')
    assert.equal(lens.mode,'')
  }
})

test('Live look follows the first shattering vase as individual petals come loose',()=>{
  const {lens,camera,s,person}=gaze()
  const p=person(24)
  const vase={at:2.1,kind:'shatter',site:9,x:3,y:2.3,z:19,vx:0,vz:-21,count:36,shards:32,force:.9}
  const petal={...vase,x:4.2,at:2.17,kind:'pluck',count:1,shards:0}
  s.lastGoods=petal;s.moments=[vase,petal]
  const v=camera.position.clone()
  for(let j=0;j<14;j++){
    s.elapsed+=1/60
    lens.apply(s,1/60,true,false)
    assert.equal(lens.mode,'watch')
    const forward=camera.getWorldDirection()
    const drop=smooth(.127,.736,s.elapsed-vase.at)
    const reach=(vase.y+.063-.251*drop-camera.position.y)/forward.y
    assert.ok(Math.abs(camera.position.x+forward.x*reach-vase.x)<.0001)
    assert.ok(Math.abs(camera.position.z+forward.z*reach-(vase.z+.023*vase.vz*drop))<.0001)
    lens.restore()
    assert.deepEqual(camera.position,v)
    p.response=null
  }
  s.elapsed=5.3
  lens.apply(s,1/60,true,false)
  assert.equal(lens.mode,'')
})

test('The rear view uses the opposite side of the eagle and leaves the steering lens intact',()=>{
  const {lens,camera,eagle,s,view}=gaze()
  const origin=camera.position.clone(),rotation=camera.rotation.clone()
  for(let i=0;i<37;i++){
    const old=lens.apply(s,1/60,true,false)
    assert.deepEqual(old,origin)
    assert.equal(lens.mode,'rear')
    assert.ok(camera.position.z<s.p.z)
    assert.ok(camera.getWorldDirection().z>.9)
    assert.ok(eagle.root.visible)
    lens.restore()
    assert.deepEqual(camera.position,origin)
    assert.deepEqual(camera.rotation,rotation)
    assert.equal(camera.fov,48.35)
    assert.ok(!eagle.root.visible)
  }
  lens.apply(s,1/60,false,false)
  assert.equal(lens.mode,'')
  assert.equal(view.count,2)
})

test('A held look stays on one person and immediately yields to the stick, hard cover or recovery',()=>{
  for(const exit of ['steer','wall','recovery']){
    const {lens,camera,person,world,s,view}=gaze()
    const a=person(1)
    lens.apply(s,1/60,true,false)
    assert.equal(lens.mode,'watch')
    const eye=camera.position.clone()
    lens.restore()
    const b=person(2)
    b.drawX+=12
    lens.apply(s,1/60,true,false)
    assert.equal(lens.mode,'watch')
    assert.equal(camera.position.distanceTo(eye),0)
    lens.restore()
    if(exit==='wall')world.ray=()=>.49
    if(exit==='recovery')a.response=null
    lens.apply(s,1/60,true,exit==='steer')
    assert.equal(lens.mode,'')
    world.ray=()=>1
    lens.apply(s,1/60,true,false)
    assert.equal(lens.mode,'')
    assert.equal(view.count,2)
  }
})
