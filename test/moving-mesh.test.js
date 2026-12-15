import test from 'node:test'
import assert from 'node:assert/strict'
import {cast,triangle} from '../src/native/swept-mesh.js'
import {movingFace} from '../src/native/moving-mesh.js'
import {random} from '../src/native/math.js'
const close=(a,b,t=1e-6)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)

test('A returning hem can hit a motionless tip, but a departing surface cannot',()=>{
  const a=[-1,0,0,1,0,0,0,-1,1]
  const b=[-1,0,0,1,0,0,0,-1,-1]
  const q=cast({},0,0,0,.1)
  movingFace(q,0,-.5,0,a,b,0,3,6)
  const slope=Math.sqrt(.01/.24)
  close(q.t,(1-slope)/2)
  const speed=1/(1+slope*slope)
  close(q.approach,speed/Math.sqrt(1+slope*slope))
  close(q.mz,-speed)
  close(q.hz,.1/Math.sqrt(1+slope*slope))
  const r=cast({},0,0,0,.1)
  movingFace(r,0,-.5,.225,b,b,0,3,6)
  assert.equal(r.approach,0)
  movingFace(r,0,-.5,0,a,a.map((v,i)=>i===8?2:v),0,3,6)
  assert.equal(r.approach,0)
})
test('Translation gives the same time and normal as an independent analytic sweep in the surface frame',()=>{
  const rng=random(411)
  let touched=0
  for(let i=0;i<5000;i++){
    const p=Array.from({length:9},()=>rng()*1.6-.8)
    const v=[rng()-.5,rng()-.5,rng()-.5]
    const q=p.map((x,j)=>x+v[j%3])
    const dx=rng()-.5,dy=rng()-.5,dz=.24+2.17*rng()
    const a=cast({},dx,dy,dz,.129)
    const b=cast({},dx-v[0],dy-v[1],dz-v[2],.129)
    movingFace(a,0,0,-1.1,p,q,0,3,6)
    triangle(b,...p.map((x,k)=>x+(k%3===2?1.1:0)))
    assert.equal(a.approach>0,b.approach>0,'trial '+i)
    if(a.approach){
      touched++
      close(a.t,b.t,1e-5);close(a.approach,b.approach,.0001)
      for(const k of ['nx','ny','nz'])close(a[k],b[k],.00001)
      for(const [j,k] of ['mx','my','mz'].entries())close(a[k],v[j])
    }
  }
  assert.ok(touched>600)
})
