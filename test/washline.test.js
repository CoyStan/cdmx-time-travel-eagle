import test from 'node:test'
import assert from 'node:assert/strict'
import {catchCloth,hangPanel,hemAngle,washline} from '../src/native/washline.js'
import {railAngle} from '../src/native/chase.js'

const panel={rack:{id:3,key:3,kind:0,height:1},lo:4,hi:5,x:8,z:11,w:.5,c:1,s:0}
const bird={vx:0,vy:0,vz:20,elapsed:2}
const near=(a,b)=>assert.ok(Math.abs(a-b)<.000003,a+' vs '+b)

test('a wing can miss a short hem, slip through a gap or hook a narrow knot',()=>{
  assert.equal(catchCloth(bird,panel,1,8,3.88,11),null)
  assert.equal(catchCloth(bird,panel,1,8.595,4.37,11),null)
  const knotted={...panel,rack:{...panel.rack,kind:3}}
  assert.equal(catchCloth(bird,knotted,1,7.95,4.5,11),null)
  assert.ok(catchCloth(bird,knotted,1,8.22,4.5,11))
  assert.ok(catchCloth(bird,knotted,-1,7.66,4.036,11))
})

test('the contact normal controls the lift, a side brush twists the closer hem and reeds resist',()=>{
  const hit=catchCloth(bird,panel,0,8,4.55,11)
  const glancing=catchCloth({...bird,vx:20,vz:2},panel,1,8.28,4.55,11)
  const stiff=catchCloth(bird,{...panel,rack:{...panel.rack,kind:2}},0,8,4.55,11)
  const backwards=catchCloth(bird,{...panel,c:-1},0,8,4.55,11)
  const edge=catchCloth(bird,panel,1,8.41,4.55,11)
  const angle=drive=>hemAngle(drive,2.095,1)
  assert.ok(angle(hit)>1.52&&angle(stiff)<1.28)
  assert.ok(glancing.force<hit.force*.4&&angle(glancing)<.34)
  assert.ok(angle(edge)>hemAngle(edge,2.095,-1)+.29)
  near(angle(hit),-angle(backwards))
  near(angle(hit),hemAngle(catchCloth({...bird,vx:20,vz:0},{...panel,c:0,s:1},0,8,4.55,11),2.095,1))
  near(hemAngle(hit,1.9,1),0)
  near(hemAngle(hit,2,1),0)
  assert.ok(hemAngle(hit,2.83,1)<-.16)
  near(hemAngle(hit,4.57,1),0)
})

test('both meshes on each fold move together, rewind cleanly, and ignore later contacts on replay',()=>{
  const data=new Float32Array(20*16)
  const dirty=new Set(),draw=washline(),dt=1/60
  const a=catchCloth(bird,panel,1,7.66,4.5,11)
  const b=catchCloth({...bird,elapsed:2.16},{...panel,rack:{...panel.rack,id:10}},-1,8.27,4.4,11)
  const events=[{kind:'cloth',at:2,drapes:[a,b]}]
  const read=(elapsed,moments=events)=>{dirty.clear();draw(data,dirty,{elapsed,moments},dt)}
  const motion=i=>Array.from(data.slice(i*20+16,i*20+20))
  read(2.09)
  assert.deepEqual([...dirty],[{id:3,layers:4}])
  const once=motion(3)
  assert.deepEqual(once,motion(4));assert.deepEqual(motion(5),motion(6))
  near(once[0]-16,hemAngle(a,2.09,-1))
  near(once[3],hemAngle(a,2.09-dt,1))
  near(motion(5)[0]-16,-.89*once[1])
  near(motion(5)[1],-.89*(once[0]-16))
  assert.deepEqual(motion(10),[0,0,0,0])
  read(2.28)
  assert.ok(motion(10)[0]>16)
  read(2.09)
  assert.deepEqual(once,motion(3))
  assert.ok(motion(10).every(v=>v===0))
  read(2.09,[])
  assert.ok(data.every(v=>v===0))
  read(2.47)
  read(4.81)
  assert.ok(data.every(v=>v===0))
  read(5)
  assert.equal(dirty.size,0)
})

