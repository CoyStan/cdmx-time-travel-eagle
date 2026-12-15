import test from 'node:test'
import assert from 'node:assert/strict'
import {createReadStream} from 'node:fs'
import {createGunzip} from 'node:zlib'
import {Camera} from '../src/native/math.js'
import {flight,heights} from '../src/flight.js'
import {raptor} from '../src/native/raptor.js'
import {stillAir} from '../src/native/soaring.js'
import {guardWrist} from '../src/native/wrist.js'
import {plantedTip} from '../src/native/wall-flight.js'
const {min}=Math

// Only the actual skinned supports and primary lengths can show whether
// the moving wing really reaches the stone in the displayed pose.
async function supports(){
  const file=createReadStream(new URL('../public/art/sculpt.bin.gz',import.meta.url))
  const chunks=[]
  let bytes=0,size
  try{
    for await(const part of file.pipe(createGunzip())){
      size??=part.readUInt32LE(0)+4
      bytes+=part.length;chunks.push(part)
      if(bytes>=size)return JSON.parse(Buffer.concat(chunks).toString('utf8',4,size)).models.wings
    }
  }finally{file.destroy()}
}
const pack=await supports()
function load(sign,wet,fps,held=true,pressure=1,angle=0){
  const ground=heights(),camera=new Camera(),eagle=raptor(pack)
  const city={bridges:[],markets:[],boats:[],standards:[]}
  if(!wet)ground.cover.block(0,0,0,160,1.6,160)
  ground.cover.block(sign*10,0,0,2,wet?1.64:12,175)
  const pilot=flight(city,ground,camera,eagle,{instinct:true,wind:stillAir})
  pilot.reset(4.61*sign,wet?.36:4.39,30,angle*sign,23)
  pilot.update(.016,3,{},false,0)
  const s=pilot.state
  const supports=pack.contact[sign<0?0:1]
  const m=eagle.palette,base=sign<0?1:26
  function tip(){
    let gap=Infinity
    for(const [j,k,t,x,y,z] of supports){
      function at(joint){
        const n=(base+joint)*16
        return m[n]*x+m[n+4]*y+m[n+8]*z+m[n+12]
      }
      gap=min(gap,9-sign*(at(j)*(1-t)+at(k)*t))
    }
    return gap
  }
  let near=0,far=0,worst=Infinity,avg=0,planted=0
  for(let i=0;i<Math.round(1.73*fps);i++){
    pilot.update(1/fps,3+(i+1)/fps,{steer:sign*pressure,stoop:wet,tuck:!wet&&held},true,0)
    if(!s.wall||s.carveLoad<.84)continue
    const space=tip()
    if(s.slide&&s.skate>.97){
      const r=s.slide
      const gaps=eagle.talons.map(q=>q.x*r.nx+q.y*r.ny+q.z*r.nz-r.plane)
      assert.ok(min(...gaps)>.001&&min(...gaps)<.006)
      assert.ok(Math.max(...gaps)<.025)
      planted++
    }
    worst=min(space,worst)
    if(space<.071)near++
    else far++
    avg+=space/fps
    assert.ok(eagle.palette.every(Number.isFinite))
    assert.ok(camera.rotation.array().every(Number.isFinite))
  }
  return {near,far,worst,avg,s,eagle,pilot,planted}
}

test('a light hand or water skim loads the wrist, a held bank or tuck plants the feet with both wings clear',()=>{
  // Verify the actual feather and nail endpoints. Full dry steering
  // now plants a foot even without E. Check the lighter analog carve
  // against the same wrist distance and duration as the old skim.
  for(const sign of [-1,1])for(const fps of [24,60,120])for(const [wet,fold,pressure] of [
    [true,false,1],[false,true,1],[false,false,1],[false,false,.4]
  ]){
    const {s,near,far,worst,planted}=load(sign,wet,fps,fold,pressure)
    assert.equal(s.hitCount+s.wingHits,0)
    assert.ok(s.wallMetres>14&&s.line.counts.wall===1)
    assert.ok(worst>.007,'the displayed feather penetrated the wall')
    if(!wet&&(fold||pressure===1))assert.ok(planted>fps*.59&&worst>.085)
    else assert.ok(near>fps*.62&&far<fps*.08,JSON.stringify({sign,fps,wet,fold,near,far,worst}))
  }
})

