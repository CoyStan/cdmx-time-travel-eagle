import test from 'node:test'
import assert from 'node:assert/strict'
import {courses,attempt,advance} from '../src/native/courses.js'
import {bankCall,guide,waiting} from '../src/native/route-guide.js'
import {breachCue,levelStroke} from '../src/native/plunge.js'

function enter(key){
  const c=courses.find(q=>q.key===key)
  const [x,y,z]=c.start
  const s={p:{x,y,z},elapsed:0,vy:0,line:{counts:{}},moments:[],shards:0}
  const r=attempt(c,s)
  return {r,s}
}
test('The first challenge action releases the clock. Looking and focus do not.',()=>{
  assert.equal(waiting(null,{},{}),false)
  const standard=enter('bows')
  assert.equal(waiting(standard.r,standard.s,{}),false)
  for(const c of courses.filter(c=>c.opening)){
    const {s,r}=enter(c.key)
    assert.ok(waiting(r,s,{steer:.001,look:1,focus:true}))
    for(const k of ['steer','vertical','brake','tuck','soar','plunge','stoop']){
      assert.equal(waiting(r,s,{[k]:1}),!!c.slalom&&k==='stoop'||!!c.fold&&k==='tuck')
    }
    if(c.fold)assert.ok(waiting(r,s,{stoop:true,tuck:true}))
    for(const touch of [true,false])assert.equal(guide(r,s,touch).value,c.opening[+touch])
    s.elapsed=.001
    assert.equal(waiting(r,s,{}),false)
  }
})
test('The underwater gate calls for a stroke in the same window as the physical breach',()=>{
  const {s,r}=enter('under')
  s.elapsed=1.5;s.waterRun={at:1.22};s.depth=2;s.vy=-5
  assert.ok(breachCue(s)&&!levelStroke(s))
  assert.equal(guide(r,s,false).mode,'prepare')
  s.vy=-4.7
  assert.equal(guide(r,s,false).mode,'go')
  s.waterRun.release=1.5;s.elapsed+=.23
  assert.equal(guide(r,s,true).mode,'go')
  s.elapsed+=.01
  assert.equal(guide(r,s,false).mode,'level')
  assert.equal(breachCue(s),false)
})

test('The slalom calls each reversal once and only changes its lead on a prompt response',()=>{
  const {s,r}=enter('rapids')
  Object.assign(s,{elapsed:.41,airspeed:24,vx:6,vz:-23,heading:.26,turn:-1,brake:0,tuck:0})
  assert.equal(bankCall(r,Object.freeze({...s})),1)
  s.p.x=-2.2;s.p.z=361;s.heading=.436
  const before=structuredClone(s)
  assert.equal(guide(r,s,false).mode,'left')
  assert.deepEqual(s,before)
  const issued=r.requested
  s.p.x=-3.7;s.heading=.085;s.elapsed+=.08
  assert.equal(guide(r,s,true).mode,'left')
  assert.equal(issued,r.requested)
  assert.equal(r.reaction,undefined)
  s.elapsed+=.123;s.turn=.2
  assert.equal(bankCall(r,s),-1)
  assert.ok(r.reaction>.181&&r.reaction<.183)
  const response=r.reaction
  r.index++
  s.p.z=342
  assert.equal(bankCall(r,s),-1)
  s.p.z=329;s.heading=-.72;s.p.x=-1.17;s.elapsed=1.95
  assert.equal(guide(r,s,true).mode,'right')
  s.elapsed+=.68;s.turn=-.54
  assert.equal(bankCall(r,s),1)
  assert.equal(r.reaction,response)
})
test('Crossing wakes calls the straight, dive, timed exit and tuck without changing the controls',()=>{
  const {s,r}=enter('wakes')
  Object.assign(s,{elapsed:7.5,heading:-.03,yawRate:-1.22,airspeed:20,brake:0,tuck:0,speed:20})
  s.p={x:-5.56,y:3.4,z:226}
  r.index=r.call=r.course.crossing-1
  const before=structuredClone(s)
  assert.equal(guide(r,s,false).value,'Release D')
  assert.equal(guide(r,s,true).value,'Centre stick')
  assert.deepEqual(s,before)
  s.lastBreach={at:1}
  r.index++;s.elapsed=8;s.p.z=217
  assert.equal(guide(r,s,false).value,'Release Shift · hold F')
  s.waterRun={at:8.26};s.elapsed=8.66;s.depth=1.9;s.vy=-1
  assert.equal(guide(r,s,true).value,'Release · tap Flap')
  s.waterRun.release=8.88;s.elapsed=9;s.waterRun.boost=1
  assert.equal(guide(r,s,true).value,'Rise')
  s.lastBreach={at:9.9};s.elapsed=10;s.waterRun=null
  assert.equal(guide(r,s,false).value,'Glide')
  r.index+=3
  assert.equal(guide(r,s,true).value,'Hold Tuck')
})

test('The bow calls a single powered turn and times its release from how the player entered',()=>{
  for(const delay of [.12,.265]){
    const {s,r}=enter('return')
    Object.assign(s,{speed:24,airspeed:24,elapsed:2,turn:0,pivot:0,brake:0,tuck:0,heading:-.02,yawRate:0})
    s.p.z=222
    r.index=2
    assert.equal(guide(r,s,false).mode,'prepare')
    s.elapsed+=.2;s.p.z=217.5
    assert.equal(guide(r,s,true).mode,'go')
    assert.match(guide(r,s,false).value,/Q \+ Space/)
    s.turn=.37;s.elapsed+=delay+.021;s.p.z=212
    assert.equal(guide(r,s,false).mode,'go')
    assert.ok(r.reaction>.18&&r.reaction<=.26)
    Object.assign(s,{speed:17.4,airspeed:17.4,turn:1,pivot:.97,brake:1,yawRate:3.9,heading:-2.135})
    r.index=3;s.elapsed+=.72
    const before=structuredClone(s)
    assert.equal(guide(r,s,true).mode,delay>.2?'level':'go')
    assert.deepEqual(s,before)
    s.heading=-2.74;s.elapsed+=.11
    assert.match(guide(r,s,true).value,/Skim/)
    assert.match(guide(r,s,false).value,/Shift/)
    s.heading=-2.18
    assert.equal(guide(r,s,true).mode,'level')
    r.index=4;s.elapsed+=.72
    assert.equal(guide(r,s,false).mode,'range')
  }
})

