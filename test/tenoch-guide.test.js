// Departure routing belongs to this city. No graphics or DOM stubs.
import test from 'node:test'
import assert from 'node:assert/strict'
import {freeSites} from '../src/native/sites.js'
import {moves,places,directory,readMove,practice,exploration} from '../src/native/flight-lessons.js'
const move=id=>directory.find(q=>q.id===id)
const sample={elapsed:0,line:{counts:{}}}
const flyThroughs=Array.from(new Set(directory.flatMap(m=>m.rooms||[])),id=>({id}))
test('Homeward needs a flower skip from this offering, then three real workshop crossings',()=>{
  const m=move(25)
  const snatch={kind:'snatch',boat:true,id:19,at:1.43}
  const skip={kind:'skip',blossom:7}
  const s={elapsed:2,carry:snatch,lastSnatch:snatch,moments:[skip,snatch]}
  assert.equal(readMove(m,s).key,'Shift')
  s.carry=null
  assert.ok(readMove(m,s).miss)
  s.moments.push({kind:'skip',blossom:19})
  assert.equal(readMove(m,s).key,'E')
  for(let i=0;i<3;i++){
    s.windowCount=i+1
    s.lastWindow={room:m.rooms[i]}
    assert.equal(!!readMove(m,s).done,i===2)
  }
  s.lastWindow.room='jade'
  assert.ok(readMove(m,s).miss)
})
test('a low approach asks for an explicit flap on each workshop line',()=>{
  const s={...sample,p:{x:-627,y:.28,z:16},speed:20,vy:0,altitude:.28,heldTuck:1,
    windowHint:{eta:1.1,heightLine:3.5},elapsed:10.3}
  for(const id of [16,25,28]){
    const q={...s}
    if(id===25){
      q.lastSnatch={boat:true,id:24}
      q.moments=[{kind:'skip',blossom:24}]
      assert.equal(readMove(move(id),{...q,p:{...q.p,x:-708}}).key,'Shift')
    }
    if(id===28){q.lastCorner={side:-1};q.focusCount=2;q.bestSkim=42}
    assert.equal(readMove(move(id),q).key,'E Space',id)
    q.pop=.14
    assert.equal(readMove(move(id),q).key,'E',id)
  }
})
test('the guide reaches every departure once and every goal starts from a visible control',()=>{
  assert.equal(flyThroughs.length,12)
  assert.deepEqual(directory.map(m=>m.id).sort((a,b)=>a-b),freeSites.map((p,i)=>i))
  assert.equal(new Set(directory.map(m=>m.name)).size,moves.length+places.length)
  for(const m of practice)assert.ok(readMove(m,sample,{},true).key)
})
test('a reflection in the second window does not take the place of releasing the turn',()=>{
  for(const id of [17,22]){
    const m=move(id),s={elapsed:3,windowCount:1,lastWindow:{room:m.rooms[0]},windowPass:{r:{id:m.rooms[1]}},focusSweep:2.84}
    const hold={steer:m.reverse,focus:true}
    const release=readMove(m,s,hold)
    assert.match(release.action,/Release/)
    assert.equal(release.key,'E')
    assert.match(readMove(m,s,{}).action,/Stay tucked/)
    s.windowCount++
    s.lastWindow={room:m.rooms[1]}
    assert.equal(readMove(m,s).miss,true)
    s.lastCorner={reverse:true}
    assert.equal(readMove(m,s).done,true)
    s.touches=1
    assert.equal(readMove(m,s).miss,true)
  }
})
test('a short brush on a landing cannot call a push, a loaded wall can',()=>{
  const m=move(13),s={elapsed:1.39,speed:24,wall:{side:1,metres:.74}}
  assert.equal(readMove(m,s).key,'Shift →')
  s.wall.metres=2.32
  assert.equal(readMove(m,s).key,'Shift Space ←')
  s.lastPush={side:1,at:1.42}
  s.rebounds=1
  assert.equal(readMove(m,s).key,'Shift ←')
  s.rebounds=2
  assert.equal(readMove(m,s).done,true)
})
test('discoveries survive new flights, missed goals and reloads without counting a room twice',()=>{
  let value
  const memory={getItem:()=>value,setItem:(_,v)=>{value=v}}
  const book=exploration(memory,{flyThroughs})
  book.start(21)
  let s={elapsed:1,windowCount:1,lastWindow:{room:'maize'}}
  for(let i=0;i<5;i++)assert.equal(book.step(s).n,1)
  assert.equal(book.visited.size,1)
  s.wingHits=1
  assert.equal(book.step(s).miss,true)
  book.start(21)
  s={elapsed:4.7,windowCount:3,lastWindow:{room:'netmakers'},skimLength:1}
  assert.equal(book.step(s).key,'Shift')
  s.skimLength=7.1
  assert.equal(book.step(s).done,true)
  assert.ok(book.complete)
  s.elapsed+=8
  s.hitCount=1
  assert.equal(book.step(s),null)
  assert.ok(book.complete)
  book.start(-1)
  assert.equal(book.complete,false)
  s.lastWindow={room:'paper'}
  assert.equal(book.step(s),undefined)
  const again=exploration(memory,{flyThroughs})
  assert.deepEqual([...again.won],[21])
  assert.deepEqual([...again.visited],['maize','netmakers','paper'])
})
test('malformed or disabled storage still permits practice and opposite snatches stay distinct',()=>{
  const log=exploration({getItem(){return 'oops'},setItem(){throw Error()}},{flyThroughs})
  log.start(11)
  const s={elapsed:1.5,lastSnatch:{boat:false}}
  assert.equal(log.step(s).key,'J')
  s.lastSnatch={boat:true}
  assert.equal(log.step(s).done,true)
  assert.ok(log.won.has(11))
  assert.ok(!log.won.has(7))
})
test('the relay lets the crossing canoe go and asks for a boat only after the skim',()=>{
  const m=move(23),s={elapsed:5,windowCount:3,bursts:3,lastWindow:{room:'netmakers'},prospect:{boat:true},bestSkim:3}
  assert.equal(readMove(m,s).key,'Shift')
  s.bestSkim=12
  assert.equal(readMove(m,s).key,'Shift J')
  s.target=s.prospect
  s.prospect=null
  assert.equal(readMove(m,s).key,'Shift J')
  s.target=null
  s.lastSnatch={boat:false}
  assert.ok(!readMove(m,s).done)
  s.lastSnatch.boat=true
  assert.ok(readMove(m,s).done)
  s.bursts=2
  assert.ok(readMove(m,s).miss)
})

