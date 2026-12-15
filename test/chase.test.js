import test from 'node:test'
import assert from 'node:assert/strict'
import {Camera,V3} from '../src/native/math.js'
import {wingFrame,shadeAngle,postGuide} from '../src/native/chase.js'
import {flight,heights} from '../src/flight.js'
import {raptor} from '../src/native/raptor.js'
import {stillAir} from '../src/native/soaring.js'
import {focusClock} from '../src/native/focus.js'

test('an opening at a branch narrows on the near post and releases beyond it',()=>{
  const s={p:{x:0,y:5,z:0},vx:0,vy:0,vz:-20}
  const q={}
  function sample(z,x=1.805,branch=.41,head=.54,lo=3){
    postGuide(q,[{kind:'post',x,z,w:.1,lo,hi:8}],s,head,0,4.48,branch,.29)
    return {...q}
  }
  const a=sample(1),mid=sample(3.7)
  assert.ok(a.lead<-.21&&a.yaw>0&&a.ahead>=0)
  assert.ok(Math.abs(a.ahead+a.yaw-.225*.41)<1e-9)
  assert.ok(mid.yaw<-.2&&mid.lead>.26)
  // Mirror the same gap or travel directly through without a branch.
  for(let i=0;i<=160;i++){
    const z=i*.1-6,u=sample(z),v=sample(z,-1.805,-.41,-.54)
    for(const k of ['yaw','lead','ahead'])assert.ok(Math.abs(u[k]+v[k])<1e-9)
    assert.ok(Math.abs(sample(z+.1).yaw-u.yaw)<.068)
  }
  for(const row of [sample(9),sample(2,-2),sample(2,2,0),sample(2,2,.41,.54,6)]){
    for(const k of ['yaw','lead','ahead'])assert.equal(Math.abs(row[k]),0)
  }
})

test('the eye starts its dip ahead of a lengthwise awning and holds it through the far edge',()=>{
  const long={kind:'shade',lo:4.1,x:0,z:0,w:2.65,d:.565,s:1,c:0}
  const angle=(z,x=0,y=3,roof=long)=>shadeAngle([roof],{p:{x,y,z},speed:20},0,4.48,.218)
  assert.equal(angle(14),.218)
  assert.ok(angle(9)<.218&&angle(9)>0)
  assert.ok(angle(6)<-.08&&angle(0)<-.08&&angle(-6)<-.08)
  assert.ok(angle(-8)<.218&&angle(-8)>-.08)
  assert.equal(angle(-11),.218)
  assert.equal(angle(0,1.48),.218)
  assert.equal(angle(0,0,4.8),.218)
  assert.equal(angle(0,0,1.1),.218)
  assert.equal(angle(0,0,3,{...long,kind:'cloth'}),.218)
  // Rotating the whole encounter should preserve eye height.
  for(let i=0;i<=330;i++){
    const z=15-.1*i,x=.41
    const other=shadeAngle([{...long,c:1,s:0}],{p:{x:z,y:3,z:-x},speed:20},Math.PI/2,4.48,.218)
    assert.ok(Math.abs(other-angle(z,x))<1e-6)
    assert.ok(Math.abs(angle(z,x)-angle(z+.1,x))<.016)
  }
})

// Compare to the actual view-projection transform rather than duplicating
// the trigonometry in the controller.
function extent(camera,p,points){
  camera.update()
  const m=camera.matrix
  let worst=0
  for(let i=0;i<points.length;i+=3){
    const x=p.x+points[i],y=p.y+points[i+1],z=p.z+points[i+2]
    const clip=k=>x*m[k]+y*m[k+4]+z*m[k+8]+m[k+12]
    worst=Math.max(worst,Math.max(Math.abs(clip(0)),Math.abs(clip(1)))/clip(3))
  }
  return worst
}

test('the ordinary wingbeat stays in the free region even when rolled',()=>{
  const camera=new Camera()
  const p=new V3(26,6,9)
  camera.position.set(26,6.64,13)
  camera.rotation.set(-.12,0,.16)
  for(const lift of [-.82,0,.82]){
    const rig=[-1.61,lift,0,0,0,0,1.61,lift,0]
    const d=wingFrame({},camera,p,rig)
    assert.equal(Math.abs(d.x)+Math.abs(d.y),0)
  }
})