test('At quarter speed the player sees the release later in the bend',()=>{
  const {s,r}=enter('return')
  Object.assign(s,{speed:17,airspeed:17,elapsed:.1,raceTime:.4,turn:.99,brake:1,pivot:1,tuck:0,heading:-2.52,yawRate:3.9})
  r.index=3;r.bendAt=.21
  advance(r,s)
  assert.equal(r.pace,.25)
  assert.equal(guide(r,s,false).mode,'go')
  s.heading=-2.91
  assert.equal(guide(r,s,false).mode,'level')
})

test('The sprint waits for each return to the water and reserves the final crossing for the plunge',()=>{
  const {s,r}=enter('sprint')
  Object.assign(s,{manual:true,speed:24,elapsed:1.5,skim:.94,skimLength:2.1,
    skipUntil:0,boatETA:Infinity,ceiling:2.1,impact:0,heldTuck:0,recovery:0,bank:0})
  s.p={x:-606,y:.267,z:329}
  assert.equal(guide(r,s,false).value,'Tap Space · skip')
  s.waterDrive={start:null}
  assert.equal(guide(r,s,false).mode,'range')
  s.waterDrive=null
  s.skimLength=42
  assert.equal(guide(r,s,true).mode,'range')
  s.skimLength=5
  assert.equal(guide(r,s,true).value,'Flap · skip')
  s.p.x=-474
  assert.equal(guide(r,s,false).mode,'prepare')
  s.p.x=-452
  assert.equal(guide(r,s,false).mode,'level')
  s.waterRun={};s.depth=1.9
  assert.equal(guide(r,s,false).mode,'level')
  s.p.x=-435
  s.vy=-5
  assert.equal(guide(r,s,false).mode,'level')
  s.vy=-2
  assert.equal(guide(r,s,false).value,'Release F · tap Space')
  s.waterRun.release=s.elapsed
  assert.equal(guide(r,s,false).mode,'range')
})

function last(key,moments,props={}){
  const {s,r}=enter(key)
  const {line,...state}=props
  s.moments=moments;Object.assign(s,state)
  if(line)Object.assign(s.line,line)
  for(const g of r.course.gates){
    s.p={x:g.x+.1*g.nx,y:g.y,z:g.z+.1*g.nz}
    s.elapsed+=.5
    advance(r,s)
    assert.equal(r.behind,false)
  }
  return r.finish.medals
}
test('Skill feathers require the right encounters in a clean run',()=>{
  const keel={kind:'breach',craft:0,clean:true,precise:true}
  assert.equal(last('under',[keel]),7)
  for(const bad of [{precise:false},{clean:false},{craft:null}])assert.equal(last('under',[{...keel,...bad}]),3)
  const cloth={kind:'cloth',site:1},bloom={kind:'pluck',site:2}
  assert.equal(last('loom',[bloom,cloth]),7)
  assert.equal(last('loom',[bloom,{kind:'cloth',net:true}]),3)
  assert.equal(last('loom',[bloom,cloth],{shards:1}),3)
  assert.equal(last('loom',[bloom,cloth],{touches:1}),3)
  const deep={kind:'breach',clean:true,deepest:1.75}
  assert.equal(last('baskets',[deep]),3)
  assert.equal(last('baskets',[deep],{shards:29}),7)
  assert.equal(last('baskets',[{...deep,deepest:1.67}],{shards:29}),3)
  assert.equal(last('baskets',[deep],{shards:29,wingHits:1}),3)
  const tuck={kind:'weave',manual:true}
  assert.equal(last('lane',[tuck,tuck,tuck]),7)
  assert.equal(last('lane',[tuck,{kind:'weave'},tuck]),3)
  assert.equal(last('lane',[tuck,tuck,tuck],{hitCount:1}),3)
  const run={line:{counts:{weave:3,keel:1}}}
  assert.equal(last('wakes',[],run),7)
  assert.equal(last('wakes',[],{...run,wingHits:1}),3)
  assert.equal(last('wakes',[],{line:{counts:{weave:3}}}),3)
  const turn={line:{counts:{hairpin:1,vault:1}}}
  assert.equal(last('return',[],turn),7)
  assert.equal(last('return',[],{...turn,touches:1}),3)
  assert.equal(last('return',[],{line:{counts:{hairpin:1}}}),3)
  assert.equal(last('return',[],{line:{counts:{vault:2}}}),3)
  const skips=Array.from({length:3},()=>({kind:'skip',precise:true}))
  const rise={kind:'breach',clean:true,deepest:1.85}
  assert.equal(last('sprint',[...skips,rise]),7)
  assert.equal(last('sprint',[...skips,rise],{hitCount:1}),3)
  assert.equal(last('sprint',[...skips,{...rise,clean:false}]),3)
  assert.equal(last('sprint',[...skips,{...rise,deepest:.52}]),3)
  assert.equal(last('sprint',[...skips.slice(0,2),{kind:'skip'},rise]),3)
})
