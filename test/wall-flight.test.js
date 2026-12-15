import test from 'node:test'
import assert from 'node:assert/strict'
import {glide} from '../scripts/glide.mjs'
import {wallCue} from '../src/native/wall-flight.js'

function corridor({angle=0,side=1,width=18,d=5.1,fps=60,dry=false,buttons=()=>({}),duration=3.3,
    speed=23,start=32,add}={}){
  const c=Math.cos(angle),s=Math.sin(angle),u=side*(width/2-d)
  let held=false
  const q=glide({instinct:true,start:[c*u+s*start,dry?3.94:.36,-s*u+c*start,angle,speed],duration,fps,
    layout(g){
      if(dry)g.cover.block(0,0,0,420,1.6,420)
      for(const sign of [-1,1])g.cover.block(c*(width/2+1)*sign,0,-s*(width/2+1)*sign,2,dry?10:1.64,411,angle)
      add?.(g)
    },
    controls(t,pilot){
      const a=buttons(t,pilot.state)
      if(a.soar&&!held)pilot.beat()
      held=!!a.soar
      return {stoop:!dry,tuck:dry,steer:side,...a}
    }})
  q.across=q.trace.map(p=>p.x*c-p.z*s)
  return q
}

test('a sustained bank checks the inner hand and runs the face without striking, chattering or inventing energy',()=>{
  for(const dry of [false,true])for(const side of [-1,1]){
    const {s,trace,across,summary}=corridor({dry,side,angle:1.1,duration:1.84})
    assert.ok(s.wallMetres>14)
    assert.equal(s.line.counts.wall,1)
    assert.equal(s.pushCount,0)
    assert.equal(s.hitCount+s.wingHits,0)
    assert.equal(wallCue(s),true)
    assert.ok(trace.every(f=>f.arm>.93))
    assert.ok(across.every(x=>Math.abs(x)<8.611))
    assert.ok(s.moments.some(e=>e.kind==='scuff'&&e.side===side))
    assert.ok(summary.error<1e-6)
  }
})

test('a press just before contact buffers one push and a hold cannot spend it twice',()=>{
  const {s,across,summary}=corridor({duration:1.36,buttons:t=>({soar:t>=.55,steer:t<.76?1:0})})
  assert.equal(s.pushCount,1)
  assert.ok(s.lastPush.at>.63&&s.lastPush.at<.73)
  assert.ok(s.lastPush.after>s.lastPush.before+4.8)
  assert.ok(across.at(-1)<4.4)
  assert.equal(s.line.counts.push,1)
  assert.equal(s.hitCount+s.wingHits,0)
  assert.ok(summary.error<1e-6)
})

test('alternating canal and dry facade rebounds retain a chain across orientations and display rates',()=>{
  for(const dry of [false,true])for(const fps of [24,30,60,120])for(const side of [-1,1]){
    const {s,summary,trace,across}=corridor({duration:5.8,angle:.79*side,fps,dry,side,
      buttons(t,u){return {soar:u.wall?.metres>3,steer:side*(u.pushCount%2?-1:1)}}})
    assert.equal(s.hitCount+s.wingHits,0)
    assert.ok(s.mostRebounds>=4)
    assert.equal(s.line.counts.push,s.pushCount)
    assert.ok(s.speed>=24)
    // A foot launch can sustain more speed than a wrist push.
    const top=s.footKicks?41.2:35.2
    assert.ok(trace.every(f=>f.arm>.92&&f.speed<=top))
    if(dry)assert.ok(s.footKicks>=4&&s.slideTop>32)
    assert.ok(across.every(x=>Math.abs(x)<8.611))
    assert.ok(summary.error<1e-6)
  }
})

test('steering away, climbing or braking releases the face on the next force step',()=>{
  for(const input of [{steer:-1},{vertical:1},{brake:true}]){
    const {s}=corridor({duration:1.11,buttons:t=>t>1?input:{}})
    assert.ok(s.wallMetres>4)
    assert.equal(s.wall,null)
    assert.equal(wallCue(s),false)
    assert.equal(s.pushCount,0)
    assert.equal(s.hitCount+s.wingHits,0)
  }
})

