import test from 'node:test'
import assert from 'node:assert/strict'
import {fishery,swimPose} from '../src/native/shoals.js'
import {skimFish,feedingPose} from '../src/native/surface-fish.js'
import {finWaves,finSpray} from '../src/native/breaking-water.js'
import {cover} from '../src/native/clearance.js'
import {V3,Camera} from '../src/native/math.js'
import {recording} from '../src/native/recording.js'

const {abs,hypot,max}=Math
const pool=[]
fishery({islands:[]}).nearby(0,0,41,q=>pool.push(q))
const first=pool.find(q=>q.feeders.length===3)
const lake=q=>({nearby(x,z,r,visit){if(hypot(x-q.x,z-q.z)<=r)visit(q)}})
const approach=(q=first,side=1)=>({
  elapsed:4,p:new V3(q.x+1.54*side,.42,q.z+7.52),floor:0,speed:23,
  vx:0,vy:0,vz:-23,yawRate:0,shoals:[],leaps:[],nextLeap:0
})
function pose(q,e,t){
  const out=new Float64Array(12)
  feedingPose(out,0,q,q.feeders[e.i],null,e,t)
  assert.ok(out.every(Number.isFinite))
  return out
}
function jump(q=first,side=1,blocked=[]){
  const s=approach(q,side)
  skimFish(s,lake(q),blocked,1/60)
  return s
}

test('only a fast low pass alongside a feeding group sends them airborne',()=>{
  for(const patch of [{waterRun:{}},{entryPitch:1},{floor:1.5},{speed:11},{vy:4},
    {p:{x:first.x+1.54,y:1.67,z:first.z+7.52}},{vz:23},{yawRate:1.31},
    {p:{x:first.x,y:.6,z:first.z+7.52}},{shoals:[{id:first.id,at:3}]}]){
    const s=Object.assign(approach(),patch)
    skimFish(s,lake(first),[],1/60)
    assert.deepEqual(s.leaps,[])
  }
  for(const side of [-1,1]){
    const s=jump(first,side),e=s.leaps
    assert.ok(e.length>0)
    assert.ok(e.every(f=>f.vx*side<0))
    s.elapsed+=.39
    skimFish(s,lake(first),[],1/60)
    assert.equal(s.leaps,e)
    s.elapsed+=2.41
    skimFish(s,lake(first),[],1/60)
    assert.equal(s.leaps,e)
  }
})

test('an overpass clears the jump, a post or approaching canoe can obstruct it',()=>{
  const {x,z}=first,c=cover()
  const pier=c.block(x,-2,z,2.4,4,2.4)
  const deck=c.block(x,2.169,z,13,.83,6)
  const hull=c.block(x,-.38,z-3.8,8,.916,.3,0,'boat')
  hull.craft={}
  assert.ok(jump(first,1,[deck,hull]).leaps.length)
  assert.equal(jump(first,1,[pier]).leaps.length,0)
  hull.dz=5/60
  assert.equal(jump(first,1,[deck,hull]).leaps.length,0)
})

test('a feeding fish arcs under gravity, slips back into its pool and rejoins at swimming speed',()=>{
  let count=0,fast=0,peak=0
  for(const q of pool)for(const side of [-1,1]){
    for(const e of jump(q,side).leaps){
      count++
      const t=e.at
      const a=pose(q,e,t),b=pose(q,e,t+.5*e.flight),c=pose(q,e,t+e.flight)
      assert.ok(abs(a[1])<1e-8&&abs(c[1])<1e-8&&abs(b[5])<1e-8)
      assert.ok(abs(b[1]-e.vy**2/19.62)<1e-8&&b[1]>.154&&b[1]<.53)
      assert.ok(a[5]>.46&&c[5]<-.46)
      assert.ok(abs(c[0]-a[0]-e.vx*e.flight)<1e-8)
      assert.ok(abs(c[2]-a[2]-e.vz*e.flight)<1e-8)
      let p
      for(let i=0;i<357;i++){
        const v=pose(q,e,e.t+i/120)
        if(p){
          fast=max(fast,hypot(v[0]-p[0],v[1]-p[1],v[2]-p[2])*120)
          peak=max(peak,abs(v[4]-p[4]))
        }
        assert.ok(hypot(v[0]-q.x,v[2]-q.z)<q.space&&v[1]>-1.22)
        p=v
      }
      for(const time of [e.t-.002,e.t+3.37]){
        const out=new Float64Array(12)
        swimPose(out,0,q,q.feeders[e.i],null,time)
        assert.deepEqual(pose(q,e,time),out)
      }
    }
  }
  assert.ok(count>200&&fast<8.55&&peak<.311,[count,fast,peak].join(','))
})

test('two pressure pulses follow the same fish at six display rates, drops are fixed at birth',()=>{
  const e=jump().leaps[0]
  const amount=[]
  for(const hz of [24,30,48,60,120,165]){
    let launch=0,land=0
    for(let i=0;i<hz;i++){
      const dt=1/hz,elapsed=e.t+i*dt,a=[]
      finWaves({elapsed,leaps:[e]},a,dt)
      for(const v of a){
        assert.equal(v.kind,'fish')
        assert.ok(v.foam>0&&v.amplitude>0)
        if(elapsed<e.at+.23)launch+=dt*v.amplitude
        else land+=dt*v.amplitude
      }
    }
    assert.ok(launch>.018&&land>launch)
    amount.push(launch+land)
  }
  assert.ok(max(...amount)/Math.min(...amount)<1.05)
  const a=new Float32Array(12*57+8),b=a.slice()
  assert.equal(finSpray(a,8,57,54,e,324),56)
  finSpray(b,8,57,54,e,324)
  assert.deepEqual(a,b)
  assert.ok(a.slice(0,8).every(v=>v===0))
  const births=[]
  for(let i=8;i<a.length;i+=12)if(a[i+7]>0)births.push(a[i+3])
  assert.equal(births.filter(t=>abs(t-324)<.049).length,24)
  assert.equal(births.filter(t=>abs(t-324-e.flight)<.049).length,32)
})

test('a backseek through takeoff restores the leap without adding scoring moments',()=>{
  const v=()=>new V3()
  const eagle={root:{position:v(),rotation:v(),visible:true},talons:[v(),v()],palette:new Float32Array(8)}
  const tape=recording(eagle,new Camera(),{boats:[],people:[],near:[],population:0})
  const s={...approach(),manual:true,responders:new Set(),moments:[],elapsed:3.81}
  tape.capture(s,10)
  s.elapsed=3.99;tape.capture(s,10.18)
  s.elapsed=4;skimFish(s,lake(first),[],1/60)
  s.elapsed=4.017;tape.capture(s,10.207)
  const e=s.leaps[0],time=e.at+.26
  s.elapsed=4.8;tape.capture(s,10.99)
  const take=tape.open(s,10.99)
  for(const t of [time,3.92,4.73,3.995,time]){
    take.read(t)
    assert.equal(take.s.moments.length,0)
    if(t<3.99)assert.equal(take.s.leaps.length,0)
    else assert.deepEqual(pose(first,e,t),pose(first,take.s.leaps[0],t))
  }
  take.close()
  assert.equal(s.leaps[0],e)
})
