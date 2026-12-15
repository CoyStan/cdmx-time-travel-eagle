import test from 'node:test'
import assert from 'node:assert/strict'
import {crossings,formation,pathAt} from '../src/native/waders.js'
import {westernFlight,approach,disperse} from '../src/native/flush.js'

function stage(){
  const models={bank_flight0:{},bank_flight1:{}}
  const scene={pack:{models},reserve(){},place(name,x,y,z,yaw,w,h,d,tint,range,mask,lo,motion){
    frames.push([x,y,z,yaw,w,...tint,...motion])
  }}
  const render=crossings(scene,19,[westernFlight])
  let frames
  return (s,t)=>{
    s.elapsed=t
    s.p.x=-753.35+t*s.vx
    frames=[]
    assert.equal(render(3+t,s.p,s,true),7)
    return frames
  }
}
const pilot=()=>({manual:true,p:{x:0,y:.29,z:48},elapsed:0,vx:22.65,vy:0,vz:0,speed:22.65,moments:[],sequence:0})

test('the close approach splits a single formation and the same birds reform on their original phase',()=>{
  const render=stage()
  const s=pilot(),before=pilot()
  before.manual=false
  let closest=100,gap=100,up=0,spread=0,turn=0
  const frames=[]
  for(let i=0;i<=300;i++){
    const t=i/30,rows=render(s,t),base=render(before,t)
    frames.push(rows)
    for(let j=0;j<rows.length;j++){
      const [x,y,z,yaw]=rows[j]
      assert.ok(rows[j].every(Number.isFinite))
      closest=Math.min(closest,Math.hypot(x-s.p.x,y-s.p.y,z-s.p.z))
      up=Math.max(up,y-base[j][1])
      spread=Math.max(spread,Math.hypot(x-base[j][0],z-base[j][2]))
      turn=Math.max(turn,Math.abs(yaw-base[j][3]))
      for(let k=0;k<j;k++)gap=Math.min(gap,Math.hypot(x-rows[k][0],y-rows[k][1],z-rows[k][2]))
    }
    if(t<.5||t>8.1)assert.deepEqual(rows,base)
  }
  assert.equal(s.moments.length,1)
  const [alarm]=s.moments
  assert.equal(alarm.kind,'flight')
  assert.ok(alarm.at>.6&&alarm.at<2.4)
  assert.ok(closest>1.4&&gap>1.35)
  assert.ok(up>.59&&spread>2.14&&turn>.26)
  // A backwards seek can be presented in any order.
  const replay={...pilot(),replay:{},moments:[alarm]}
  for(const i of [96,47,121,53,100,21,130,235,77,15,67])
    assert.deepEqual(render(replay,i/30),frames[i])
  assert.equal(replay.moments.length,1)
})

test('a distant pass or an eagle peeling away leaves the formation untouched',()=>{
  const s=pilot(),render=stage()
  s.p.z=72
  for(let i=0;i<300;i++)render(s,i/60)
  assert.equal(s.moments.length,0)
  const q=formation([westernFlight])[0]
  pathAt(q,6.2)
  s.p={x:q.x+6,y:q.y,z:q.z}
  assert.equal(approach(s,q,6.2),undefined)
})

test('the reaction above town keeps the horizontal footprint and climbs',()=>{
  const q=formation()[0],t=q.time
  pathAt(q,t)
  const {x,y,z}=q
  disperse(q,{at:0,high:q.shore,seam:0,force:1,offset:0,lead:.91},1.46)
  assert.equal(q.x,x)
  assert.equal(q.z,z)
  assert.ok(q.y>y+1.51)
})