test('climbing with open wings, braking and letting go of a loaded slide give the inside wrist time to clear',()=>{
  for(const dry of [false,true])for(const side of [-1,1]){
    for(const change of [{brake:true,tuck:false},{vertical:1,tuck:false},{stoop:false,tuck:false}]){
      let start
      const {s,summary,across}=corridor({dry,side,angle:.85*side,duration:1.92,buttons(t,u){
        if(u.wall?.metres>6.2)start??=t
        return start?{...change,steer:t-start<.225?side:0}:{}
      }})
      assert.ok(start!=null)
      assert.equal(s.hitCount+s.wingHits+s.pushCount,0)
      assert.ok(across.slice(Math.round(start*60)+6).every(x=>side*x<8.34))
      assert.ok(summary.error<1e-6)
    }
  }
})

test('a fresh steer cancels the wrist check during release',()=>{
  const {s}=corridor({duration:1.19,buttons(t){
    return t>=1?{brake:true,steer:t<1.077?1:t<1.15?-1:1}:{}
  }})
  assert.ok(s.wallMetres>4)
  assert.equal(s.unloadUntil,-1)
  assert.equal(s.hitCount+s.wingHits+s.pushCount,0)
})

test('a moving stroke takes a square hit up, an angled hit across and leaves successive posts separate',()=>{
  for(const angle of [0,.11,-.23]){
    const fly=steer=>glide({instinct:true,start:[0,.4,4.7,angle,24],duration:.63,
      layout(g){g.cover.block(0,-.5,0,41,7.5,1.4)},
      controls:{steer,stoop:true}}).s
    const straight=fly(0),bank=fly(1)
    assert.equal(straight.wallClamps,1)
    assert.equal(straight.hitCount+straight.wingHits,0)
    assert.ok(straight.wallMetres>6&&straight.speed>21)
    assert.ok(straight.moments.some(e=>e.kind==='brace'&&e.surface==='wall'))
    if(Math.abs(angle)<.19)assert.ok(straight.p.y>7&&straight.vz< -21)
    else assert.ok(straight.vx>20&&straight.p.z>1)
    assert.equal(bank.hitCount+bank.wingHits,0)
    assert.ok(bank.wallMetres>2&&bank.p.x>1)
  }
  const {s}=glide({instinct:true,start:[0,.4,16,0,24],duration:1.1,layout(g){
    for(let i=0;i<14;i++)g.cover.post(5,-1,16-i*3,.216,3.9)
  },controls:{steer:1,stoop:true}})
  assert.equal(s.wallMetres,0)
})

test('changing bank around the same instant as the push still uses the face within reach',()=>{
  for(const press of [.55,.7,.75,.81,.84]){
    const {s,summary}=corridor({duration:1.11,buttons:t=>({soar:t>=press&&t<press+.085,steer:t<.76?1:-1})})
    assert.equal(s.pushCount,1)
    assert.equal(s.lastPush.side,1)
    assert.ok(s.vx<0&&s.p.x<6)
    assert.ok(summary.error<1e-6)
  }
})

test('water spray and pressure leave the struck point in the recorded face frame',async()=>{
  const {quayWater,quayFan}=await import('../src/native/quay-spray.js')
  const {s}=corridor({duration:1.28,angle:2.88,buttons:t=>({soar:t>.88&&t<1})})
  const e=s.moments.filter(e=>e.kind==='scuff').at(-1)
  const air=new Float32Array(12*500),first=10*12,slots=482
  const n=quayFan(air,first,slots,475,e,3)
  assert.ok(n>100&&n<slots)
  assert.ok(air.every(Number.isFinite))
  assert.ok(air.subarray(0,first).every(v=>v===0))
  const copy=new Float32Array(air.length)
  assert.equal(quayFan(copy,first,slots,475,{...e,wet:false},3),0)
  quayFan(copy,first,slots,475,e,3)
  assert.deepEqual(copy,air)
  const out=[]
  quayWater({moments:[e],elapsed:e.at+.018},out,.02)
  assert.equal(out.length,1)
  const q=out[0]
  assert.ok((q.x-e.x)*e.nx+(q.z-e.z)*e.nz>.2)
  assert.ok((q.x-q.fromX)*e.tx+(q.z-q.fromZ)*e.tz>.1)
  assert.ok(q.foam>0&&q.amplitude>0)
})

