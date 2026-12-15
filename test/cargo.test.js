import test from 'node:test'
import assert from 'node:assert/strict'
import {readHull,transfer} from '../src/native/hulls.js'
import {entrainKeel,railFilm,railRecords} from '../src/native/rail-film.js'
import {cargoParts} from '../src/native/cargo-parts.js'
import {cargoPose,cargoWaves,clearCargo,jettison,placeCargo,tagCargo} from '../src/native/cargo.js'
import {instances} from '../src/native/scene.js'
import {STRIDE} from '../src/native/materials.js'
import {boatSpray} from '../src/native/boat-spray.js'
const {cos,sin,abs,hypot}=Math
const close=(x,y,epsilon=1e-6)=>assert.ok(abs(x-y)<epsilon,x+' vs '+y)
function craft(kind=3,a=0,moored=false){
  const b={id:9,kind,a,speed:1.2,size:.96,x:42,z:-15,moving:1,moored}
  const s={elapsed:5}
  clearCargo(s)
  const c=cos(a),u=sin(a)
  const q=transfer(b,b.x-.514*c,.5,b.z+.514*u,24*c,0,-24*u,24)
  Object.assign(q,{at:s.elapsed,id:14})
  return {b,q,s}
}
function path(p,dt){
  const frame=new Float64Array(20)
  cargoPose(frame,0,p,p.start+dt)
  const center=[0,4,8].map(j=>frame[j]*p.x+frame[j+1]*p.y+frame[j+2]*p.z+frame[j+3])
  return {frame,center}
}

test('Every boat tier gets unambiguous part indices and leaves the paddle tag alone',()=>{
  let total=0
  for(const [i,{layers,parts}] of cargoParts.entries()){
    total+=parts.length
    for(const [j,[nv]] of layers.entries()){
      const vertices=new Uint8Array((nv+2)*STRIDE),view=new DataView(vertices.buffer)
      const name='dugout'+i+j
      for(let k=1;k<=nv;k++)view.setInt16(k*STRIDE+28,7,true)
      const n=tagCargo({models:{[name]:{nv,v:1}}},vertices)
      const keys=new Set()
      let count=0
      for(let k=1;k<=nv;k++){
        const id=view.getInt16(k*STRIDE+30,true)
        assert.equal(view.getInt16(k*STRIDE+28,true),7)
        assert.ok(id>=0&&id<=parts.length)
        if(id)count++
        keys.add(id)
      }
      assert.equal(n,count)
      assert.ok(n&&n<nv)
      if(j===0)assert.equal(keys.size,1+parts.length)
      assert.equal(view.getInt16(30,true)+view.getInt16((nv+1)*STRIDE+30,true),0)
    }
  }
  assert.equal(total,550)
})

test('An oblique toss is rotation invariant and stays rigid through ballistic flight and water entry',()=>{
  for(let i=0;i<6;i++){
    const {s,b,q}=craft(i)
    const ref=jettison(s,b,q).cargo
    for(const yaw of [.157,1.57,-3.15,-4.609]){
      const {s,b,q}=craft(i,yaw)
      const {cargo,lost}=jettison(s,b,q)
      assert.equal(lost,cargoParts[i].parts.length)
      assert.ok(q.flip&&cargo.empty&&s.lostGoods===lost)
      assert.equal(jettison(s,b,q),undefined)
      const a=sin(yaw),c=cos(yaw)
      for(const [k,p] of cargo.items.entries()){
        const r=ref.items[k]
        close(r.vx,p.vx*c-p.vz*a)
        close(r.vz,p.vz*c+p.vx*a)
        close(r.vy,p.vy)
        close(r.water,p.water)
        close(p.splashX-b.x,c*(r.splashX-b.x)+a*(r.splashZ-b.z))
        close(p.splashZ-b.z,c*(r.splashZ-b.z)-a*(r.splashX-b.x))
        assert.equal(path(p,-.03).frame[12],0)
        for(const t of [0,.12,p.water,p.water+1.83]){
          const {frame,center:[x,y,z]}=path(p,t)
          assert.equal(frame[12],1)
          for(const j of [0,4,8])close(hypot(...frame.slice(j,j+3)),p.size)
          if(t<=p.water)close(y,p.py+p.vy*t-4.905*t*t)
          if(t===p.water){close(x,p.splashX);close(z,p.splashZ)}
          if(t>p.water)assert.ok(p.sinks?y< -3.9:abs(y)<.18)
        }
        assert.equal(path(p,p.life+.01).frame[12],-1)
      }
    }
  }
})

