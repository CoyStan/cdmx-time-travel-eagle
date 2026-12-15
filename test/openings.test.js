import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
import {openings,resetOpenings} from '../src/native/openings.js'
import {exitCue,liftCue,tapExit,resetWindowStroke,exitWork} from '../src/native/window-stroke.js'
import {resetLine} from '../src/native/lines.js'

function route({face=0,fps=60,side=1,off=0,width=1.91,high=2.49,depth=13,speed=20,
  head=0,delay=0,extra=0,stroke,steer=()=>0,pitch=()=>0,offset=0,startY=3.22,approach=29}={}){
  const s=Math.sin(face),c=Math.cos(face),x0=25,z0=-77,y=1.68
  const x=(u,v)=>x0+u*c+v*s,z=(u,v)=>z0-u*s+v*c
  const u=off+offset,v=side*(depth*.5+approach)
  const room={id:'trade',x:x0,y,z:z0,width:5.9,depth,height:3,wall:.35,face,
   front:{u:off,width,sill:.61,head:high},back:{u:off,width,sill:.61,head:high}}
  const layout=(g,city)=>{
    city.flyThroughs=[room]
    const block=(a,b,v,w,h,d)=>g.cover.block(x(a,v),y+b,z(a,v),w,h,d,face).flyThrough=room.id
    block(0,-1.6,0,room.width,1.6,depth)
    block(0,room.height,0,room.width,.291,depth)
    for(const sign of [-1,1]){
      const v=sign*(depth-.35)*.5
      for(const k of [-1,1]){
        const a=(room.width-width)*.5-k*off
        block(k*(room.width-a)*.5,0,v,a,3,.35)
      }
      block(off,0,v,width,.61,.35)
      block(off,high,v,width,3-high,.35)
      block(sign*(room.width-.3)*.5,0,0,.3,3,depth)
    }
  }
  const start=[x(u,v),startY,z(u,v),face+(side===-1?Math.PI:0)+head,speed]
  const controls=(t,pilot)=>({stoop:t<delay,tuck:t>=delay,vertical:pitch(t),steer:steer(t),...stroke?.(t,pilot)})
  return glide({instinct:true,layout,fps,start,controls,duration:(depth+approach+9)/speed+extra})
}

test('a timed flap from a held skim climbs out of the lake without overshooting a low lintel',()=>{
  for(const fps of [24,60,120])for(const side of [1,-1]){
    let flap=false
    const {s,trace}=route({fps,side,face:Math.PI*.5,approach:53,startY:.36,delay:.77,speed:23,depth:18,extra:.44,
      stroke(t,pilot){
        if(t>=1&&!flap){flap=true;pilot.beat()}
        return {soar:flap&&t<1.1}
      }})
    assert.equal(s.windowCount,1)
    assert.equal(s.hitCount+s.wingHits,0)
    assert.ok(s.bestSkim>5)
    assert.ok(trace.every(f=>f.y<4.17))
  }
})

test('the lift prompt leaves the timing, choice and flight path to the pilot',()=>{
  const s={elapsed:3,speed:22,heldTuck:1,p:{y:.35},vy:0,altitude:.35,windowHint:{eta:1.14,heightLine:3.58}}
  const copy=structuredClone(s)
  assert.equal(liftCue(s),true)
  assert.deepEqual(s,copy)
  for(const input of [{heldTuck:.33},{speed:12},{p:{y:3.6}},{vy:1.1},{pop:.19},{target:{}},{boatLine:true},
    {wall:{}},{clearTo:3.51},{windowHint:null},{windowHint:{eta:.53,heightLine:3.58}}]){
    assert.ok(!liftCue({...s,...input}))
  }
})

test('a window never orders a climb, even from a tucked stoop',()=>{
  for(const fps of [24,60,120])for(const stoop of [true,false]){
    const {s,trace}=route({fps,approach:53,startY:.36,delay:.77,speed:23,depth:18,
      stroke:t=>({stoop:t<.77||stoop})})
    assert.equal(s.windowCount,0)
    assert.equal(s.wallClamps,1)
    assert.ok(s.moments.some(e=>e.kind==='brace'&&e.surface==='wall'))
    assert.equal(s.pushCount+s.hitCount+s.wingHits,0)
    assert.ok(s.p.y<.68&&Math.abs(s.vx)>15)
    assert.ok(trace.filter(q=>!q.contact).every(q=>q.y<.68))
  }
})

