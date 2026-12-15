import test from 'node:test'
import assert from 'node:assert/strict'
import {imprint} from '../src/native/feathers.js'
import {trailLink,spall} from '../src/native/spall.js'
import {rubPath,capacity} from '../src/native/rub-path.js'

const mark={kind:'scuff',fixed:true,at:1,force:.274,side:1,id:1,x:3,y:2,z:-1.65,
  surface:'wall',nx:1,ny:0,nz:0,vx:0,vy:0,vz:21,lo:1,hi:3,tx:0,tz:1,
  behind:2.415,ahead:.15}

test('a folded rubbing wing moves the print along its stone and keeps both ends of the stroke fixed',()=>{
  const e={...mark}
  const p={x:3.64,y:2.17,z:-1.62}
  // The outermost two vanes straddle one another. Closer hand
  // supports across a high or lateral edge must not pull the mark.
  const hand=[-.613,-.225,-.352, -.613,-.205,-.292, -.636,-.62,.15,
    -.633,1.2,-.251, -.628,-.3,-3.12, -.399,-.81,.07]
  assert(imprint(e,p,hand))
  assert.equal(e.x,3)
  assert.ok(Math.abs(e.y-1.955)<1e-9&&Math.abs(e.z+1.942)<1e-9)
  assert.ok(Math.abs(e.z-e.behind-(mark.z-mark.behind))<1e-9)
  assert.ok(Math.abs(e.z+e.ahead-(mark.z+mark.ahead))<1e-9)
  const off={...mark}
  assert.equal(imprint(off,p,hand.slice(6)),false)
  assert.deepEqual(off,mark)
})

test('a matching normal beyond a real opening gets a new scratch and a new dust shower',()=>{
  const a={...mark},b={...mark,id:2,at:1.071,z:-.14,behind:.26,ahead:2.61}
  assert.equal(trailLink(a,b),false)
  assert.equal(trailLink({...a,ahead:1.25},b),true)
  const film=new Float32Array(capacity*16)
  const n=rubPath(film,{elapsed:1.19,moments:[a,b]},{x:3,y:2,z:-1})
  assert.equal(n,2)
  for(let i=0;i<n;i++){
    const k=16*i
    const reach=Math.abs(film[k+10])*film[k+3]
    const low=film[k+2]-reach,high=film[k+2]+reach
    assert.ok(high<=a.z+a.ahead+.0001||low>=b.z-b.behind-.0001)
  }
  const bits=new Float32Array(64*12)
  const count=spall(bits,0,64,0,b,2,a)
  assert.ok(count>0)
  for(let i=0;i<count;i++)assert.ok(bits[12*i+2]>-.4)
})
