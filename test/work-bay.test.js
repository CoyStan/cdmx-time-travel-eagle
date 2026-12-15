import test from 'node:test'
import assert from 'node:assert/strict'
import {cover,workBay,intersect,support} from '../src/native/clearance.js'
import {bodyLoad,braceCorner} from '../src/native/impacts.js'
import {underLintel} from '../src/native/instinct.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
function house(yaw,{sill=.46,head=2.634,reveal=1.68}={}){
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const loc=(u,v)=>[14+c*u+s*v,8-s*u+c*v]
  const space=cover()
  const lintel=workBay(space,loc,yaw,{base:1.6,u:.84,front:0,width:9.7,depth:5.8,height:3.25,
    offset:-.615,span:4.8,reveal,sill,head})
  const all=space.query([],14,2,8,25)
  const eye=(u,h,v)=>{
    const [x,z]=loc(u+.225,v)
    return [x,h+1.6,z]
  }
  function hit(u,h,v,U,H,V,r=.389,ry=.219){
    const out={at:1}
    for(const o of all)intersect(out,o,...eye(u,h,v),c*U+s*V,H,-s*U+c*V,r,ry)
    return out
  }
  return {all,eye,hit,lintel}
}

test('swept chest can enter the work bay, hit the timber door and reach side walls on all facings',()=>{
  for(const yaw of [0,Math.PI/2,-Math.PI/2,Math.PI,.57]){
    const {hit}=house(yaw)
    assert.ok(!hit(0,1.43,1,0,0,-2).o)
    const door=hit(0,1.43,1,0,0,-4)
    close(door.at,(1+1.68-.389)/4)
    close(door.nx,Math.sin(yaw))
    close(door.nz,Math.cos(yaw))
    for(const sign of [-1,1]){
      const wall=hit(sign*3.1,1.43,1,0,0,-4)
      close(wall.at,(1-.389)/4)
      const side=hit(0,1.43,-.76,sign*4,0,0)
      close(side.at,(2.4-.389)/4)
      close(side.nx,-sign*Math.cos(yaw))
      close(side.nz,sign*Math.sin(yaw))
    }
  }
})

test('the ceiling, raised threshold and outer roof are continuous even on the seams',()=>{
  for(const yaw of [0,Math.PI/2,.91]){
    const {hit,eye,all,lintel}=house(yaw)
    const up=hit(0,1.41,-.931,0,2,0)
    assert.equal(up.o,lintel)
    close(up.at,(2.634-.219-1.41)*.5)
    close(up.ny,-1)
    close(hit(0,1.41,-.931,0,-2,0).at,(1.41-.46-.219)*.5)
    close(support(all,...eye(0,1.41,-.931)),2.06)
    for(const u of [-3,-2.4,0,2.4,3])for(const z of [-5,-1.68,-1.2,-.02]){
      close(support(all,...eye(u,3.88,z)),4.85)
      close(hit(u,3.88,z,0,-2,0).at,(3.88-3.25-.219)*.5)
    }
  }
})

test('upper work rooms share the floor with the terrace and shallow doors still stop the breast',()=>{
  const {all,hit}=house(-Math.PI/2,{sill:0,reveal:.534})
  assert.equal(all.length,4)
  assert.ok(all.every(o=>o.hi>o.lo&&o.w>0&&o.d>0))
  close(hit(0,1,1,0,0,-2).at,(1+.534-.389)/2)
})

test('an incoming vault can climb above the shop while a descending wing still sees the opening',()=>{
  const bar={s:-1,c:0,lo:5.12,lintel:true}
  const p={y:4.03}
  assert.equal(underLintel(bar,p,5.72,.63,.53,-.85),false)
  assert.equal(underLintel(bar,p,-4.5,.63,.53,-.85),true)
  assert.equal(underLintel(bar,p,5.72,.035,.53,-.85),true)
  assert.equal(underLintel(bar,p,5.72,.25,-1,0),true)
  assert.equal(underLintel({...bar,lintel:false},p,0,.3,-1,0),false)
})

test('a direct push out of a recessed bay clears an exterior post without gaining energy or changing a clear exit',()=>{
  for(const yaw of [0,-Math.PI/2,.72])for(const steer of [-1,1]){
    const {hit,eye,all}=house(yaw,{reveal:1.72})
    const face=hit(0,1.18,1,0,0,-5),back=face.o
    const {nx,nz}=face
    close(back.reveal,1.72)
    const [x,y,z]=eye(0,1.18,-1.72+.391)
    const p={x,y,z}
    const pass=bodyLoad(back,face,-20*nx,0,-20*nz,steer,1.44)
    const v=Math.hypot(pass.vx,pass.vz)
    const {vx,vz}=pass
    const column=cover().post(x+3.59*vx/v,y-1.18,z+3.59*vz/v,.131,2.88)
    const neighbours=[...all,column]
    const blocked=attempt=>{
      const flat=Math.hypot(attempt.vx,attempt.vz)
      return intersect({at:1},column,x,y,z,4.2*attempt.vx/flat,0,4.2*attempt.vz/flat,.389,.219)
    }
    assert.ok(blocked(pass))
    braceCorner(pass,face,back,p,all,steer)
    close(pass.vx,vx);close(pass.vz,vz)
    braceCorner(pass,face,back,p,neighbours,steer)
    assert.equal(blocked(pass),false)
    assert.equal(pass.side,steer)
    assert.ok(pass.vx*nx+pass.vz*nz>0)
    assert.ok(Math.hypot(pass.vx,pass.vz)<=v+1e-7)
  }
})
