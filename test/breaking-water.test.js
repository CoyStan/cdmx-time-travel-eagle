import {test} from 'node:test'
import assert from 'node:assert/strict'
import {airTrail,burst,waterImpulses,risingLip} from '../src/native/breaking-water.js'

const plunge={kind:'plunge',x:0,y:0,z:3,at:1.7,id:21,vx:3,vy:-7,vz:-22,force:.81}
const exit={...plunge,kind:'breach',at:2.8,id:22,vy:12,force:1}
const room=3968
test('Pressure patch follows the actual crossing and ends separately from older splashes',()=>{
  const now={elapsed:2.86,moments:[plunge,exit]}
  const a=[],b=[]
  waterImpulses(now,a,.03)
  now.elapsed+=.03
  waterImpulses(now,b,.03)
  assert.equal(a.length,3)
  for(const [i,q] of a.entries()){
    assert.ok(Math.hypot(q.x-b[i].fromX,q.z-b[i].fromZ)<1e-6)
    assert.ok(q.kind==='breach'&&q.foam>0&&q.amplitude>0&&Math.abs(q.side)<1)
  }
  assert.ok(a[0].x>0&&a[0].z<3)
  const later=[]
  waterImpulses({...now,elapsed:3.5},later,.03)
  assert.deepEqual(later,[])
})

test('Bubbles, sheet and drops share a deterministic ring without overwriting dust or incense',()=>{
  for(const event of [plunge,exit]){
    const a=new Float32Array(12*(room+2)).fill(-91)
    const n=burst(a,12,room,room-51,event,event.at)
    assert.ok(n>1000&&n<room)
    assert.ok(a.slice(0,12).every(e=>e===-91)&&a.slice(-12).every(e=>e===-91))
    const b=a.slice()
    burst(b,12,room,room-51,event,event.at)
    assert.deepEqual(a,b)
    assert.ok(a.every(Number.isFinite))
    const types=a.filter((_,i)=>i%12===11)
    assert.equal(types.filter(x=>x===-3).length,216)
    assert.equal(types.filter(x=>x===-4).length,7*(event===plunge?22:42))
    assert.equal(types.some(x=>x===7),event===plunge)
    assert.ok(types.some(x=>x===-2)&&types.some(x=>x===0))
  }
})

function crossing(){
  const m=new Float64Array(58*16),lip=risingLip()
  const air=new Float32Array((room+2)*12).fill(-77),begin=room-128
  const s={p:{},plunge:1,vy:8,moments:[plunge]}
  let n=0
  function pass(t,dt,offset=0){
    s.elapsed=2+t;s.p.y=t*s.vy
    for(const j of [6,31,57]){
      const k=j*16
      m[k]=m[k+5]=m[k+10]=m[k+15]=1
      m[k+12]=20+1.25*t;m[k+13]=s.p.y;m[k+14]=5-17*t
    }
    const count=lip(air,12,room,begin+n,s,8+t+offset,dt,m)
    n+=count
    return count
  }
  return {pass,s,records(){
    assert.ok(air.slice(0,12).every(x=>x===-77)&&air.slice(-12).every(x=>x===-77))
    const result=[]
    for(let i=0;i<n;i++){
      const j=12+12*((begin+i)%room)
      result.push(...air.slice(j,j+12))
    }
    return result
  }}
}

test('The head throws water before the wrists, at the same world crossing across display rates',()=>{
  let baseline
  for(const fps of [24,30,60,72,90,120,144,240]){
    const {pass,records}=crossing()
    for(let i=-Math.ceil(fps*.11);i<=Math.ceil(fps*.09);i++)pass(i/fps,1/fps)
    const spray=records()
    assert.equal(spray.length,41*17*12)
    assert.ok(spray.every(Number.isFinite))
    assert.equal(spray.filter((x,i)=>i%12===11&&x===-4).length,7*41)
    for(const [at,side,site] of [[0,0,.083],[11,-1,.034],[26,1,.034]]){
      const i=at*17*12,time=(-.021-site)/8
      assert.ok(Math.abs(spray[i]-(20+side*.444+1.25*time))<.26)
      assert.ok(Math.abs(spray[i+3]-(8+time))<.013)
      assert.ok(spray[i+5]>1&&spray[i+6]<0)
      for(let j=0;j<7;j++)assert.equal(spray[i+j*12+8],j)
    }
    baseline??=spray
    assert.ok(spray.every((x,i)=>Math.abs(x-baseline[i])<1e-5))
  }
})

test('Pausing, seeking or dropping back underwater cannot invent a crossing',()=>{
  for(const cut of ['pause','seek','entry','exit','slow']){
    const {pass,s}=crossing()
    assert.equal(pass(-.024,.03),0)
    if(cut==='entry')s.vy=-8
    if(cut==='exit')s.plunge=0
    if(cut==='slow')s.vy=.27
    assert.equal(pass(.006,cut==='pause'?0:.03,cut==='seek'?.07:0),0)
  }
})

test('Bubble births follow the same clock across focus, fast displays and long frames',()=>{
  for(const fps of [24,30,60,72,90,120,144,240]){
    const a=new Float32Array(12*room)
    let n=0
    for(let i=1;i<=fps;i++){
      const s={plunge:1,breach:0,elapsed:i/fps,p:{x:0,y:-1.5,z:30-21*i/fps},depth:1.5,vx:0,vy:0,vz:-21}
      n+=airTrail(a,0,room,n,s,i/fps,1/fps)
    }
    assert.equal(n,990)
    for(let i=0;i<n*12;i+=12){
      assert.ok(a[i+1]<0&&a[i+11]===7)
      assert.ok(Math.abs(a[i+2]-(30-21*a[i+3]))<.51)
    }
  }
})