test('West bend needs a real exit into the side canal after a clean push and right turn',()=>{
  const m=move(26)
  const s={elapsed:1.36,rebounds:1,lastPush:{at:.79},p:{x:-184,y:.32,z:105}}
  assert.equal(readMove(m,s).key,'Shift Z →')
  s.focusSweep=1.235
  assert.equal(readMove(m,s).key,'Shift')
  s.lastCorner={at:1.24,start:.97,side:-1,reverse:false}
  assert.ok(!readMove(m,s).done)
  s.p={x:-195.6,y:.78,z:118}
  assert.ok(readMove(m,s).done)
  s.lastCorner.side=1
  assert.ok(!readMove(m,s).done)
  s.lastCorner.side=-1;s.p.y=4.2
  assert.ok(!readMove(m,s).done)
  s.p.y=1;s.hitCount=1
  assert.ok(readMove(m,s).miss)
})

test('Dyers’ cut uses two different corners, both occupied rooms and a low exit in the new canal',()=>{
  const m=move(27),s={...sample,p:{x:-1,y:3.5,z:182}}
  assert.equal(readMove(m,s).key,'E')
  s.p.x=-20
  assert.equal(readMove(m,s).key,'E Z')
  s.p.x=-30
  assert.equal(readMove(m,s).key,'E Z →')
  s.focusSweep=1.33
  assert.equal(readMove(m,s,{focus:true,steer:1}).key,'E')
  s.lastCorner={side:-1};s.focusSweep=0
  s.windowCount=1;s.lastWindow={room:'dyers'}
  s.windowPass={r:{id:'spinners'},left:8.6};s.p.z=134
  assert.equal(readMove(m,s).key,'E Z')
  s.windowCount=2;s.lastWindow={room:'spinners'}
  s.p.z=124.83
  assert.equal(readMove(m,s).key,'E Z ←')
  s.focusCount=2;s.lastCorner={side:1}
  assert.equal(readMove(m,s).key,'Shift')
  s.skimLength=9
  assert.ok(!readMove(m,s).done)
  s.p.z=117
  assert.ok(readMove(m,s).done)
  s.wingHits=1
  assert.ok(readMove(m,s).miss)
})

test('Western lake stays responsive to a late first bank and requires a right turn toward the three workshops',()=>{
  const m=move(28)
  const s={...sample,p:{x:-745,y:1,z:48}}
  assert.equal(readMove(m,s).key,'Shift')
  s.p.x=-641;s.bestSkim=29
  assert.equal(readMove(m,s).key,'Shift Z ←')
  s.focusSweep=1.42
  assert.equal(readMove(m,s).key,'Shift')
  s.focusCount=1;s.lastCorner={side:1};s.focusSweep=0
  assert.equal(readMove(m,s).key,'E')
  s.p.z=29
  assert.equal(readMove(m,s).key,'E Z')
  s.p.z=18;s.vx=0;s.vz=-21
  assert.equal(readMove(m,s).key,'E Z →')
  s.lastCorner={side:-1};s.focusCount=2
  assert.equal(readMove(m,s).key,'E')
  s.lastWindow={room:'maize'};s.windowCount=3
  assert.ok(readMove(m,s).done)
  s.lastWindow.room='hearth'
  assert.ok(readMove(m,s).miss)
})
