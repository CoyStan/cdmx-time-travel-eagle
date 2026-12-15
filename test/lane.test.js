import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
import {attempt,courses} from '../src/native/courses.js'
import {bankCall} from '../src/native/route-guide.js'

function alley(fps,style,sign=1,gap=0){
  return glide({start:[-1.38*sign,3.15,44,0,25],duration:style==='wall'?2.92:3.2,instinct:true,fps,
    layout(ground){
      ground.add(-6,-80,6,54,1.6)
      for(const side of [-1,1])ground.cover.block(5.41*side,1.6,1,4,5.2,101)
    },
    controls(t){
      const bank=style==='wall'?1:t<.4?1:t<1.167?-1:t<1.967?1:t<2.733?-1:1
      const neutral=gap&&[.4,1.167,1.967,2.733].some(time=>Math.abs(t-time)<gap/2)
      return {stoop:true,tuck:style!=='open',steer:neutral?0:bank*sign,vertical:style==='rise'&&t>.35?1:0}
    }})
}

test('a committed folded bank holds the street beneath the eaves on both hands',()=>{
  for(const fps of [30,60,120])for(const side of [-1,1]){
    const {s,trace,summary}=alley(fps,'weave',side)
    assert.equal(s.hitCount+s.wingHits,0)
    assert.ok(s.p.z< -28&&s.speed>21)
    assert.ok(trace.every(f=>f.y<3.7))
    assert.ok(trace.some(f=>f.x*side>1.36))
    assert.ok(s.moments.filter(e=>e.kind==='weave'&&e.manual).length>=2)
    assert.ok(summary.error<1e-6)
  }
})

test('a brief release between opposite banks does not start a roof climb',()=>{
  for(const fps of [30,60,120])for(const gap of [.035,.07]){
    const {s,trace}=alley(fps,'weave',1,gap)
    assert.equal(s.hitCount+s.wingHits,0)
    assert.ok(trace.every(f=>f.y<3.7))
    assert.ok(s.moments.some(e=>e.kind==='weave'&&e.manual))
  }
})

test('opening the wings cannot vault the eaves and pitch still overrides a held tuck',()=>{
  for(const fps of [30,60,120])for(const side of [1,-1]){
    const open=alley(fps,'open',side),rise=alley(fps,'rise',side)
    assert.ok(open.trace.every(f=>f.y<3.7))
    assert.ok(rise.s.p.y>12&&rise.s.hitCount===0)
  }
})

test('holding into a wall makes one continuous, marked slide with controlled friction',()=>{
  for(const fps of [30,60,120])for(const side of [1,-1]){
    const {s,trace,summary}=alley(fps,'wall',side)
    assert.equal(s.hitCount+s.wingHits,0)
    assert.equal(s.moments.filter(e=>e.kind==='wall').length,1)
    const cuts=s.moments.filter(e=>e.kind==='scuff')
    assert.ok(cuts.length>20&&cuts.at(-1).at-cuts[0].at>1.95)
    assert.ok(s.wallMetres>64&&s.slideTotal>64&&s.speed>32&&s.speed<34)
    assert.ok(trace.every(f=>f.x*side<3.04&&f.speed>20))
    assert.ok(summary.error<1e-6)
  }
})

test('rotating the whole course preserves the bank prediction',()=>{
  const c=courses.find(q=>q.key==='lane')
  for(const f of [.08,.21,.33,.42,.53]){
    const first={p:{x:0,y:3,z:0},elapsed:.5,airspeed:23,brake:0,tuck:.8,heading:c.axis-f,
      vx:-23,vy:0,vz:0,turn:1}
    const other={...first,heading:-f,vx:0,vz:-23}
    const lane=attempt({...c,gates:[{x:-20,z:3.5}]},first)
    const north=attempt({...c,axis:0,gates:[{x:-3.5,z:-20}]},other)
    assert.equal(bankCall(lane,first),bankCall(north,other))
  }
})
