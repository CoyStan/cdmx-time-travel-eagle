import test from 'node:test'
import assert from 'node:assert/strict'
import {sampleParcel,placeParcels} from '../src/native/parcels.js'
import {clearEncounters,touch,advanceResponses,moment,displacedWater} from '../src/native/encounters.js'
import {cover} from '../src/native/clearance.js'
import {burden} from '../src/native/loads.js'
import {packs} from '../src/native/pack-parts.js'
import {dot} from '../src/native/pieces.js'
import {scatterDust} from '../src/native/debris.js'

function aisle(kind,water=false){
  const p={id:46,size:1.031,width:.991,kind,lane:true,walker:true,job:0,drawX:1,drawZ:3,y:1.614,drawA:-.61,
    stop:.32,flinch:-.28,disturbance:.32,behavior:.75,flowX:.77,flowZ:.21,risk:.663,courage:.79,
    approach:.81,sample:-1,motion:[46,kind,2.07,.733]}
  const s={elapsed:3,speed:23,vx:17,vy:-.91,vz:-15}
  clearEncounters(s)
  const cap=burden(p)
  const solids=water?[]:[cover().bounds(-20,-20,20,20,p.y)]
  const hit=(wing=0,load=true)=>touch(s,{actor:p,kind:'crowd',load,x:cap.x,z:cap.z},
    cap.x-.16,cap.high-.128,cap.z+.09,wing,solids)
  return {p,s,hit,read:()=>s.parcels.get(p.id)}
}
function sample(q,i,time){
  const v=new Float64Array(20)
  sampleParcel(v,0,q,i,time)
  assert.ok(v.every(Number.isFinite))
  return v
}
function centre(m,p){
  return [0,4,8].map(j=>dot(m,j,p.x,p.y,p.z)+m[j+3])
}

test('A grazing feather catches an exposed layer. A second, central impulse leaves just one inventory.',()=>{
  for(const [kind,brush,all] of [[0,3,11],[6,1,4],[7,1,3]]){
    const {p,s,hit,read}=aisle(kind)
    assert.ok(hit(-1))
    const first=read()
    assert.equal(first.count,brush)
    assert.equal(s.dropped,brush)
    assert.ok(!hit(1))
    assert.equal(read(),first)
    s.elapsed+=.033
    assert.ok(hit())
    const q=read()
    assert.equal(q.mask,(1<<all)-1)
    assert.equal(s.lastTouch.dropped,all)
    assert.equal(s.touches,1)
    assert.equal(s.dropped,all)
    assert.equal(s.parcels.size,1)
    for(const [i,prev] of first.items.entries())if(prev)assert.equal(q.items[i],prev)
    assert.equal(first.count,brush)
    s.elapsed+=1.93
    advanceResponses(s,.01)
    assert.equal(s.packShards,kind===6?24:0)
    assert.equal(s.falling.size,0)
    clearEncounters(s)
    assert.equal(s.parcels.size+s.dropped+s.packShards,0)
    assert.ok(!p.response)
  }
})

test('A graze at an unladen shoulder changes posture without emptying the rack',()=>{
  for(const kind of [0,6,7,8]){
    const {p,s,hit}=aisle(kind===8?0:kind)
    p.kind=kind
    assert.ok(hit(1,false))
    assert.equal(s.touches,1)
    assert.equal(s.dropped,0)
    assert.ok(p.response.glancing)
  }
})

test('Each bowl stays whole to first contact. Its fragments continue at the same pose and settle on the street.',()=>{
  const {s,p,read,hit}=aisle(6)
  hit()
  const q=read()
  assert.equal(s.falling.size,4)
  assert.equal(s.shards,0)
  assert.equal(q.items.length,25)
  const bodies=new Set()
  const times=[]
  for(let i=0;i<24;i++){
    const {body,fragment}=q.items[i]
    const time=fragment.flight.start
    times.push(time)
    bodies.add(body)
    assert.ok(time-s.elapsed>.32&&time-s.elapsed<1.1)
    assert.equal(body.end.time,body.first)
    assert.equal(time,body.end.time+body.start)
    const before=sample(q,i,time-1e-7)
    assert.equal(before[12],1)
    assert.deepEqual(before,sample(q,i-i%6,time-1e-7))
    const split=sample(q,i,time)
    for(let k=0;k<12;k++)assert.ok(Math.abs(before[k]-split[k])<3e-6)
    const after=sample(q,i,time+1.76)
    assert.ok(centre(after,fragment.part)[1]>=p.y)
    assert.deepEqual(before,sample(q,i,time-1e-7))
    assert.equal(sample(q,i,body.start-1e-7)[12],0)
  }
  assert.equal(bodies.size,4)
  assert.equal(sample(q,24,s.elapsed+.33)[12],2)
  s.elapsed=Math.min(...times)-1e-7
  advanceResponses(s,.016)
  assert.equal(s.shards,0)
  s.elapsed+=2e-7
  advanceResponses(s,.016)
  assert.equal(s.shards,6)
  s.elapsed=Math.max(...times)+.03
  advanceResponses(s,.016)
  assert.equal(s.shards,24)
  assert.equal(s.broken,4)
  assert.equal(s.moments.filter(e=>e.kind==='bowl').length,4)
  advanceResponses(s,.016)
  assert.equal(s.shards,24)
})