test('a low primary is recentered by pitch and yaw without moving the eye or altering bank',()=>{
  for(const side of [-1,1]){
    const camera=new Camera()
    const p=new V3(-23,4.7,182)
    camera.position.set(-23+.7*side,5.75,184.56)
    camera.rotation.set(-.251,.25*side,-.17*side)
    const rig=[side*.694,-1.18,0,0,0,0,-side*.686,.886,.077]
    const prior=extent(camera,p,rig)
    const correction=wingFrame({},camera,p,rig)
    assert.ok(prior>1)
    camera.rotation.x+=correction.x
    camera.rotation.y+=correction.y
    assert.ok(extent(camera,p,rig)<.87)
    assert.equal(camera.rotation.z,-.17*side)
    assert.deepEqual(camera.position.array(),[-23+.7*side,5.75,184.56])
  }
})

test('the outside wrist leads the pan in a narrow display on both turns',()=>{
  for(const side of [-1,1]){
    const camera=new Camera(),p=new V3(4,6,21)
    camera.aspect=.563;camera.fov=71
    camera.position.set(4,6,25.2)
    camera.rotation.set(0,.21*side,.083)
    const rig=[side*1.215,.105,-.165,0,0,0,-side*1.14,.316,.191]
    assert.ok(extent(camera,p,rig)>1)
    const d=wingFrame({},camera,p,rig)
    assert.ok(d.y*side<0)
    camera.rotation.x+=d.x;camera.rotation.y+=d.y
    assert.ok(extent(camera,p,rig)<.86)
  }
})

const rad=(a,b=0)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
function chaseTrial(fps,hand,wall,aspect=16/9,focus=false){
  const camera=new Camera(),g=heights(),clock=focusClock()
  camera.aspect=aspect
  camera.updateProjectionMatrix()
  if(wall)g.cover.block(0,0,-2,120,17,4)
  const city={boats:[],standards:[],bridges:[],markets:[]}
  const pilot=flight(city,g,camera,raptor(),{instinct:true,wind:stillAir})
  pilot.reset(0,5,8,0,24)
  const s=pilot.state,rows=[]
  let slide=Infinity,turn=Infinity,exit=Infinity
  for(let i=0;i<fps*3.4;i++){
    const t=i/fps
    if(s.slide&&t<slide){slide=t;turn=t+.55;exit=turn+.82}
    const steer=wall?(t>=.46&&t<.66?hand:0):hand*(
      t<.21?0:t<.31?1:t<.42?0:t<.54?-1:t<.79?0:t<1.36?1:t<2.21?-1:t<2.78?1:0)
    const c={vertical:0,steer,tuck:wall&&t<exit+.11,brake:t>=turn&&t<turn+.1,soar:false,stoop:false}
    if(focus)c.focus=t>=.92&&t<1.36||t>=1.88&&t<2.21
    if(t>=exit&&(i-1)/fps<exit)pilot.beat()
    const dt=clock.step(1/fps,c,s)
    pilot.update(dt,s.elapsed+dt,c,true,0)
    s.focusRate=clock.speed
    const {position:e,rotation:r}=camera
    const orbit=Math.atan2(e.x-s.p.x,e.z-s.p.z)
    rows.push({t,orbit,pan:r.y,roll:r.z,bank:s.bank,speed:s.speed,lag:rad(r.y,s.track),
      boom:Math.hypot(e.x-s.p.x,e.y-s.p.y,e.z-s.p.z),z:e.z,body:s.p.z})
  }
  return {s,rows,slide,turn,exit}
}
function motion(rows,key,n=0){
  return Math.max(...rows.slice(n).map((q,i)=>rad(q[key],n?rows[i][key]:0)))
}
test('small taps, full banks and fast opposite banks leave a readable horizon',()=>{
  for(const fps of [30,60,90,120])for(const hand of [-1,1]){
    const {s,rows}=chaseTrial(fps,hand,false)
    const running=rows.slice(Math.floor(.25*fps))
    const taps=rows.slice(0,Math.floor(.79*fps))
    assert.equal(s.hitCount+s.wingHits,0)
    assert.ok(motion(taps,'roll')<.067)
    assert.ok(motion(rows,'bank')>1.08&&motion(rows,'roll')<.124)
    assert.ok(motion(running,'roll',fps/10)<.089)
    assert.ok(motion(running,'pan',fps/10)<.154)
    assert.ok(motion(running,'lag')<.101)
    // One hard countersteer must not yank the camera in a single frame.
    // Measure the signed difference through a wrap in either direction.
    let change=0
    for(let i=2;i<running.length;i++){
      const step=running[i].pan-running[i-1].pan
      const prev=running[i-1].pan-running[i-2].pan
      change=Math.max(change,fps*rad(step,prev))
    }
    assert.ok(change<.52,`pan speed changed by ${change} rad/s at ${fps} Hz`)
  }
})
test('a switchback follows the clear shoulder, including on the opposite hand',()=>{
  for(const fps of [30,60,90,120])for(const hand of [-1,1])for(const aspect of [16/9,1,9/16]){
    const {s,rows,turn,exit}=chaseTrial(fps,hand,true,aspect)
    const across=rows.filter(q=>q.t>=turn&&q.t<=exit)
    const settled=rows.filter(q=>q.t>=turn+.72&&q.t<exit)
    assert.equal(s.hitCount+s.wingHits,0)
    assert.equal(s.reversals,1)
    assert.equal(s.footKicks,1)
    assert.ok(s.p.z>17)
    assert.ok(settled.length&&across.every(q=>q.boom>1.95&&q.z>.5&&q.body>.38))
    // Even the fastest 100 ms of the half turn stays around 30 degrees.
    // The new line must be readable before the jump, on either hand.
    assert.ok(motion(across,'pan',fps/10)<.565)
    assert.ok(motion(across,'orbit',fps/10)<.55)
    assert.ok(motion(settled,'lag')<.21)
  }
})