test('A wing brush leaves a harvest intact. A heavy near miss on the rail spills loose fruit only once',()=>{
  const {s,b,q}=craft(0,0,true)
  assert.ok(!q.flip)
  assert.equal(jettison(s,b,{...q,wing:-1}),undefined)
  assert.equal(jettison(s,b,{...q,force:.3,roll:.29}),undefined)
  const first=jettison(s,b,{...q,force:.82,roll:.77})
  assert.ok(first.lost>0&&first.cargo.remaining>0)
  const kept=first.cargo.items.map(Boolean)
  const second=jettison(s,b,{...q,flip:true,at:8,id:33})
  assert.equal(second.lost,first.cargo.remaining)
  for(const [i,p] of first.cargo.items.entries())if(p)assert.equal(p,second.cargo.items[i])
  assert.deepEqual(first.cargo.items.map(Boolean),kept)
  assert.equal(s.lostGoods,cargoParts[0].parts.length)
  assert.equal(s.freight.size,1)
  clearCargo(s)
  assert.ok(!s.lostGoods&&!s.freight.size&&!b.cargo)
})

test('Splash locations, prior transforms and cutoffs survive pauses and backward seeks at different rates',()=>{
  const {s,b,q}=craft()
  const {cargo}=jettison(s,b,q)
  const scene=instances({models:{test:{min:[-1,0,-3],max:[1,1,3],behavior:3}}})
  scene.reserve('test',1)
  const {values,bounds,count}=scene.seal(),first=cargo.items[0]
  function sample(time,fps){
    scene.reset()
    const owner=scene.place('test',b.x,0,b.z)
    const reach=bounds[3]
    placeCargo(scene,b,owner,time,1/fps)
    if(time>cargo.until)return assert.equal(values[19],-1)
    assert.equal(values[19],count)
    close(bounds[3],reach+11)
    const copy=[]
    scene.upload({write:(target,v,offset)=>copy.push([target,v.length,offset])},'poses','boxes')
    assert.deepEqual(copy.at(-1),['poses',cargo.items.length*40,80])
    const expected=new Float32Array(40)
    for(const [i,p] of cargo.items.entries()){
      cargoPose(expected,0,p,time)
      cargoPose(expected,20,p,time-1/fps)
      for(const k of [0,20]){
        const j=(count+2*i)*20+k
        assert.equal(values[j+12],expected[k+12])
        if(expected[k+12]===1)assert.deepEqual(values.slice(j,j+13),expected.slice(k,k+13))
      }
    }
  }
  for(const fps of [30,60,120,Infinity])for(const t of [5.015,6.5,10,cargo.until+.001,5.133,5.51])sample(t,fps)
  s.elapsed=first.start+first.water+.02
  const waves=[]
  cargoWaves(s,waves,0)
  assert.equal(waves.length,0)
  cargoWaves(s,waves,1/60)
  assert.ok(waves.length&&waves.length<=5)
  close(waves[0].x,first.splashX)
  close(waves[0].z,first.splashZ)
})