test('a tucked Focus cutback preserves the sill height between neighbouring workshops',()=>{
  const layout=(g,city)=>{
    city.flyThroughs=[]
    for(const side of [-1,1]){
      const x=side*4.235,y=2.18,id='twin'+side,door={u:0,sill:.5,head:2.74,width:2.4}
      city.flyThroughs.push({x,y,z:0,id,wall:.32,width:7.2,depth:17,height:3.9,face:0,front:door,back:door})
      const block=(u,b,z,w,h,d)=>g.cover.block(x+u,y+b,z,w,h,d,0).flyThrough=id
      block(0,-2.2,0,7.2,2.2,17)
      block(0,3.9,0,7.2,1.2,17)
      for(const k of [-1,1]){
        block(k*3.44,0,0,.32,3.9,17)
        block(0,0,k*8.34,7.2,.5,.32)
        block(0,2.74,k*8.34,7.2,1.16,.32)
        for(const j of [-1,1])block(j*2.4,0,k*8.34,2.4,3.9,.32)
      }
    }
  }
  for(const side of [-1,1])for(const turn of [10,12,14]){
    // Carry enough speed through a level tuck to span both door
    // axes in the 180° turn. Shift would dive at the second sill.
    const start=[side*4.235,3.8,-48.5,Math.PI,23.3]
    let bend=false,returned=false
    const controls=(t,{state:s})=>{
      if(s.p.z>=turn)bend=true
      if(s.focusSweep>3.05)returned=true
      return {tuck:true,focus:s.p.z>0&&!returned,steer:bend&&!returned?side:0}
    }
    const {s,trace}=glide({layout,controls,start,instinct:true,duration:5.02,fps:120})
    assert.equal(s.windowCount,2)
    assert.equal(s.focusCount,1)
    assert.equal(s.hitCount+s.wingHits,0)
    assert.equal(s.lastWindow.room,'twin'+-side)
    assert.ok(trace.filter(f=>f.z>8.5).every(f=>f.y>=3.3&&f.y<=4.3))
  }
})

test('a rotated occupied block can be threaded from either end, on a narrow off-centre line',()=>{
  for(const face of [.267,1.57,-2.31])for(const fps of [24,30,60,120])for(const side of [1,-1]){
    const {s,summary,trace}=route({face,fps,side,off:.41,offset:side*.36})
    assert.equal(s.windowCount,1)
    assert.equal(s.line.counts.window,1)
    assert.equal(s.lastWindow.side,side)
    assert.equal(s.lastWindow.tucked,true)
    assert.equal(s.hitCount+s.wingHits,0)
    assert.ok(trace.every(f=>f.arm>.94))
    assert.ok(summary.error<1e-6)
  }
})

test('an open wing aimed low plants under the window. A deliberate climb wins over a held tuck',()=>{
  const low=route({delay:99})
  assert.equal(low.s.windowCount,0)
  assert.equal(low.s.wallClamps,1)
  assert.ok(low.s.moments.some(e=>e.kind==='brace'&&e.surface==='wall'))
  assert.equal(low.s.pushCount+low.s.hitCount+low.s.wingHits,0)
  assert.ok(Math.abs(low.s.vx)>17&&low.trace.every(f=>f.y<3.24))
  const {s,trace}=route({pitch:t=>t<1.5?1:0})
  assert.equal(s.windowCount,0)
  assert.ok(trace.some(f=>f.y>5))
  assert.equal(s.hitCount,0)
})

test('steering out of a measured opening can still hit a jamb',()=>{
  const {s}=route({depth:25,steer:t=>t>1.51?1:0})
  assert.ok(s.moments.some(e=>e.kind==='enter'))
  assert.equal(s.line.counts.window,undefined)
  assert.ok(s.hitCount+s.wingHits>0)
})

test('an aborted or lateral passage cannot score by crossing one plane',()=>{
  const room={id:'sample',x:0,y:1,z:0,face:0,width:5,depth:8,height:4,
    front:{u:0,width:2,sill:.7,head:3},back:{u:0,width:2,sill:.7,head:3}}
  const rooms=openings({flyThroughs:[room]})
  const s={p:{x:0,y:2.5,z:4.2},speed:20,elapsed:3,sequence:0,moments:[],heldTuck:1,
    hitCount:0,wingHits:0,touches:0,dx:0,dz:-.3,dy:0}
  resetOpenings(s);resetLine(s)
  rooms.gather(s)
  rooms.read(s,{tuck:true},.015)
  s.p.z=3.9
  rooms.trace(s,.015)
  assert.ok(s.threshold)
  s.p.x=3
  rooms.trace(s,.015)
  assert.equal(s.threshold,null)
  s.p.x=0;s.p.z=-4.2
  rooms.trace(s,.015)
  assert.equal(s.line.total,0)
})

test('the wake hits both real planes in order, in both directions and before a scored exit',()=>{
  for(const face of [0,1.57,-1.08])for(const side of [-1,1]){
    const {s}=route({face,side})
    const hits=s.moments.filter(e=>e.kind==='draught')
    assert.deepEqual(hits.map(q=>q.side),[side,-side])
    const [first,last]=hits
    assert.ok(first.at<last.at&&last.at<=s.lastWindow.at)
    for(const e of hits){
      assert.equal(e.room,'trade')
      assert.ok(e.flow*side< -14)
      assert.ok(Math.abs(e.u)<.1)
      assert.ok(Math.abs((e.x-25)*Math.sin(face)+(e.z+77)*Math.cos(face)-e.side*6.436)<1e-5)
    }
  }
})

