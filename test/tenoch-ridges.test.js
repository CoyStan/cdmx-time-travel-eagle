// Exercise the actual rig, surface and spring solver that run in play.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createReadStream} from 'node:fs'
import {createGunzip} from 'node:zlib'
import {flight,heights} from '../src/flight.js'
import {raptor} from '../src/native/raptor.js'
import {Camera} from '../src/native/math.js'
import {stillAir} from '../src/native/soaring.js'
import {scuff} from '../src/native/debris.js'
import {readMove,practice} from '../src/native/flight-lessons.js'
async function supports(){
  const source=createReadStream(new URL('../public/art/sculpt.bin.gz',import.meta.url))
  const chunks=[]
  let size=0,end
  try{
    for await(const b of source.pipe(createGunzip())){
      end??=b.readUInt32LE(0)+4
      chunks.push(b);size+=b.length
      if(size>=end)return JSON.parse(Buffer.concat(chunks).toString('utf8',4,end)).models.wings
    }
  }finally{source.destroy()}
}
const pack=await supports()
test('a tucked eagle can press into the bound crown in either direction and kick off',()=>{
  for(const fps of [30,60,120])for(const dir of [-1,1]){
    const ground=heights(),camera=new Camera(),bird=raptor(pack)
    const city={bridges:[],markets:[],boats:[],standards:[]}
    const angle=.313
    ground.cover.hip(0,3,0,28,2.3,9.5,angle,1)
    const o=ground.cover.query([],0,5,0,21)[0]
    const {u,w,y,length}=o.ridge
    assert.ok(length>20&&length<21)
    const pilot=flight(city,ground,camera,bird,{instinct:true,wind:stillAir})
    pilot.reset(-dir*u*8,y+.435,-dir*w*8,Math.atan2(-dir*u,-dir*w),17.3)
    pilot.update(.016,3,{},false,0)
    let presses=0
    const s=pilot.state
    for(let f=0;f<fps;f++){
      const fire=f===Math.round(fps*.6)
      if(fire)pilot.beat()
      pilot.update(1/fps,3+(f+1)/fps,{tuck:true,steer:0,soar:fire},true,0)
      if(s.slide?.roof&&s.skate>.97){
        assert.equal(s.slide.solid,o)
        const gap=bird.talons.map(p=>p.y-y)
        assert.ok(Math.min(...gap)>.001&&Math.max(...gap)<.011,JSON.stringify(gap))
        presses++
      }
    }
    assert.ok(presses>fps*.26)
    assert.equal(s.footKicks,1)
    assert.ok(s.lastPush.roof&&s.lastPush.after>s.lastPush.before)
    assert.equal(s.hitCount+s.wingHits,0)
    const chip=s.moments.find(e=>e.kind==='scuff'&&e.talons&&e.kick)
    assert.equal(chip.surface,'reed')
    assert.ok(Math.abs(chip.y-y)<.001)
    const a=new Float32Array(12*64),b=a.slice()
    const n=scuff(a,0,64,0,chip,8)
    assert.equal(n,scuff(b,0,64,0,chip,8))
    assert.deepEqual(a,b)
    assert.ok(a.every(Number.isFinite)&&n>4&&a[11]===8)
  }
})
test('an angled reed slope can take a tucked foot while crossing, without snapping to the ridge',()=>{
  const g=heights()
  g.cover.hip(0,2,0,7,2.3,6,0,2)
  assert.equal(g.cover.query([],0,3,0,4)[0].ridge,undefined)
  g.cover.hip(31,2,0,19,2.3,6,0,1)
  const b=g.cover.query([],31,3,0,2)[0]
  for(const [dz,angle,hold] of [[.9,-Math.PI/2,true],[0,0,true],[0,-Math.PI/2,false]]){
    const pilot=flight({bridges:[],markets:[],boats:[],standards:[]},g,new Camera(),raptor(pack),{instinct:true,wind:stillAir})
    pilot.reset(31,b.ridge.y+.432,dz,angle,16.8)
    for(let i=0;i<13;i++)pilot.update(1/60,3+i/60,{tuck:hold,steer:0},true,0)
    const s=pilot.state
    if(hold&&angle===0){
      assert.ok(s.roofTotal>2.8&&s.slide?.deck&&s.vy< -11)
      assert.ok(s.vz< -10&&Math.abs(s.vx)<.001)
    }else assert.equal(s.roofTotal,0)
  }
})
test('Reed ridges asks for three real roof launches, ignoring wall jumps and flaps',()=>{
  const q=practice.find(m=>m.id===31)
  const s={elapsed:0,moments:[]}
  assert.equal(readMove(q,s,{},true).key,'E W')
  s.slide={roof:true}
  assert.equal(readMove(q,s,{vertical:-1}).key,'E')
  assert.equal(readMove(q,s,{}).key,'E Space')
  s.moments.push({kind:'push',feet:true,roof:false},{kind:'flap'},{kind:'push',roof:true})
  assert.equal(readMove(q,s).n,0)
  for(let i=1;i<=3;i++){
    s.moments.push({kind:'push',feet:true,roof:true,at:i})
    s.elapsed=i+.2
    const cue=readMove(q,s)
    assert.equal(!!cue.done,i===3)
    if(!cue.done)assert.equal(cue.n,i)
  }
  s.hitCount=1
  assert.ok(readMove(q,s).miss)
})
