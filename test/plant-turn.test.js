import {glide} from '../scripts/glide.mjs'
import {bodyLoad} from '../src/native/impacts.js'
import test from 'node:test'
import assert from 'node:assert/strict'
const {abs,sin,cos,hypot}=Math

test('Both feet take a square strike on open stone, with the full energy loss',()=>{
  for(const yaw of [0,.51,2.9,4.13,5.69]){
    const a=sin(yaw),b=cos(yaw)
    const n={nx:a,ny:0,nz:b}
    for(const speed of [16,24,32]){
      const face={kind:'wall'},hit=(steer,room)=>bodyLoad(face,n,-speed*a,0,-speed*b,steer,room)
      const open=hit(0,9),committed=hit(1,9)
      const slide=q=>q.vx*b-q.vz*a
      const velocity=q=>hypot(q.vx,q.vy,q.vz)
      assert.ok(open.vx*a+open.vz*b>0)
      assert.ok(abs(slide(open))<.56*abs(slide(committed)))
      assert.ok(abs(velocity(open)-velocity(committed))<1e-7)
      assert.ok(abs(velocity(open))<speed*.763&&velocity(open)>speed*.62)
      assert.deepEqual(hit(0,.71),hit(1,.71))
    }
  }
})

// The breast sweep gives a square strike to the feet. The older
// impulse above remains available to incidental contacts. These
// timings are in game time. wall-choice.test drives the game clock.
function square(fps,side,launch=null,roof=false){
  let sent=false
  const q=glide({instinct:true,duration:1.99,fps,start:[0,4,6.39,0,24],
    layout(g){
      g.cover.block(0,0,-2,90,21,4)
      if(roof)g.cover.block(0,5.16,3,90,2,15)
    },
    controls(t,pilot){
      if(launch!=null&&t>=launch&&!sent){pilot.beat();sent=true}
      return {tuck:t<.91,steer:t>.3&&t<.55?side:0,soar:sent&&t<launch+.091}
    }})
  const {s,summary}=q
  assert.ok(summary.error<1e-6)
  assert.equal(s.wallClamps,1)
  assert.equal(s.hitCount+s.touches+s.wingHits,0)
  assert.equal(s.pushCount,+(launch!=null||!side&&!roof))
  assert.ok(q.trace.every(f=>f.z>.38||f.y>21))
  if(!roof)assert.ok(q.trace.every(f=>f.speed>12))
  if(!side)assert.equal(s.footKicks,s.pushCount)
  assert.ok(!s.knock&&!s.resting)
  assert.ok(s.moments.some(e=>e.kind==='brace'&&e.closing>20))
  return s
}

test('a square strike runs up, takes either late bank or turns beneath a real lintel',()=>{
  for(const fps of [30,60,90,120])for(const side of [-1,0,1]){
    const s=square(fps,side)
    if(side){
      assert.ok(s.p.z>.38&&s.wallMetres>12)
      assert.ok(s.p.x*side>25&&s.vx*side>21&&!s.wallChoice)
      assert.equal(s.slideCount,1)
    }else{
      assert.ok(s.moments.some(e=>e.kind==='push'&&e.climb&&e.feet))
      assert.ok(abs(s.p.x)<.001&&s.p.y>21&&s.vz< -22)
    }
  }
  for(const fps of [30,60,90,120]){
    const low=square(fps,0,null,true)
    assert.ok(low.p.y<5.16&&abs(low.vx)>16&&low.p.z>.38)
    assert.equal(low.pushCount,0)
  }
})

test('one deliberate stroke launches from a brace or the chosen tangent',()=>{
  for(const fps of [30,60,90,120])for(const side of [-1,0,1]){
    const s=square(fps,side,side?.594:.331)
    assert.equal(s.moments.filter(e=>e.kind==='push').length,1)
    assert.ok(s.p.y>2&&s.speed>22&&s.vz>12)
    if(side)assert.ok(side*s.vx>19)
  }
  const early=square(60,0,.32)
  assert.ok(early.vz>22&&early.speed>23&&abs(early.p.x)<.001)
  assert.ok(!early.moments.some(e=>e.climb))
})