test('a reversed or rewound pass takes the braided edge and loose fibres with it',async()=>{
  const {windowDraught}=await import('../src/native/window-draught.js')
  const models=Object.fromEntries(['binding','warp','fibre'].map(q=>['courts_plucked_'+q,{passMask:0}]))
  const budget={},objects=[]
  const scene={pack:{models},reserve(n,k){budget[n]=k},
    place(...q){return objects.push(q)-1},align(i,...args){objects[i].push(args)}}
  const opening={u:.33,width:2,sill:.64,head:2.54}
  const r={id:'loom',x:12,y:2,z:0,width:7,depth:14,face:.74,front:opening,back:opening}
  const a=Math.sin(r.face),b=Math.cos(r.face)
  const event={kind:'draught',at:7,room:r.id,side:1,u:.23,tuck:.74,flow:22,lift:.106}
  const draw=windowDraught(scene,{flyThroughs:[r]})
  const camera={position:{x:12,y:3,z:2}}
  function shot(elapsed,flow){
    objects.length=0
    draw({elapsed,moments:flow?[{...event,flow}]:[]},camera)
    for(const q of objects){
      assert.ok(q.slice(1).flat().every(Number.isFinite))
      const [x,y,z,i,j,k,l,m,n]=q.at(-1)
      assert.ok(Math.abs(x*i+y*j+z*k)<1e-6)
      assert.ok(Math.abs(x*l+y*m+z*n)<1e-6)
      assert.ok(Math.abs(i*l+j*m+k*n)<1e-6)
    }
    for(const [key,v] of Object.entries(budget))assert.ok(objects.filter(q=>q[0]===key).length<=v)
    return objects.slice()
  }
  const still=shot(7.203),wind=shot(7.203,22)
  const knot=rows=>rows.filter(q=>q[0].endsWith('_binding')).map(([,x,y,z])=>x*a+z*b)
  const pos=knot(still),cw=knot(wind)
  const ccw=knot(shot(7.203,-22))
  assert.equal(pos.length,8)
  assert.ok(wind.length>still.length+10)
  assert.ok(cw.slice(4).every((v,i)=>v>pos[i+4]+.24&&ccw[i+4]<pos[i+4]-.24))
  assert.deepEqual(cw.slice(0,4),pos.slice(0,4))
  assert.deepEqual(shot(10,22),shot(10))
  assert.deepEqual(shot(7.203,22),wind)
  assert.deepEqual(shot(6,22),shot(6))
})

test('a timed burst off the outer sill uses one real downstroke and pays for the airspeed',()=>{
  for(const fps of [24,60,120])for(const side of [1,-1]){
    const opt={fps,side,face:side*.871,extra:.246}
    const ref=route(opt)
    let press,offered
    const trial=route({...opt,stroke(t,pilot){
      if(exitCue(pilot.state))offered??=t
      if(offered&&t-offered>.164&&!press){press=t;pilot.beat()}
      return {soar:press&&t-press<.086}
    }})
    const {s,summary}=trial
    assert.ok(press)
    assert.equal(s.windowCount,1)
    assert.equal(s.bursts,1)
    assert.equal(s.lastBurst.room,'trade')
    assert.equal(s.line.counts.burst,1)
    assert.ok(s.speed>ref.s.speed+1.95)
    assert.ok(s.work>ref.s.work+20)
    assert.equal(s.hitCount+s.touches+s.wingHits,0)
    assert.ok(summary.error<1e-6)
  }
})
test('crossing the next entry preserves the previous sill briefly, with no second payment or stale boost',()=>{
  const s={speed:19,recovery:0,manual:true,impact:0,hitCount:0,wingHits:0,touches:0,elapsed:1.13,pressure:1,tuck:.9,
    threshold:{clean:true,at:1.07},lastWindow:{room:'house',pass:.32,at:1,contacts:0,tucked:true}}
  resetWindowStroke(s)
  assert.ok(exitCue(s))
  s.elapsed=1.36
  assert.ok(!exitCue(s))
  s.elapsed=1.09
  s.wingHits=1
  assert.ok(!exitCue(s))
  s.wingHits=0
  assert.equal(tapExit(s),true)
  assert.equal(exitWork(s,.01,19),0)
  s.exitDrive=null
  assert.ok(!exitCue(s))
})
test('no score or speed is available from a tap outside the passage, while braking or in an interrupted stroke',()=>{
  for(const mode of ['miss','brake','hold']){
    let tap
    const {s,summary}=route({extra:.6,stroke(t,pilot){
      const u=pilot.state
      if(tap==null&&(mode==='miss'?u.lastWindow&&t-u.lastWindow.at>.337:exitCue(u))){
        tap=t
        pilot.beat()
      }
      return {soar:!!tap,brake:!!tap&&mode==='brake'}
    }})
    assert.ok(tap)
    assert.equal(s.bursts,mode==='hold'?1:0)
    assert.ok(summary.error<1e-6)
  }
})
