import test from 'node:test'
import assert from 'node:assert/strict'
import {cover,intersect} from '../src/native/clearance.js'
import {drivePanel,hemAngle,washline,hangPanel,catchCloth} from '../src/native/washline.js'
import {fanCloth,throughPanel,panelPose} from '../src/native/cloth-air.js'

function setup(kind=0){
  const shapes=cover()
  const o=shapes.block(0,2,0,1.4,1.54,.084,0,'cloth')
  hangPanel(o,2,kind)
  const jet={x:.46,y:3.62,z:.32,dx:0,dz:-.03,u:1,v:0,side:1,load:.91}
  const s={panels:[],elapsed:1,beats:2,moments:[],vx:0,vy:0,vz:-15}
  return {o,s,jet,shapes}
}

test('a downstroke twists a free edge after the air arrives, a blocking eave takes the load instead',()=>{
  const {o,s,jet,shapes}=setup()
  const wall=shapes.block(0,1,.18,2,4,.069,0,'wall')
  fanCloth(s,jet,[o,wall])
  assert.equal(s.panels.length,0)
  fanCloth(s,jet,[o])
  assert.equal(s.panels.length,1)
  const q=s.panels[0]
  assert.ok(q.air&&q.at>s.elapsed&&q.pitch<0)
  assert.equal(hemAngle(q,s.elapsed,1),0)
  const tip=hemAngle(q,q.at+.12,1)
  assert.ok(tip<-.25&&tip<hemAngle(q,q.at+.12,-1))
  assert.deepEqual(s.moments,[])
  const reed=setup(2)
  fanCloth(reed.s,jet,[reed.o])
  assert.ok(hemAngle(reed.s.panels[0],q.at+.12,1)>tip*.6)
  assert.equal(hemAngle(q,q.at+2.44,1),0)
})

test('a pressure front strikes one panel once, and a physical catch carries its existing twist into the new motion',()=>{
  const {o,s,jet}=setup()
  fanCloth(s,{...jet,load:.52},[o])
  const pending=s.panels
  assert.ok(pending.length===1)
  s.elapsed+=.01
  fanCloth(s,jet,[o])
  assert.equal(s.panels.length,1)
  const hit=s.panels[0]
  assert.ok(hit.force>pending[0].force&&hit.at<=pending[0].at)
  s.elapsed=hit.at+.12
  fanCloth(s,{...jet,load:1.1},[o])
  assert.equal(s.panels[0],hit)
  const caught=catchCloth(s,o,1,.41,2.4,0)
  drivePanel(s,caught)
  for(const side of [-1,1])assert.equal(hemAngle(caught,s.elapsed,side),hemAngle(hit,s.elapsed,side))
  const data=new Float32Array(160),dirty=new Set(),stage=washline()
  const read=t=>{
    stage(data,dirty,{...s,elapsed:t},1/60)
    return [...data.slice(56,60)]
  }
  const time=hit.at+.08,motion=read(time)
  assert.notEqual(motion[0],16)
  read(s.elapsed+.21)
  assert.deepEqual(read(time),motion)
  read(.8)
  assert.equal(data.some(Boolean),false)
  assert.deepEqual(read(time),motion)
})

test('an opening beneath a lifted hem is clear and a glancing tip can catch its displaced surface',()=>{
  const {s,o}=setup()
  const natural=structuredClone(o)
  drivePanel(s,{...o.rack,at:s.elapsed,pitch:1.15,roll:0})
  s.elapsed+=.13
  const pose=panelPose(s,o)
  assert.ok(pose.left>.96)
  const under=[0,2.22,-.26,0,0,.52,.04,.04]
  assert.ok(intersect({at:1},o,...under))
  assert.ok(!throughPanel({at:1},o,pose,...under))
  const y=o.hi-1.22*Math.cos(pose.left)
  const z=1.22*Math.sin(pose.left)
  const tap=[0,y,z-.25,0,0,.5,.04,.04]
  assert.ok(!intersect({at:1},o,...tap))
  const h={at:1}
  assert.ok(throughPanel(h,o,pose,...tap))
  assert.ok(h.clothY>2.2&&h.clothY<2.6)
  assert.deepEqual(o,natural)
  s.elapsed+=2.5
  assert.equal(panelPose(s,o),undefined)
})
