import test from 'node:test'
import assert from 'node:assert/strict'
import {marketRooms} from '../src/native/market-rooms.js'
import {resetOpenings} from '../src/native/openings.js'
import {layout,pose,reeds,partReeds} from '../src/native/cane.js'
const racks=marketRooms.map(layout).filter(Boolean)
const {sin,cos,hypot,abs}=Math
const near=(a,b)=>assert.ok(abs(a-b)<1e-8,`${a} vs ${b}`)
function crossing(q,dir,rate,u=0,y=q.top-.51*q.h){
  const room={...q.r,s:q.s,c:q.c,half:q.r.depth/2}
  const step=dir*31/rate
  const d=-dir*.475+step*.518
  const s={sequence:0,moments:[],elapsed:1,manual:true,speed:31,vx:q.s*dir*31,vy:0,vz:q.c*dir*31,
    p:{x:q.x+u*q.c+d*q.s,z:q.z-u*q.s+d*q.c,y:y-.024}}
  resetOpenings(s)
  const args=[s,room,q.side*(room.half-.104)+d,step,1/rate,step*q.s,0,step*q.c]
  return {args,s}
}
test('fitted to actual opposing jambs and openings only',()=>{
  assert.equal(racks.length,7)
  for(const q of racks){
    const o=q.side>0?q.r.front:q.r.back
    near((q.x-q.r.x)*q.c-(q.z-q.r.z)*q.s,o.u)
    near((q.x-q.r.x)*q.s+(q.z-q.r.z)*q.c,q.side*(q.r.depth*.5-.104))
    assert.equal(q.knots.length,6)
    for(let j=0;j<15;j++){
      assert.ok(q.rows[j].y>q.bottom&&q.rows[j].y<q.top)
      let last=-q.w
      for(let k=0;k<5;k++){
        const [x,y,z,dx,dy,dz,len]=pose(q,j,k,null,0)
        near(last,x-len*.5)
        near(y,q.rows[j].y)
        last=x+len*.5
      }
      near(last,q.w)
    }
  }
})
test('one event in both directions at four substep rates, preserving pilot velocity and position',()=>{
  for(const q of racks)for(const side of [-1,1])for(const rate of [15,30,60,120]){
    const {args,s}=crossing(q,side,rate,.071)
    const before=[s.vx,s.vy,s.vz,s.speed,s.p.x,s.p.y,s.p.z]
    const e=partReeds(...args)
    assert.ok(e&&e.weave)
    assert.equal(e.kind,'shutter')
    assert.equal(e.side,q.side)
    near(e.u,.071);near(e.closing,side*31)
    near(e.x,q.x+.071*q.c);near(e.z,q.z-.071*q.s)
    assert.equal(e.room,q.r.id)
    assert.equal(partReeds(...args),undefined)
    assert.equal(s.moments.length,1)
    assert.deepEqual([s.vx,s.vy,s.vz,s.speed,s.p.x,s.p.y,s.p.z],before)
    resetOpenings(s)
    assert.equal(s.caneScreens.size,0)
    assert.ok(partReeds(...args))
  }
})
test('a solid face, a lintel skim, a flyby and non-interactive travel leave the weave alone',()=>{
  for(const q of racks){
    for(const [u,y] of [[q.w+.1,q.bottom+.6],[-q.w-.1,q.top-.22],[0,q.top+.02],[0,q.bottom]]){
      const {args}=crossing(q,-1,30,u,y)
      assert.equal(partReeds(...args),undefined)
    }
    const {args,s}=crossing(q,1,60)
    s.manual=false
    assert.equal(partReeds(...args),undefined)
    s.manual=true
    args[2]+=1.1
    assert.equal(partReeds(...args),undefined)
  }
})
test('radial opening, held jambs, neutral rewind and finite axes',()=>{
  for(const q of racks)for(const dir of [-1,1]){
    const e=partReeds(...crossing(q,dir,60).args)
    for(let i=0;i<15;i++)for(let k=0;k<5;k++){
      assert.deepEqual(pose(q,i,k,e,-.043),pose(q,i,k,null,0))
      const first=pose(q,i,k,e,.183)
      assert.ok(dir*first[2]>.01)
      for(const t of [48,1.29,.7,.146,.01,0]){
        const [u,y,v,a,b,c,len]=pose(q,i,k,e,t)
        assert.ok(Number.isFinite(u+y+v+len)&&len>=0)
        near(hypot(a,b,c),1)
        if(!k||k===4){
          const d=k?1:-1
          near(u+d*.5*len*a,d*q.w)
          near(y+d*.5*len*b,q.rows[i].y)
          near(v+d*.5*len*c,q.rows[i].z)
        }
      }
      assert.deepEqual(pose(q,i,k,e,.183),first)
    }
  }
})
test('draw reservations bound nearby pieces, include live shadows and reflect both intact and split positions',()=>{
  const models=Object.fromEntries(['courts_lath0','courts_lath1','courts_lath2','courts_tie'].map(k=>[k,{}]))
  const caps={},calls={}
  let axes=0
  const scene={pack:{models},reserve(key,n){caps[key]=n},
    place(k,x,y,z,yaw,w,h,d,tint,far,mask){
      assert.ok(Number.isFinite(x+y+z+tint));assert.equal(mask,19)
      calls[k]=(calls[k]||0)+1
      assert.ok(calls[k]<=caps[k]);return axes
    },
    align(i,...v){
      assert.ok(v.every(Number.isFinite))
      assert.ok(hypot(...v.slice(0,3))>.0001)
      for(let a=0;a<3;a++)for(let b=a+1;b<3;b++)
        near(v[a*3]*v[b*3]+v[a*3+1]*v[b*3+1]+v[a*3+2]*v[b*3+2],0)
      axes++
    }}
  const render=reeds(scene,{flyThroughs:marketRooms})
  const q=racks[0],{s,args}=crossing(q,1,60)
  partReeds(...args)
  for(const seconds of [-.23,.1,.39,1.,2.]){
    for(const k in calls)calls[k]=0
    axes=0;s.elapsed=1+seconds
    render(s,{x:q.x,z:q.z,y:q.top})
    assert.ok(axes>114)
  }
  axes=0
  render(s,{position:{x:-8600,z:-2400,y:80}})
  assert.equal(axes,0)
})

import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
test('packed game contains the exact names consumed by the screen renderer',()=>{
 const raw=gunzipSync(readFileSync(new URL('../public/art/rush.bin.gz',import.meta.url)))
 const q=JSON.parse(raw.subarray(4,4+raw.readUInt32LE(0)))
 const models=Object.fromEntries(q.models.map(m=>[m.name,m]))
 let calls=0
 reeds({pack:{models},reserve(key,n){assert.ok(models[key]&&models[key].ne>0&&n>0);calls++}},{flyThroughs:marketRooms})
 assert.equal(calls,4)
})
