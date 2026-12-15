import {test} from 'node:test'
import assert from 'node:assert/strict'
import {leafPattern,leaflets,touchLeaf,stripBox,placeStrip,sweptBox} from '../src/native/leaflets.js'
import {shedLeaves} from '../src/native/debris.js'
import {crownWind,windPoint} from '../src/native/foliage.js'
import {random} from '../src/native/math.js'

test('Opaque points use their indexed face for both canopy meshes and all sixteen species patterns',()=>{
  for(let tile=0;tile<16;tile++)for(const n of [6,8,12]){
    const data=leafPattern(tile,n)
    assert.equal(data,leafPattern(tile,n))
    assert.equal(data.length%6,0)
    assert.ok(data.length>768)
    for(let i=0;i<data.length;i+=6){
      const a=data[i],b=data[i+1],c=data[i+2]
      const columns=n===12?3:2
      assert.ok(a%columns<columns-1&&a>=0&&b<n&&b===a+columns+1&&(c===a+1||c===a+columns))
      assert.ok(data[i+3]>=0&&data[i+4]>=0&&data[i+5]>=0)
      assert.equal(data[i+3]+data[i+4]+data[i+5],1)
    }
  }
})

test('The same airspeed can miss, glance or hit according to the motion of the leaflet',()=>{
  const out={entry:2}
  assert.equal(touchLeaf(out,-.11,0,0,0,0,0,.071,.01),false)
  assert.equal(touchLeaf(out,-.02,0,0,-.13,0,0,.071,.01),false)
  assert.equal(touchLeaf(out,-.11,.073,0,.23,0,0,.071,.01),false)
  assert.equal(touchLeaf(out,-.11,.067,0,.23,0,0,.071,.01),true)
  assert.ok(out.closing>0&&out.closing<9)
  assert.equal(touchLeaf(out,-.11,0,0,.23,0,0,.071,.01),true)
  assert.ok(Math.abs(out.entry-.039/.23)<1e-6)
  assert.ok(Math.abs(out.closing-23)<1e-6&&out.nx===-1)
})

test('A moving wing passes through the transparent margin and catches the occupied triangle',()=>{
  const strip=[[-1,0,0],[1,0,0],[-1,1,0],[1,1,0]]
  const q={tree:{c:1,s:0,grove:{x:0,y:0,z:0,w:1,h:1,d:1,wind:0,type:0}},piece:{strip,
    pattern:[0,3,1,.1,.5,.4],strength:.83},index:17,type:0,radius:.71}
  const check=leaflets(),p={x:0,y:.5,z:.13},pose={p,speed:23}
  const events=new Float32Array(24),out={entry:2}
  const test=x=>check(out,q,p,0,0,-.26,[-1,0,0,x,0,0],[-1,0,0,x,0,0],pose,pose,0,0,1,.01,events)
  test(.6)
  assert.equal(out.entry,2)
  test(.8)
  assert.equal(out.side,1)
  assert.equal(out.index,17)
  assert.equal(out.support,1)
  assert.ok(out.entry>0&&out.entry<.5&&out.closing>24)
})

test('A rotating strip and a fast tuck stay inside the early rejection bounds',()=>{
  const r=random(1259)
  for(let i=0;i<128;i++){
    const strip=Array.from({length:8},()=>[r()*.66-.33,r(),r()*.66-.33,r()])
    const angle=r()*6.28
    const grove={x:r()*8,y:0,z:r()*8,type:i%6,w:1+r()*17,h:1+r()*15,d:1+r()*17,wind:r()*6.28}
    const o={c:Math.cos(angle),s:Math.sin(angle),grove},bounds={}
    placeStrip(bounds,stripBox(strip),o)
    const time=i*.56,wind=crownWind(grove,time)
    const p={x:grove.x,y:r()*grove.h,z:grove.z},s={p,speed:28}
    const points=new Float32Array([-.85,.4,0,.67,-.3,.03])
    const next=new Float32Array([-1.07,.3,.08,.9,-.21,-.11])
    const events=new Float32Array(24),box={}
    for(const point of strip){
      windPoint(box,point,o,wind,time,s,events,.977)
      assert.ok(box.x>=bounds.x0&&box.x<=bounds.x1&&box.y>=bounds.y0&&box.y<=bounds.y1&&box.z>=bounds.z0&&box.z<=bounds.z1)
    }
    const end={...p,z:p.z-.47}
    sweptBox(box,p,end,points,next,events,time)
    assert.ok(box.x0<=p.x+next[0]-.071&&box.y1>=p.y+points[1]+.071&&box.z0<=end.z+next[5]-.071)
  }
})

test('A light brush scatters less material. A hard clip sheds twigs. Replay preserves the fan',()=>{
  const event={id:12,x:1,y:2,z:3,vx:.2,vy:1,vz:-22,nx:0,ny:-1,nz:0,depth:.24}
  function emit(force,at,kind='branch'){
    const raw=new Float32Array(12*32)
    const n=shedLeaves(raw,12,30,29,{...event,force,kind},at)
    assert.ok(!raw.subarray(0,12).some(Boolean)&&!raw.subarray(-12).some(Boolean))
    assert.ok(raw.every(Number.isFinite))
    return Array.from({length:n},(_,i)=>raw.slice(12*(1+(i+29)%30),12*(2+(i+29)%30)))
  }
  const light=emit(.14,3),heavy=emit(.98,3),again=emit(.98,9)
  assert.ok(light.length<heavy.length)
  assert.equal(heavy.filter(q=>q[11]===5).length,2)
  assert.ok(light.every(q=>q[11]===4)&&emit(1,2,'leaves').every(q=>q[11]===4))
  for(let i=0;i<heavy.length;i++){
    assert.ok(Math.abs(again[i][3]-heavy[i][3]-6)<1e-6)
    assert.deepEqual(again[i].slice(4),heavy[i].slice(4))
  }
})
