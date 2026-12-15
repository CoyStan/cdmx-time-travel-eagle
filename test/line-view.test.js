import test from 'node:test'
import assert from 'node:assert/strict'
import {Camera} from '../src/native/math.js'
import {cover,intersect} from '../src/native/clearance.js'
import {lineAngle,lineRate,lineView} from '../src/native/line-view.js'
import {highlights} from '../src/native/replay.js'
const {sin,cos,min,max,PI}=Math

test('the camera can look back down an occupied room from either end while rewinding without moving a bystander',()=>{
  for(const dir of [1,-1])for(const angle of [0,1.173]){
    const scene=cover(),c=cos(angle),s=sin(angle)
    const place=(u,v,y,w,h,d)=>scene.block(u*c+v*s,y,-u*s+v*c,w,h,d,angle)
    for(const sign of [-1,1]){
      for(const side of [-1,1])place(1.948*side,10*sign,0,2.02,5,.29)
      place(0,10*sign,0,1.89,2.42,.31)
      place(0,10*sign,4.31,1.89,.69,.31)
      place(3*sign,0,0,.21,5,20)
    }
    place(0,0,4.7,6,.31,20)
    const people=Object.freeze([Object.freeze({x:-1.3*c,z:1.3*s,y:3.74,r:.4})])
    const point=t=>({x:(1.5-t)*20*dir*s,z:(1.5-t)*20*dir*c,y:3.32})
    const take={first:0,end:3,point,crowd:()=>people}
    const ground={cover:scene},camera=new Camera()
    const rec=t=>{const {x,y,z}=point(t);return [x,y,z]}
    const e={kind:'window',entry:rec(1),exit:rec(2),pass:1,at:2,metres:20,room:1,side:dir}
    const w=lineAngle(e,take,ground)
    function read(t){
      const p=point(t),u={p,vx:-20*dir*s,vy:0,vz:-20*dir*c,elapsed:t}
      lineView(e,w,camera,u,0)
      const q=camera.position,objects=[]
      scene.query(objects,q.x,q.y,q.z,4)
      assert.ok(q.distanceTo(p)>1.95)
      assert.ok(dir*((q.x-p.x)*s+(q.z-p.z)*c)<-1.72)
      for(const o of objects)
        assert.ok(!intersect({at:1},o,p.x,p.y,p.z,q.x-p.x,q.y-p.y,q.z-p.z,.123))
      return [q.x,q.y,q.z,camera.fov,...camera.rotation.array()]
    }
    const first=[]
    for(let i=0;i<=128;i++)first.push(read(w.from+(w.to-w.from)*i/128))
    for(let i=128;i>=0;i--)assert.deepEqual(read(w.from+(w.to-w.from)*i/128),first[i])
    assert.ok(lineRate(e,1)<lineRate(e,1.5))
  }
})
test('a rotation in a cul-de-sac has a single unobstructed view through the whole swing',()=>{
  const a=PI/2
  const point=t=>{
    const h=max(0,min(1,(t-1)/.34))*a
    return {x:3.93*(cos(h)-1)-max(0,t-1.34)*18,z:-3.93*sin(h)+max(0,1-t)*18,y:.36}
  }
  const scene=cover()
  scene.block(0,-2,-6,24,8,1)
  scene.block(2,-2,1,1,7,15)
  const ground={cover:scene},camera=new Camera()
  const take={first:.4,end:2.3,point,crowd:()=>[]}
  const e={kind:'corner',at:1.407,start:1,turn:a,heading:0,side:1}
  const frame=lineAngle(e,take,ground)
  let prior
  for(let t=frame.from;t<=frame.to;t+=.008){
    const p=point(t)
    lineView(e,frame,camera,{p,vx:-17,vy:0,vz:0,elapsed:t},0)
    assert.ok(camera.position.distanceTo(p)>2.55)
    if(prior)assert.ok(camera.position.distanceTo(prior)<.24)
    prior=camera.position.clone()
  }
})
test('a loaded wall and immediate push share a shot but a second push and the two houses stay distinct',()=>{
  const wall={kind:'wall',at:1,side:1},push={kind:'push',at:1.19,side:1}
  const move=[push,{kind:'push',at:1.43,side:-1},{kind:'window',at:2.09},{kind:'window',at:2.94},{kind:'corner',at:3.3}]
  assert.deepEqual(highlights([wall,...move],push),[null,...move])
})
