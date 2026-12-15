import test from 'node:test'
import assert from 'node:assert/strict'
import {spall,chipLoad,trailLink,eddy} from '../src/native/spall.js'
import {rubPath,capacity} from '../src/native/rub-path.js'
const wall={kind:'scuff',id:11,at:2,fixed:true,surface:'wall',force:.235,side:1,x:3,y:1,z:0,nx:1,ny:0,nz:0,vx:0,vy:0,vz:20,closing:1}
const earlier={...wall,at:1.925,z:-1.5,id:10}
const kick={...wall,force:.78}
const crash={...wall,kind:'strike',grade:'hard',closing:18,vx:-18,vz:1,force:.84}
function grains(e,prev=earlier){
  const start=36,slots=64,offset=61
  const a=new Float32Array(start+slots*12+12).fill(-13)
  const n=spall(a,start,slots,offset,e,17,prev)
  assert.equal(a[start-1],-13);assert.equal(a.at(-12),-13)
  assert(a.every(Number.isFinite))
  return Array.from({length:n},(_,i)=>a.slice(start+12*((offset+i)%slots),start+12*((offset+i)%slots)+12))
}
test('an uninterrupted sliding contact sheds grains between measured successive poses',()=>{
  assert(trailLink(earlier,wall))
  const a=grains(wall)
  assert(a.length>=10&&a.some(p=>p[2]<-.65&&p[3]<16.99))
  assert(a.every(p=>p[0]>wall.x&&p[4]>0))
  assert.deepEqual(a,grains(wall))
})
test('a door, opposite wall and a backward seek never receive a connecting stroke',()=>{
  for(const before of [{...earlier,at:1.6},{...earlier,nx:-1},{...earlier,x:4},{...earlier,at:3},{...earlier,side:-1},{...earlier,force:.78}]){
    assert(!trailLink(before,wall));assert(grains(wall,before).every(p=>p[2]>-.2))
  }
})
test('one kick leaves a concentrated fan and a head-on impact has a distinct large footprint',()=>{
  assert.deepEqual([wall,kick,crash].map(chipLoad),[1,2,3])
  const a=grains(kick),b=grains(crash)
  assert(a.length>grains(wall).length&&b.length>a.length)
  assert(a.slice(0,12).every(p=>p[2]>-.13))
  assert(b.filter(p=>p[11]===6).length>a.filter(p=>p[11]===6).length)
  const q=new Float32Array(capacity*16)
  for(const e of [wall,kick,crash]){
    assert.equal(rubPath(q,{elapsed:2.1,moments:[e]},{x:0,y:0,z:0}),1)
    assert.equal(q[15],chipLoad(e));if(e===crash)assert(q[7]>.24)
  }
})
test('wet quay, moving and submerged surfaces stay in the original effects',()=>{
  for(const change of [{wet:true,y:.32},{submerged:true},{fixed:false},{surface:'boat'},{ny:.97},{vx:NaN}]){
    assert.equal(grains({...wall,...change}).length,0)
  }
})
test('a close pass lifts fines only beside a real exposed wall, independent of a mark',()=>{
  const s={p:{x:3,y:1,z:0},elapsed:1,wallAim:{solid:{kind:'wall',lo:0,hi:5},first:-2,end:6,skin:1,nx:1,nz:0,tx:0,tz:1},vx:0,vz:22}
  const a=new Float32Array(96)
  assert.equal(eddy(a,0,8,0,s,3,.016),3)
  assert(a.every(Number.isFinite));assert(a[8]<.012)
  assert.equal(rubPath(a,s,s.p),0)
  for(const change of [{wall:true},{wallAim:null},{replay:true},{vz:3},{wallAim:{...s.wallAim,first:2}}]){
    assert.equal(eddy(a,0,8,0,{...s,...change},3,.016),0)
  }
})
