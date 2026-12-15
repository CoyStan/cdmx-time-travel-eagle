import test from 'node:test'
import assert from 'node:assert/strict'
import {windPoint,swinging} from '../src/native/swing-contact.js'
import {suspend,drape} from '../src/native/hanging.js'
import {source} from '../src/native/scatter.js'
const {sin,cos,hypot}=Math

test('A return pass touches the moving hem in its swung position and misses its empty rest position',()=>{
  for(const yaw of [0,-1.13,2.681]){
    const s=sin(yaw),c=cos(yaw)
    const group={kind:'curtain',x:0,w:.43,pivot:{x:0,y:2,z:0,length:1.5},
      parts:[{id:0,kind:'curtain',start:0,end:3}]}
    const form={groups:[group],p:[-.22,.5,0,.22,.5,0,0,.91,0],flex:[0,0,0],faces:[0,1,2]}
    const site={s,c,x:-252.14,y:1.61,z:328.37,w:1.2,h:1.03,d:.749,form}
    const impulse={force:.889,x:site.x,y:site.y+.91,z:site.z,vx:19*s,vz:19*c}
    const pivot=group.pivot
    const row={pivot,base:source(site,pivot),at:0,until:2.68,swing:suspend(site,group,impulse),items:[]}
    const mesh=swinging(),time=.87,pose=new Float32Array(360),xyz=[]
    const state={p:{x:0,y:0,z:0},speed:19,elapsed:time}
    drape(pose,0,site,row,time,1)
    for(let i=0;i<3;i++)windPoint(xyz,i,form,site,group,row,pose,1,5,state.p)
    const [x,y,z]=[0,1,2].map(j=>(xyz[j]+xyz[j+3]+xyz[j+6])/3)
    assert.ok(hypot(x-site.x,z-site.z)>.46)
    const tip=(x,y,z)=>[0,0,0,0,0,0,0,0,0,x,y,z]
    const run=(a,b,d)=>{
      mesh.before(state)
      return mesh.sweep(site,0,row,state,5,1/120,tip(a-s*.148,b,d-c*.148),tip(a+s*.148,b,d+c*.148))
    }
    assert.ok(!run(site.x,site.y+.703*site.h,site.z))
    const hit=run(x,y,z)
    assert.equal(hit?.triangle,0)
    assert.equal(hit?.side,-1)
    assert.equal(hit?.probe,3)
    assert.ok(hit.time>.09&&hit.time<.89)
    assert.ok(Math.abs(hit.vx+hit.mx-s*.296*120)<1e-9)
    assert.ok(Math.abs(hit.vz+hit.mz-c*.296*120)<1e-9)
    assert.ok(Math.abs(hit.closing+hit.nx*hit.vx+hit.ny*hit.vy+hit.nz*hit.vz)<1e-8)
  }
})

test('Wind and downwash move only the loose vertices, with the same rest-space gust during a swing',()=>{
  const site={s:0,c:1,x:0,y:0,z:0,w:1,h:1,d:1},p=[.4,.5,0,.4,.5,0]
  const form={p,flex:[0,.34]},g={kind:'curtain',pivot:{x:0,y:1,z:0,length:.5}}
  const bird={x:0,y:.5,z:0,speed:19}
  const a=[],b=[],c=[]
  windPoint(a,0,form,site,g,null,[],0,2,bird)
  windPoint(a,1,form,site,g,null,[],0,2,bird)
  windPoint(b,1,form,site,g,null,[],0,2,{...bird,speed:0})
  assert.deepEqual(a.slice(0,3),p.slice(0,3))
  assert.ok(Math.abs(a[3]-b[3]-.34*.4*.546*Math.exp(-.496*.16))<1e-9)
  const pose=new Float64Array(360)
  const row={pivot:g.pivot,base:source(site,g.pivot),at:0,
    swing:suspend(site,{...g,x:0,w:.4},{x:.4,y:.5,z:0,vx:0,vz:9,force:.5})}
  drape(pose,0,site,row,0,1)
  windPoint(c,1,form,site,g,row,pose,1,2,bird)
  assert.deepEqual(a.slice(3),c.slice(3))
})
