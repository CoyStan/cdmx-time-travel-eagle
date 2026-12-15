import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,attempt,course,courses,passage,record} from '../src/native/courses.js'
import {guide} from '../src/native/route-guide.js'

function flyer(){
  return {p:{x:0,y:3,z:10},line:{counts:{}},moments:[],elapsed:0,vy:0,speed:20,
    wingHits:0,hitCount:0,touches:0}
}
const dash=course({start:[0,3,10,0],gates:[[0,3,0,3],[0,3,-10,3]],par:2.25,feat:'perfect'})

test('Every start and turn has a correctly facing gate and a unique save slot',()=>{
  assert.equal(new Set(courses.map(c=>c.key)).size,courses.length)
  for(const c of courses){
    let [x,,z]=c.start
    for(const m of c.gates){
      assert.ok(m.radius>1&&m.radius<13)
      assert.ok((x-m.x)*m.nx+(z-m.z)*m.nz< -8)
      x=m.x;z=m.z
    }
  }
})

test('Swept gate requires crossing inside the ring in the intended direction',()=>{
  const a={x:.5,y:3,z:5},b={x:1,y:4,z:1},g=dash.gates[0]
  assert.equal(passage(g,a,b),null)
  assert.equal(passage(g,{...b,z:-1},b),null)
  assert.equal(passage(g,b,{...b,x:4}),null)
  const middle=passage(g,a,{...a,z:-15})
  assert.equal(middle.fraction,.25)
  assert.equal(middle.hit,true)
  const high={...a,y:6.1}
  assert.equal(passage(g,high,{...high,z:-5}).hit,false)
  const edge={...a,x:3}
  assert.equal(passage(g,edge,{...edge,z:-5}).hit,true)
})

test('A real miss can be retried. Only the forward pass counts.',()=>{
  const s=flyer(),r=attempt(dash,s)
  s.p.x=8;s.p.z=-2;s.elapsed=.5
  advance(r,s)
  assert.ok(r.behind)
  assert.equal(r.index,0)
  s.p.z=1;s.p.x=0;s.elapsed=.85
  advance(r,s)
  assert.ok(!r.behind)
  assert.equal(r.index,0)
  s.p.z=-1;s.elapsed=1.15
  assert.equal(advance(r,s).time,1)
  assert.equal(r.index,1)
  s.p.z=-4;s.elapsed=1.5
  advance(r,s)
  assert.equal(r.index,1)
})

test('A bank bisects the two legs. It does not lean toward the longer side.',()=>{
  const g=course({start:[0,2,200,0],gates:[[0,2,0,4],[30,2,0,4]]}).gates[0]
  assert.equal(g.heading,Math.PI/4)
  const through=passage(g,{x:0,y:2,z:1},{x:2,y:2,z:1})
  assert.ok(through.hit&&Math.abs(through.radius-Math.SQRT2)<1e-6)
})

test('A wide approach gets the same turn cue as a central one, with speed-dependent lead',()=>{
  const loop=courses.find(c=>c.key==='loop')
  const s=flyer(),run=attempt(loop,s)
  for(const [i,k] of loop.turns){
    run.index=i
    const m=loop.gates[i],angle=k*Math.PI/2
    const a=Math.cos(angle),b=Math.sin(angle)
    for(const x of [-3.4,0,3.4]){
      s.p.x=m.x+4*a+x*b
      s.p.z=m.z+4*b-x*a
      s.heading=angle-Math.PI/2
      s.speed=14
      assert.equal(guide(run,s,false).mode,'prepare')
      s.speed=21
      assert.equal(guide(run,s,false).mode,'go')
      s.heading=angle-.31
      assert.equal(guide(run,s,false).mode,'level')
      assert.equal(guide(run,s,true).value,'Centre stick')
    }
  }
})

test('Fast and skillful flights keep separate awards and the fastest set of splits',()=>{
  function flight(scale,hits,perfect){
    const s=flyer(),r=attempt(dash,s)
    s.elapsed=1.2;s.raceTime=s.elapsed*scale;s.p.z=-2;s.hitCount=hits
    if(perfect)s.moments.push({kind:'vault',precise:true})
    advance(r,s)
    s.elapsed=2.6;s.raceTime=s.elapsed*scale;s.p.z=-16
    advance(r,s)
    const result=r.finish
    assert.equal(result.time,2*scale)
    s.p.z=-44
    assert.equal(advance(r,s),undefined)
    assert.equal(result,r.finish)
    return result
  }
  const focused=flight(4,0,true),clipped=flight(1,1,true)
  assert.equal(focused.medals,5)
  assert.equal(clipped.medals,3)
  assert.equal(flight(1,0,false).medals,3)
  assert.equal(flight(1,0,true).medals,7)
  const kept=record(record({},clipped),focused)
  assert.equal(kept.medals,7)
  assert.equal(kept.time,2)
  assert.deepEqual(kept.splits,[1,2])
})
