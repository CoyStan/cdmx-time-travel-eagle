import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Camera,smooth} from '../src/native/math.js'
import {flight,heights} from '../src/flight.js'
import {raptor} from '../src/native/raptor.js'
import {stillAir} from '../src/native/soaring.js'
import {shoulderRoom,strokeClearance} from '../src/native/leading.js'
import {resetLine,traceStep} from '../src/native/lines.js'

test('A wall behind a departure leaves the open wings in frame until the lens reaches the street',()=>{
  for(const fps of [30,60,120]){
    const g=heights(),c=new Camera()
    g.add(-10,-20,10,30,1.6)
    g.add(-6,8.59,2,19,5.945)
    const city={bridges:[],markets:[],boats:[]}
    const pilot=flight(city,g,c,raptor(),{instinct:true,wind:stillAir})
    pilot.reset(0,3.85,8,0,21)
    pilot.update(.016,3,{},false,0)
    const s=pilot.state
    let pitch
    for(let i=1;i<=fps;i++){
      pilot.update(1/fps,3+i/fps,{stoop:true},true,0)
      c.update()
      const {p}=s,m=c.matrix
      const eye=c.position
      assert.ok(eye.z<8.59||eye.y>6.03)
      if(pitch!==undefined)assert.ok(Math.abs(c.rotation.x-pitch)<3.68/fps)
      pitch=c.rotation.x
      for(const offset of [-1.32,0,1.32]){
        const x=p.x+offset,y=p.y,z=p.z
        const w=m[3]*x+m[7]*y+m[11]*z+m[15]
        const u=m[0]*x+m[4]*y+m[8]*z+m[12],v=m[1]*x+m[5]*y+m[9]*z+m[13]
        assert.ok(w>.32&&Math.max(Math.abs(u/w),Math.abs(v/w))<.85)
      }
    }
    assert.ok(Math.abs(c.rotation.x)<.25)
  }
})

test('A passing shoulder requests space from just the overflying hand and releases it behind the tail',()=>{
  const bird={p:{x:0,y:3.2,z:0},vx:0,vy:0,vz:-20}
  const actor={actor:true,x:.96,lo:1.6,hi:2.96,z:-1.54,w:.24,dx:0,dz:0}
  const ask=change=>{
    const out=[0,0]
    shoulderRoom(out,bird,[{...actor,...change}],1/60)
    return out
  }
  const [left,right]=ask({})
  assert.equal(left,0)
  assert.ok(right>.93&&right<=1)
  assert.deepEqual(ask({x:-actor.x}),[right,left])
  assert.deepEqual(ask({z:1.61}),[0,0])
  assert.deepEqual(ask({yielding:true}),[0,0])
  assert.deepEqual(ask({lo:3.44,hi:5.11}),[0,0])
  assert.deepEqual(ask({hi:3.71}),[0,0])
  assert.deepEqual(ask({x:1.59,dx:.041}),[0,0])
})

test('The canopy cooldown cannot swallow a fast move against a separate hanging net',()=>{
  const s={p:{x:1,y:3,z:20},elapsed:.62,vx:0,vz:-24,vy:0,speed:24,hitCount:0,wingHits:0,touches:0,
    altitude:2,skim:0,gapLeft:9,gapRight:9,moments:[],sequence:0}
  resetLine(s)
  function brush(at,kind,z){
    s.lastBrush={at,x:1,y:3,z,kind,net:kind==='cloth',side:1}
    s.elapsed=at+.26
    traceStep(s,1/120)
  }
  brush(.6,'leaves',20)
  brush(.96,'branch',19)
  brush(1.75,'cloth',-7)
  assert.deepEqual(s.moments.map(e=>e.label),['Leaf brush','Fishing net'])
  assert.equal(s.line.chain,2)
})

test('A thin parapet still lifts the hand before the crown at speed',()=>{
  const bird={p:{x:1,y:7.2,z:0},vx:0,vy:4.8,vz:-20,altitude:5.6,floor:1.6}
  const rim={x:0,z:0,w:.117,d:3.57,c:0,s:1,hi:6.54}
  for(const speed of [17,21,30,51]){
    bird.vz=-speed
    rim.z=-.145-.018*speed
    assert.ok(Math.abs(strokeClearance(bird,[rim])-(.66+.018*4.8))<.002)
    rim.z=-.145-.17*speed
    assert.equal(strokeClearance(bird,[rim]),bird.altitude)
  }
  const fence={...rim,z:-.7,hi:9}
  assert.equal(strokeClearance(bird,[fence]),bird.altitude)
})

test('The visible wrist has time to lift even above a deep step',()=>{
  const parapet={x:0,z:0,w:.117,d:3.57,c:0,s:1,hi:6.54}
  for(const speed of [17,21,30,51]){
    const bird={p:{x:1,y:0,z:0},vx:0,vy:4.8,vz:-speed,altitude:6,floor:1.6}
    let prior=0,raised=0
    for(let i=21;i>=0;i--){
      const t=i/120
      bird.p.z=.145+t*speed
      bird.p.y=7.29-4.8*t
      bird.altitude=bird.p.y-bird.floor
      const demand=smooth(1.47,.31,strokeClearance(bird,[parapet]))
      assert.ok(demand>=prior-1e-8&&demand-prior<.119,`rise at ${speed} m/s and ${t} s`)
      if(demand>0)raised++
      prior=demand
    }
    assert.ok(prior>.66&&raised>=15)
  }
})