test('a crossbar lowers the chase view only along its span and until the eye has cleared it',()=>{
  const rail={kind:'beam',x:1,z:3,c:1,s:0,w:1.72,lo:4.5}
  const eye=(x,y,z,head=0)=>railAngle([rail],{x,y,z},head,4.5,.33)
  assert.ok(eye(1,3.7,4)<.08)
  assert.ok(eye(1,3.7,-1.51)<.08)
  near(eye(1,3.7,11),.33)
  near(eye(4,3.7,3.9),.33)
  near(eye(1,4.67,3.9),.33)
  near(eye(1,3.7,-5),.33)
  near(eye(1,3.7,4),eye(1,3.7,2,Math.PI))
})

test('door cloth yields to its backing, kicks out and can be scooped by a glancing wing',()=>{
  const door={...panel}
  hangPanel(door,1,0,'door')
  const hit=catchCloth({...bird,vz:-21},door,0,8,4.47,11)
  const brush=catchCloth({...bird,vz:0,vx:22},door,1,8.31,4.47,11)
  assert.ok(hemAngle(hit,2.04,1)<-.08)
  assert.ok(hemAngle(hit,2.175,1)>.23)
  assert.ok(hemAngle(brush,2.087,1)>.39)
  for(let i=0;i<300;i++)for(const side of [-1,1])
    assert.ok(hemAngle(hit,2+i/120,side)>=-.102)
  assert.equal(hemAngle(hit,4.44,1),0)
})

test('rolled shades carry their weight across the width and settle more quickly than cotton',()=>{
  const impulse=(style,kind=0)=>{
    const o={...panel}
    hangPanel(o,1,kind,style)
    return catchCloth(bird,o,1,8.37,4.53,11)
  }
  const screen=impulse('screen'),roll=impulse('blind'),mat=impulse('blind',2)
  const arc=p=>hemAngle(p,2.14,1)
  assert.ok(arc(screen)>1.38&&arc(roll)>.36&&arc(roll)<.64&&arc(mat)<arc(roll))
  assert.ok(Math.abs(hemAngle(roll,2.09,1)-hemAngle(roll,2.09,-1))<.1)
  assert.ok(Math.abs(hemAngle(roll,2.88,1))<.08)
})

test('two tails can move and rewind independently of their supporting rail and its detail meshes',()=>{
  const data=new Float32Array(12*20).fill(1.51),start=data.slice()
  const dirty=new Set(),draw=washline(),bar=3
  const pieces=[bar,bar+4].map((id,i)=>{
    const tail={...panel}
    hangPanel(tail,id,1,'fold',1,bar)
    return catchCloth({...bird,elapsed:2+.18*i},tail,1,8.37,4.52,11)
  })
  const motion=id=>data.slice(id*20+16,(id+1)*20)
  function seek(elapsed){
    dirty.clear()
    draw(data,dirty,{elapsed,moments:[{at:2,drapes:pieces}]},1/30)
    for(const i of [0,1,2,5,6,9,10,11])assert.deepEqual(motion(i),start.slice(i*20+16,(i+1)*20))
    for(const {id,layers} of dirty){
      assert.equal(layers,2)
      assert.deepEqual(motion(id),motion(id+1))
    }
  }
  seek(2.1)
  assert.equal(dirty.size,1)
  const first=motion(bar)
  assert.ok(first[0]>16)
  seek(2.34)
  assert.equal(dirty.size,2)
  assert.ok(motion(bar+4)[0]>16)
  seek(2.1)
  assert.deepEqual(motion(bar),first)
  assert.ok(motion(bar+4).every(v=>v===0))
  seek(1.4)
  assert.ok(motion(bar).every(v=>v===0))
  seek(2.23)
  seek(5)
  assert.equal(dirty.size,2)
})