test('A capsize sweeps the rail before the load falls. Each splash follows its object through a rewind',()=>{
  const first=48,slots=3968,start=slots-59
  const air=()=>new Float32Array(first+12*slots).fill(-999)
  for(let type=0;type<9;type++){
    const {s,b,q}=craft(type,1.468)
    const {cargo}=jettison(s,b,q)
    const spill={id:15,at:q.at,kind:'spill',craft:b.id,hull:q.id}
    const a=air(),c=air()
    const rail={...q,kind:'capsize',x:b.x,z:b.z}
    const n=boatSpray(a,first,slots,start,rail,q.at,s)
    assert.ok(n>350&&n<=516)
    assert.equal(boatSpray(c,first,slots,start,{...rail,wing:-1},q.at,s),0)
    const m=boatSpray(c,first,slots,start,spill,q.at,s)
    assert.ok(m>=cargo.items.length&&m+n<slots-2250)
    assert.ok(c.every(Number.isFinite))
    assert.equal(c[first-1],-999)
    const rewind=air()
    const copy={replay:{actors:{[b.id]:{cargo}}}}
    assert.equal(boatSpray(rewind,first,slots,start,spill,q.at,copy),m)
    assert.deepEqual(rewind,c)
    for(let i=0;i<m;i++){
      const k=first+12*((start+i)%slots)
      assert.ok(cargo.items.some(p=>{
        const lag=c[k+3]-p.start-p.water
        return lag>=-.00001&&lag<.07101&&hypot(c[k]-p.splashX,c[k+2]-p.splashZ)<1.161*p.radius
      }))
    }
  }
})

test('The first spray and torn marigolds rewind with the loaded boat and share the same wrapped slots',()=>{
  const first=36,slots=580,start=533
  const empty=()=>new Float32Array(first+slots*12+8).fill(-777)
  for(const yaw of [-1.31,0,1.96]){
    const {s,b,q}=craft(3,yaw)
    const {cargo}=jettison(s,b,q)
    const e={...q,kind:'capsize',x:b.x,z:b.z}
    const live=empty(),copy=empty(),bare=empty()
    const n=boatSpray(live,first,slots,start,e,q.at,s)
    assert.equal(boatSpray(bare,first,slots,start,e,q.at,{}),n)
    assert.equal(boatSpray(copy,first,slots,start,e,q.at,{replay:{actors:{[b.id]:{cargo}}}}),n)
    assert.deepEqual(copy,live)
    assert.ok(live.every(Number.isFinite))
    let petals=0,recoil=0
    for(let i=0;i<slots;i++){
      const j=first+12*((start+i)%slots)
      if(i>=n){assert.equal(live[j],-777);continue}
      if(live[j+11]===10){
        petals++
        assert.notEqual(bare[j+11],10)
        assert.ok(cargo.items.some(p=>p?.kind==='flower'&&
          live[j+3]>p.start+.0119&&live[j+3]<p.start+.0981))
      }else if(live[j+3]<e.at+.035)recoil++
    }
    assert.ok(recoil>50&&petals>8&&recoil+petals<n*.4)
    assert.equal(live[first-1],-777)
    assert.equal(live[first+12*slots],-777)
  }
})

test('Air trapped along the rolling keel follows the two rails without doubling the impulse',()=>{
  for(let kind=0;kind<9;kind++){
    const {b,q}=craft(kind,kind*1.731)
    const e={...q,kind:'capsize',x:b.x,z:b.z}
    const s={elapsed:e.at+e.period*.48,moments:[e]}
    const sheets=new Float32Array(railRecords*12).fill(NaN)
    railFilm(sheets,e,e.at,readHull)
    assert.ok(sheets.every(Number.isFinite))
    const out=[]
    entrainKeel(out,s,0)
    assert.equal(out.length,0)
    entrainKeel(out,s,1/30)
    assert.equal(out.length,2)
    for(const rail of out){
      assert.equal(rail.amplitude,0)
      assert.ok(rail.foam>.1)
      assert.ok(hypot(rail.x-rail.fromX,rail.z-rail.fromZ)>3.8)
    }
    const rewind=[]
    s.elapsed+=2
    entrainKeel(rewind,s,1/120)
    assert.equal(rewind.length,0)
    s.elapsed=e.at+e.period*.48
    entrainKeel(rewind,s,1/120)
    assert.deepEqual(rewind,out)
  }
})