test('replay keeps the start of a pressure trail after the live effect queue turns over',async()=>{
  const {Camera,V3}=await import('../src/native/math.js')
  const {recording}=await import('../src/native/recording.js')
  const {raptor}=await import('../src/native/raptor.js')
  const eagle=raptor(),tape=recording(eagle,new Camera(),{boats:[],people:[],near:[],population:0})
  const s={p:new V3(1,.34,12),manual:true,elapsed:0,moments:[],speed:22,impact:0,responders:new Set()}
  for(let i=1;i<=180;i++){
    s.elapsed=i/30
    s.moments.push({at:s.elapsed,id:i,kind:i===1?'push':'scuff'})
    if(s.moments.length>96)s.moments.shift()
    tape.capture(s,1+s.elapsed)
  }
  const view=tape.open(s,7)
  assert.equal(view.events.length,180)
  assert.equal(view.events[0].kind,'push')
  assert.equal(view.events.at(-1).id,180)
  assert.equal(s.moments.length,96)
  s.moments=[]
  tape.capture(s,8)
  assert.equal(tape.open(s,8),null)
})

test('an explicit push in a folded slalom checks its angle against the actual opposite wall',()=>{
  for(const fps of [24,30,60,120])for(const width of [1.95,2.5,4.5]){
    const angle=fps%3?.79:-2.313,c=Math.cos(angle),s=Math.sin(angle)
    let change=0,prev=false,cue=null,launched=0
    const {s:u,summary,trace}=glide({fps,duration:3.31,instinct:true,start:[88*s,2.9,88*c,angle,23],
      layout(g){
        g.cover.block(0,0,0,314,1.6,314)
        for(const side of [-1,1])g.cover.block(side*c*(width/2+1),0,-side*s*(width/2+1),2,9,160,angle)
      },
      controls(t,pilot){
        const a=pilot.state
        if(a.pushCount>launched){change=t;launched=a.pushCount;cue=null}
        if(wallCue(a))cue??=t
        // Give a player 170 to 230 ms to actually read each cue and
        // another 130 ms to change the held bank after the rebound.
        const delay=launched?.23:.17
        const soar=cue!=null&&t>=cue+delay&&t<cue+delay+.107
        if(soar&&!prev)pilot.beat()
        prev=soar
        const swap=launched>0&&t-change<.13
        return {stoop:true,tuck:true,soar,steer:t<.51?0:(launched-Number(swap))%2?-1:1}
      }})
    assert.equal(u.hitCount+u.wingHits,0)
    assert.ok(u.mostRebounds>=4)
    assert.ok(u.speed>29)
    assert.ok(trace.every(f=>f.arm>.94&&f.y<3.29))
    assert.ok(summary.error<1e-6)
  }
})

test('letting both hands go on a short rebound checks one real wall and adds no second push',()=>{
  for(const dry of [false,true])for(const side of [-1,1])for(const fps of [24,60,120]){
    let send,braced=false
    const {s,summary,across}=corridor({angle:.51*side,side,fps,dry,width:6.3,d:3.15,duration:1.76,
      buttons(t,u){
        if(u.wall?.metres>2.3)send??=t
        if(send===undefined)return {}
        if(u.wall?.side===-side)braced=true
        const up=t>send+.061
        return {steer:up?0:-side,stoop:!up&&!dry,tuck:!up&&dry,soar:!up}
      }})
    assert.equal(s.pushCount,1)
    assert.equal(s.hitCount+s.wingHits,0)
    assert.ok(braced)
    assert.ok(across.every(x=>Math.abs(x)<2.8))
    assert.ok(summary.error<1e-6)
  }
})

test('a fresh climb or brake after the push cancels the opposite wall check',()=>{
  for(const action of [{vertical:1},{brake:true}]){
    let send
    const {s}=corridor({width:7.2,d:3.6,duration:.988,buttons(t,u){
      if(u.wall?.metres>2.3)send??=t
      if(send===undefined)return {}
      if(t<send+.083)return {steer:-1,soar:true}
      return {steer:0,stoop:false,...action}
    }})
    assert.equal(s.pushCount,1)
    assert.equal(s.lastPush.braceUntil,-1)
    assert.equal(s.wall,null)
  }
})