test('a lip folds the planted wing without moving the breast or changing the pilot command',()=>{
  const g=heights()
  const o=g.cover.post(.81,0,-1.45,.25,8)
  const a={x:0,z:0,side:1,at:1,nx:-1,nz:0,skin:.92,lo:0,hi:8}
  const s={p:{x:0,y:2.8,z:0},elapsed:1,speed:24,wallPalm:a,vx:0,vy:0,vz:-24,bank:-.74,turn:.67}
  const {wallPalm,...initial}=structuredClone(s)
  guardWrist(s,[o])
  const folding=a.room
  const closer=g.cover.post(.81,0,-.38,.25,8)
  guardWrist(s,[closer])
  assert.ok(folding<.67&&a.room<folding&&a.room<.56&&a.room>.22)
  const {wallPalm:after,...current}=s
  assert.deepEqual(current,initial)
  guardWrist(s,[])
  assert.equal(a.room,.92)
  s.elapsed=1.35
  guardWrist(s,[o])
  assert.equal(a.room,.92)
})

test('the last row of vanes folds over a shallow return while the wrist stays loaded',()=>{
  for(const side of [-1,1]){
    const g=heights(),skin=.726
    const a={x:0,z:0,side,at:1,nx:-side,nz:0,skin,lo:1,hi:13}
    const s={p:{x:0,y:4,z:0},elapsed:1,speed:19,wallPalm:a,vx:0,vz:-19}
    const flat=g.cover.block(side*(skin+.081),1,-1,.162,12,4)
    guardWrist(s,[flat])
    assert.equal(a.room,skin)
    // The leading corner is only 8 mm proud of the main wall. Its
    // bent face can still meet the last quill a metre behind the head.
    const angle=.354,dx=Math.sin(angle),dz=Math.cos(angle),half=2.49
    const x=side*(skin-.008+dx*half+dz*.081)
    const turn=g.cover.block(x,1,-.11-dz*half+dx*.081,2*half,12,.162,Math.atan2(dz,dx*side))
    guardWrist(s,[flat,turn])
    assert.ok(a.room<skin-.03&&a.room>skin-.096)
    s.p.z=-2
    guardWrist(s,[flat,turn])
    assert.equal(a.room,skin)
  }
})

test('one measured plane carries pressure, other solids and later contacts retain a real sweep',()=>{
  const g=heights()
  const wall=g.cover.block(1.9,0,0,2,8,14)
  const a={x:0,z:0,side:1,at:1,nx:-1,nz:0,skin:.9,lo:0,hi:8}
  const s={elapsed:1.03,wallPalm:a,wall:{side:1},carveSide:.77,vx:.08,vy:0,vz:-25}
  const tip={x:.875,y:4,z:.26}
  assert.equal(plantedTip(s,wall,1,tip),true)
  for(const o of [g.cover.post(.92,0,0,.16,6),g.cover.block(1.58,0,0,2,7,4),
    {...wall,kind:'rail'},{...wall,kind:'boat'},{...wall,crossing:true}]){
    assert.equal(plantedTip(s,o,1,tip),false)
  }
  assert.equal(plantedTip(s,wall,-1,tip),false)
  assert.equal(plantedTip({...s,elapsed:1.15},wall,1,tip),false)
  assert.equal(plantedTip({...s,wall:null,vx:9},wall,1,tip),false)
})

test('holding tuck lets a checked free wrist draw the actual folded feathers against the ribs',()=>{
  function shape(side,risk,heldTuck){
    const eagle=raptor(pack)
    const p={speed:16.26,phase:2.1,strokePower:0,bank:0,pitch:0,manual:true,altitude:1.31,
      skim:0,heldTuck,tuck:.911,unfurl:.131}
    const key=side>0?'Right':'Left'
    p['gap'+key]=risk?.48:1.05
    for(let i=0;i<30;i++){
      p.time=i/120
      p['check'+key]=i>=21?.8:0
      eagle.update(1/120,p)
    }
    const offset=side>0?26:1,m=eagle.palette
    let width=0
    for(const [j,k,t,x,y,z] of pack.contact[side>0?1:0]){
      const at=bone=>{
        const n=(bone+offset)*16
        return m[n]*x+m[n+4]*y+m[n+8]*z+m[n+12]
      }
      width=Math.max(width,side*(at(j)*(1-t)+at(k)*t))
    }
    assert.ok(Number.isFinite(width)&&width>.22)
    return width
  }
  for(const side of [-1,1]){
    const tight=shape(side,true,1),loose=shape(side,false,1)
    assert.ok(tight+.023<loose,JSON.stringify({side,tight,loose}))
    assert.equal(shape(side,true,0),shape(side,false,0))
  }
})

test('a sustained hand can pull up to the leg after a wrist touch without a second award',()=>{
  for(const sign of [-1,1])for(const fps of [24,60,120]){
    const {s,near,planted,worst}=load(sign,false,fps,false,.74,-.21)
    assert.equal(s.hitCount+s.wingHits+s.pushCount,0)
    assert.equal(s.line.counts.wall,1)
    assert.ok(near>0&&planted>.83*fps&&worst>.007)
    assert.ok(s.slideTotal>17&&s.speed>24)
  }
})
