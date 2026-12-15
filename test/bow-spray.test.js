import test from 'node:test'
import assert from 'node:assert/strict'
import {bowJet,injectJet,cameraSpray,sweepGlass} from '../src/native/bow-spray.js'
const e={kind:'wreck',at:1.,id:8,x:0,z:0,vx:0,vz:-26.97,size:1.065866,closing:26.97,seed:59323+7919*12212}
test('pressure jet requires an actual fast hull break',()=>{
  for(const f of [{kind:'shutter'},{closing:12},{vx:NaN},{vz:0},{x:Infinity}])assert.equal(bowJet({...e,...f}),null)
  assert.equal(bowJet(null),null)
  const q=bowJet(e)
  assert.ok(q.length>120*12&&q.length<=260*12&&q.every(Number.isFinite))
  assert.deepEqual(q,bowJet({...e}))
  assert.notDeepEqual(q,bowJet({...e,seed:5021}))
  for(let k=0;k<q.length;k+=12){
    assert.ok(q[k+5]>4&&q[k+5]<14&&q[k+3]>.005&&q[k+3]<.107&&q[k+7]>.74)
    assert.equal(q[k+11],0)
  }
})
test('the same jet goes to the weather ring and the swept lens',()=>{
 const a=new Float32Array(19+12*311+9).fill(-148)
 const n=injectJet(a,19,311,172,159,e,91.5)
 const q=bowJet(e)
 assert.equal(n,152)
 for(let i=0;i<n;i++){
   const k=19+(20+i)*12
   for(let j=0;j<12;j++)assert.ok(Math.abs(a[k+j]-q[i*12+j]-(j===3?91.5:0))<.00001)
 }
 assert.ok([...a.slice(0,19+20*12),...a.slice(19+172*12)].every(x=>x===-148))
 assert.equal(injectJet(a,19,311,10,311,e,90),0)
})
test('sweep catches a missed subframe impact and ignores an unlaunched drop',()=>{
  const q=new Float32Array([0,2,0,.05, 0,0,0,.75, .004,.63,.21,0])
  const a={x:0,y:2,z:-.6},b={x:0,y:2,z:.6}
  assert.ok(sweepGlass(q,.071,.104,a,b)>.2)
  for(const [s,t] of [[.01,.03],[.97,1.0],[.5,.2],[.02,.68]])assert.equal(sweepGlass(q,s,t,a,b),0)
  assert.equal(sweepGlass(q,.071,.104,a,a),0)
})
function flight(fps,height=2){
  const state={manual:true,moments:[e],wrecks:new Map([[1,e]])}
  const info={},draw=cameraSpray(info),buffer=new Float32Array(304).fill(11)
  let start,peak=0,last
  for(let i=0;i<fps*1.27;i++){
    state.elapsed=1+i/fps
    const c={x:0,y:height,z:4.6-18.49*i/fps}
    draw(buffer,state,c)
    assert.ok(buffer.subarray(0,301).every(x=>x===11))
    if(buffer[302]>0){
      start??=state.elapsed
      last=state.elapsed
      peak=Math.max(peak,buffer[302])
      const row=buffer.slice()
      draw(buffer,state,c)
      assert.deepEqual(row,buffer)
    }
  }
  assert.equal(info.glassWater,0)
  return {start,peak,last}
}
test('a near chase gets a short shower, overhead and submerged cameras stay clear',()=>{
  for(const rate of [24,30,60,120]){
    const {start,peak,last}=flight(rate)
    assert.ok(peak>.3&&peak<=1&&start>1.17&&start<1.37)
    assert.ok(last-start<.6)
    for(const y of [-.4,5.1,67])assert.equal(flight(rate,y).peak,0)
  }
})
test('paused lens, reverse travel and cut between cameras',()=>{
  for(const kind of ['restart','seek','jump','switch','autopilot']){
    const state={manual:true,moments:[e],wrecks:new Map([[1,e]])},f=new Float32Array(304)
    const draw=cameraSpray({})
    let c
    for(let j=0;j<=19;j++){
      state.elapsed=1+j/60
      c={x:0,y:2,z:4.6-18.49*j/60}
      draw(f,state,c)
    }
    assert.ok(f[302]>.4)
    if(kind==='restart')state.moments=[]
    if(kind==='seek')state.elapsed-=.001
    if(kind==='jump')c.x+=45
    if(kind==='autopilot')state.manual=false
    draw(f,state,c,kind!=='switch')
    assert.equal(f[302],0)
  }
})