test('Focus can start and end on the same frame as a hard bank',()=>{
  for(const fps of [30,60,90,120])for(const hand of [-1,1]){
    const {s,rows}=chaseTrial(fps,hand,false,16/9,true)
    let step=0
    for(let i=2;i<rows.length;i++){
      const v=rows[i].pan-rows[i-1].pan,u=rows[i-1].pan-rows[i-2].pan
      step=Math.max(step,fps*rad(v,u))
    }
    assert.equal(s.viewInterval,1/fps)
    assert.ok(step*fps<35)
    assert.ok(motion(rows,'pan',fps/10)<.25)
    assert.ok(motion(rows,'lag')<.35)
  }
})

test('the view rises with the talons before the far roof comes into view',()=>{
  for(const fps of [30,60,120])for(const pull of [false,true]){
    const g=heights(),camera=new Camera(),clock=focusClock()
    g.cover.block(0,0,-4,120,15.25,8)
    const city={boats:[],standards:[],bridges:[],markets:[]}
    const pilot=flight(city,g,camera,raptor(),{instinct:true,wind:stillAir})
    pilot.reset(0,3.25,8,0,22)
    const s=pilot.state,exit=[]
    for(let i=0;i<2.55*fps;i++){
      const c={steer:0,vertical:pull&&s.wallChoice?1:0,tuck:true,brake:false,soar:false,stoop:false}
      const dt=clock.step(1/fps,c,s)
      pilot.update(dt,s.elapsed+dt,c,true,0)
      s.focusRate=clock.speed
      if(s.crestAt>0&&s.elapsed-s.crestAt<.134)exit.push({
        dip:camera.rotation.x,high:camera.position.y-s.p.y,arm:s.arm
      })
    }
    assert.ok(exit.length>0)
    assert.equal(s.hitCount+s.wingHits,0)
    // Room for the wing and a clear look across the tiles from the
    // first push frame. No view underneath a parapet at low refresh.
    for(const q of exit){
      assert.ok(q.dip<-.035&&q.high>.45&&q.arm>.94)
    }
  }
})
