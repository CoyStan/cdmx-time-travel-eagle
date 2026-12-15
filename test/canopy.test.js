import test from 'node:test'
import assert from 'node:assert/strict'
import {canopy} from '../src/native/canopy.js'

function tree(x,z){
  const arms=[{root:[0,0,0],tip:[0,.21,0],radius:.062}]
  return {c:1,s:0,grove:{x,y:4,z,w:1,h:1,d:1,type:0,wind:0,shape:{arms}}}
}
const bird=()=>({p:{x:0,y:4,z:0},vx:0,vy:0,vz:-22,speed:22,elapsed:2,tuck:0})

test('the view can find a line around a branch halfway along the arm without crossing the wall',()=>{
  const s=bird(),wood=canopy(),prior=JSON.stringify(s)
  for(const dir of [-1,1]){
    wood.gather([tree(-dir*.03,2.24)],s,5)
    const ray=(p,x,y,z)=>x*dir<.01||y>0?.6:1
    const {side,high}=wood.opening({},s,0,0,4.48,ray,0,0,0)
    assert.ok(dir*side>0)
    assert.ok(high<=0)
    const r=4.48*Math.cos(high)
    assert.equal(wood.trace(s.p,r*Math.sin(side),4.48*Math.sin(high),r*Math.cos(side),.079),null)
  }
  assert.equal(JSON.stringify(s),prior)
})

test('the branch search can see a future crossing but leaves open sky and a blocked exit alone',()=>{
  const s=bird(),wood=canopy(),out={}
  wood.gather([tree(.01,-1.31)],s,5)
  wood.opening(out,s,0,0,4.48,()=>1,0,0)
  assert.ok(Math.abs(out.side)+Math.abs(out.high)>.05)
  wood.opening(out,s,0,0,4.48,()=>.27,0,0)
  assert.deepEqual(out,{side:0,high:0})
  wood.gather([],s,5)
  assert.deepEqual(wood.opening(out,s,0,0,4.48,()=>1,.19,.21),{side:0,high:0})
})

test('An approaching branch opens the chase arm away from the tree',()=>{
  const s=bird(),wood=canopy()
  function shift(x){
    assert.equal(wood.gather([tree(x,2.5)],s,5),1)
    return wood.clearance(s,0,0,4.48)
  }
  const left=shift(.215),right=shift(-.215)
  assert.ok(left<-.05&&right>.05)
  assert.ok(Math.abs(left+right)<1e-7)
  assert.equal(shift(1.47),0)
  assert.equal(wood.clearance(s,0,0,.71),0)
  assert.equal(wood.gather([],s,6),0)
  assert.equal(wood.clearance(s,0,0,4.48),0)
})

test('The longer line to an open wing needs extra space midway along the arm',()=>{
  const s=bird(),wood=canopy()
  wood.gather([tree(.63,2.73)],s,6)
  const open=wood.clearance(s,0,0,6.65)
  s.tuck=1
  assert.ok(open<-.02)
  assert.ok(wood.clearance(s,0,0,6.65)>open)
  assert.ok(wood.clearance(s,0,0,6.65,[-1.2,0,0,1.25,0,0])<-.02)
  assert.ok(wood.clearance(s,0,0,6.65,[-.37,0,0,.39,0,0])>open)
})

test('Occlusion probes choose the nearest ring in either direction and ignore a leaf card',()=>{
  const s=bird(),wood=canopy(),out={}
  const leaves={grove:{shape:{points:[{wood:false}]}}}
  assert.equal(wood.gather([tree(0,4),tree(0,1),leaves],s,4),2)
  assert.equal(wood.trace(s.p,0,0,5,0,out),out)
  assert.ok(Math.abs(out.along-.2)<.001)
  const back={x:0,y:4,z:5}
  assert.ok(wood.trace(back,0,0,-5,0,out))
  assert.ok(Math.abs(out.along-.2)<.001&&Math.abs(out.z-4)<.01)
  assert.equal(wood.trace(s.p,0,0,-5),null)
})
