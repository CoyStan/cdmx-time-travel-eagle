import test from 'node:test'
import assert from 'node:assert/strict'
import {fishery,wakeFish,swimPose} from '../src/native/shoals.js'
import {fishMesh,shoalLayout} from '../src/native/silversides.js'

const {abs,hypot,max}=Math
const pool={islands:[[-45,0,79,121],[45,0,79,121]]}
function all(){
  const a=[]
  fishery(pool).nearby(0,0,48,q=>a.push(q))
  return a
}
const s={p:{x:0,y:-1.97,z:0},vx:0,vy:0,vz:-23,depth:1.97,speed:23,elapsed:2,waterRun:{}}
function startle(q){
  const a={...s,p:{x:q.x,y:q.y,z:q.z+2.15},nextShoal:0,shoals:[],flushed:0}
  wakeFish(a,fishery(pool))
  return a
}
function pose(q,f,e,t){
  const out=new Float64Array(12)
  swimPose(out,0,q,f,e,t)
  assert.ok(out.every(Number.isFinite))
  return out
}
test('schools belong to wet cells and survive a camera trip across the island',()=>{
  const a=all()
  assert.ok(a.length>=6)
  assert.ok(a.every(q=>abs(q.x)+q.space<5.5))
  fishery(pool).nearby(411,273,129,()=>{})
  assert.deepEqual(all(),a)
})

test('a skim, an overflight and a slow drift leave the schools alone',()=>{
  const q=all()[1]
  for(const patch of [{depth:.01},{waterRun:null},{speed:6},{p:{x:0,y:0,z:q.z-88}}]){
    const a={...s,p:{x:q.x,y:q.y,z:q.z+1.2},nextShoal:0,flushed:0,shoals:[],...patch}
    wakeFish(a,fishery(pool))
    assert.equal(a.flushed,0)
  }
  const a=startle(q)
  assert.ok(a.flushed>=q.fish.length)
  const original=a.shoals
  for(let j=0;j<74;j++){a.elapsed+=.008;wakeFish(a,fishery(pool))}
  assert.equal(a.shoals,original)
})

test('a shoal splits across the path, banks, regroups and never crosses the bank',()=>{
  let across=0,responded=0,peak=0
  for(const q of all()){
    const a=startle(q),e=a.shoals.find(e=>e.id===q.id)
    let left=0,right=0
    assert.ok(e)
    for(const fish of q.fish){
      const t=e.at+fish.delay
      assert.deepEqual(pose(q,fish,e,t-.004),pose(q,fish,null,t-.004))
      const shot=pose(q,fish,e,t+.238)
      assert.ok(shot[8]>.76)
      const calm=pose(q,fish,null,t+.238)
      if(shot[0]<calm[0]-.02)left++
      if(shot[0]>calm[0]+.02)right++
      let p
      for(let j=-1;j<=423;j++){
        const v=pose(q,fish,e,t+j/120)
        if(p){
          peak=max(peak,hypot(v[0]-p[0],v[1]-p[1],v[2]-p[2])*120)
          assert.ok(abs(v[4]-p[4])<.41)
        }
        assert.ok(abs(v[0])+.29<5.5)
        assert.ok(v[1]>-3.37&&v[1]<-.53)
        p=v
      }
      assert.deepEqual(pose(q,fish,e,t+3.51),pose(q,fish,null,t+3.51))
      assert.deepEqual(pose(q,fish,e,t+.238),shot)
      responded++
    }
    if(left&&right)across++
  }
  assert.ok(peak>2&&peak<5.86&&across>0&&responded>41)
})

test('the indexed body has a spine, forked tail and two pairs of lateral fins',()=>{
  const {vertices:v,indices:f}=fishMesh()
  assert.ok(f.length>=1400&&f.length%3===0)
  assert.equal(v.byteLength%shoalLayout[0].arrayStride,0)
  assert.equal(shoalLayout[1].arrayStride,24*4)
  assert.equal(shoalLayout[1].stepMode,'instance')
  assert.ok(f.every(i=>i<v.length/9)&&v.every(Number.isFinite))
  const tips=[]
  for(let j=0;j<v.length;j+=9){
    assert.ok(abs(hypot(v[j+3],v[j+4],v[j+5])-1)<1e-5)
    if(v[j+8]===1&&v[j+2]<-.551)tips.push(v[j+1])
  }
  assert.ok(tips.some(x=>x>.091)&&tips.some(x=>x<-.075))
})