test('Late frames preserve the real order of a cascade before the next wing contact',()=>{
  const {s,hit}=aisle(6)
  hit()
  const land=[...s.falling].map(e=>e.time).sort((a,b)=>a-b)
  s.elapsed=land[2]+1e-7
  moment(s,'wing',0,1,0)
  assert.equal(s.broken,3)
  s.elapsed=land.at(-1)+.01
  advanceResponses(s,.016)
  assert.deepEqual(s.moments.slice(1).map(e=>e.kind),['bowl','bowl','bowl','wing','bowl'])
  assert.deepEqual(s.moments.filter(e=>e.kind==='bowl').map(e=>e.at),land)
  assert.equal(s.sequence,6)
  for(let i=1;i<s.moments.length;i++){
    assert.ok(s.moments[i-1].at<=s.moments[i].at)
    assert.equal(s.moments[i].id,i+1)
  }
})

test('A bowl in open water sinks intact. Maize bobs above the surface.',()=>{
  for(const kind of [0,6]){
    const {hit,read,s}=aisle(kind,true)
    hit()
    const q=read()
    s.elapsed+=1.814
    advanceResponses(s,.016)
    assert.equal(s.falling.size+s.shards,0)
    assert.equal(s.moments.filter(e=>e.kind==='plop').length,q.count)
    const {body,fragment}=q.items[0]
    assert.ok(body.water&&!fragment)
    const m=sample(q,0,s.elapsed)
    const [,y]=centre(m,body.part)
    if(kind===0)assert.ok(Math.abs(y)<.06)
    else assert.ok(y<-.7)
  }
})

test('Water takes the weight of a whole pot. Its spray rewinds to the same drop as the wave.',()=>{
  for(const wet of [false,true]){
    const {hit,s}=aisle(6,wet)
    hit(1)
    const landing=[...s.falling][0]
    const samples=[]
    s.elapsed=landing.time-.0001
    advanceResponses(s,1/60)
    displacedWater(s,samples,1/60)
    assert.equal(samples.length,0)
    s.elapsed+=.0167
    advanceResponses(s,1/60)
    displacedWater(s,samples,1/60)
    const e=s.moments.at(-1)
    assert.equal(e.kind,wet?'plop':'bowl')
    assert.equal(samples.length,Number(wet))
    if(wet){
      assert.ok(samples[0].amplitude>.5&&samples[0].foam>0)
      assert.deepEqual([samples[0].x,samples[0].z],[e.x,e.z])
    }
    const a=new Float32Array(12*68),b=a.slice()
    const n=scatterDust(a,24,64,62,e,e.at)
    assert.equal(n,scatterDust(b,24,64,62,e,e.at))
    assert.deepEqual(a,b)
    assert.ok(n>=3&&n<64&&a.every(Number.isFinite))
    assert.ok(a.slice(0,24).every(x=>x===0)&&a.slice(66*12).every(x=>x===0))
    for(let i=0;i<n;i++){
      const j=24+(i+62)%64*12
      assert.equal(a[j+11],wet?0:6)
      assert.ok(a[j+3]>=e.at-1e-6&&a[j+3]<e.at+.031&&a[j+5]>0)
    }
    samples.length=0
    s.elapsed+=.31
    displacedWater(s,samples,1/60)
    assert.equal(samples.length,0)
  }
})

test('Packing frames for both exposures keeps the original gait and the hook on the same roll',()=>{
  const {s,p,hit,read}=aisle(7)
  hit(1)
  const values=new Float32Array(20*19),start=9
  const scene={fragments(i,n,r,step){
    assert.equal(i,7);assert.equal(n,8);assert.ok(r>8)
    assert.equal(step,p.motion[3])
    return {values,start}
  }}
  const q=read()
  assert.equal(q.mask,4)
  assert.equal(q.items.length,packs[7].parts.length)
  placeParcels(scene,7,p,q,s.elapsed+.081,.033)
  assert.ok(Math.abs(values[start*20+19]-p.motion[3])<1e-6)
  assert.equal(values[start*20+12],0)
  assert.equal(values[(start+4)*20+12],1)
  assert.equal(values[(start+5)*20+12],1)
  assert.ok(values[(start+5)*20+13]<values[(start+4)*20+13])
  assert.equal(values[(start+6)*20+12],2)
  assert.equal(sample(q,2,s.elapsed+17)[12],-1)
  assert.equal(sample(q,0,s.elapsed+17)[12],0)
})
