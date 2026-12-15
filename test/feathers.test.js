import test from 'node:test'
import assert from 'node:assert/strict'
import {createReadStream} from 'node:fs'
import {createGunzip} from 'node:zlib'
import {Camera} from '../src/native/math.js'
import {flight,heights} from '../src/flight.js'
import {raptor} from '../src/native/raptor.js'
import {stillAir} from '../src/native/soaring.js'
import {featherCloud} from '../src/native/feathers.js'

// Just the metadata prefix, without inflating the entire art pack.
async function supports(){
  const input=createReadStream(new URL('../public/art/sculpt.bin.gz',import.meta.url))
  const chunks=[]
  let size=0,n=0
  try{
    for await(const chunk of input.pipe(createGunzip())){
      if(!size)size=chunk.readUInt32LE(0)+4
      chunks.push(chunk)
      n+=chunk.length
      if(n>=size)return JSON.parse(Buffer.concat(chunks).toString('utf8',4,size)).models.wings
    }
  }finally{input.destroy()}
}
const pack=await supports()
const {abs,max,min,cos,sin,atan2}=Math

test('A leading primary meets the load before a shoulder in the same step, on either side',()=>{
  const p={x:0,y:0,z:0,distanceTo:()=>0}
  const palette=new Float32Array(86*16)
  for(let j=0;j<palette.length;j+=16)palette[j]=palette[j+5]=palette[j+10]=palette[j+15]=1
  const contact=[-1,1].map(k=>Array.from({length:7},(_,i)=>[17,i+18,1,k*.9,0,-i*.01]))
  const feathers=featherCloud({wingData:{contact},palette,root:{position:p}})
  const s={p,dx:0,dy:0,dz:-.27}
  feathers.update(s)
  for(const side of [-1,1]){
    const actor={actor:{},round:true,c:1,s:0,x:.9*side,w:.19,d:.19,lo:-1,hi:1,z:-.48,dx:0,dz:.03}
    const point={}
    const carried=actor.carried={...actor,z:-.37,load:true}
    assert.ok(feathers.reaches(s,actor,side,1,point))
    assert.equal(point.o,carried)
    assert.ok(point.at>.24&&point.at<.28)
    assert.ok(abs(point.z+.1302)<.001)
    actor.z=-.311
    assert.ok(feathers.reaches(s,actor,side,1,point))
    assert.equal(point.o,actor)
    actor.z=carried.z=-2
    assert.equal(feathers.reaches(s,actor,side,1,point),false)
    assert.equal(point.o,null)
  }
})

test('The swept skin follows a moving shoulder on either side of a folded wrist',()=>{
  const palette=new Float32Array(86*16)
  for(let j=0;j<palette.length;j+=16)palette[j]=palette[j+5]=palette[j+10]=palette[j+15]=1
  const p={x:0,y:0,z:0,distanceTo:()=>0}
  const contact=[-1,1].map(sign=>Array.from({length:7},(_,i)=>[17,i+18,1,sign*.9,0,0]))
  const feathers=featherCloud({wingData:{contact},palette,root:{position:p}})
  const s={p,dx:0,dy:0,dz:-.17}
  feathers.update(s)
  for(const side of [-1,1]){
    const actor={actor:{},round:true,c:1,s:0,x:side*1.21,w:.24,d:.24,lo:-1,hi:1,z:-.17,dx:-.15*side,dz:0}
    assert.equal(feathers.reaches(s,actor,side,0),false)
    assert.equal(feathers.reaches(s,actor,side,.5),true)
    actor.x=side*1.15;actor.dx=.15*side
    assert.equal(feathers.reaches(s,actor,side,0),true)
    assert.equal(feathers.reaches(s,actor,side,1),false)
  }
})
function setup(y=17,width){
  const ground=heights()
  if(width){
    ground.add(-9,175,-width/2,198,20)
    ground.add(width/2,175,9,198,20)
  }
  const city={bridges:[],markets:[],boats:[],standards:[]}
  const bird=raptor(pack)
  const pilot=flight(city,ground,new Camera(),bird,{instinct:true,wind:stillAir})
  pilot.reset(0,y,210,0,23)
  for(let i=0;i<30;i++)pilot.update(1/60,3,{},false,0)
  return {pilot,bird,s:pilot.state}
}
function edge({pilot,s,bird}){
  // Project all ~600 skin supports on the cross-flight axis.
  const m=bird.palette,c=cos(s.yaw),d=sin(s.yaw)
  const out=[]
  for(let l=0;l<2;l++){
    const base=l?26:1,sign=l?1:-1
    let span=0,probe=0
    for(const [j,k,t,x,y,z] of pack.contact[l]){
      function lateral(q){
        const a=16*(base+q)
        const x0=x*m[a]+y*m[a+4]+z*m[a+8]+m[a+12]-s.p.x
        const z0=x*m[a+2]+y*m[a+6]+z*m[a+10]+m[a+14]-s.p.z
        return sign*(x0*c-z0*d)
      }
      span=max(span,lateral(j)*(1-t)+lateral(k)*t)
    }
    const rig=pilot.world.rig,n=rig.length/2
    for(let i=l*n;i<(l+1)*n;i+=3)probe=max(probe,sign*(rig[i]*c-rig[i+2]*d))
    out.push({span,probe})
  }
  return out
}
test('A squeeze tracks the actual leading edge and clears a 96 cm opening at speed',()=>{
  for(const fps of [30,60,120]){
    const run=setup(17,.96),{pilot,s}=run
    let widest=0,offset=0
    for(let i=1;i<=2.2*fps;i++){
      pilot.update(1/fps,3+i/fps,{tuck:true},true,0)
      for(const {span,probe} of edge(run)){
        if(s.p.z<=198&&s.p.z>=175)widest=max(widest,span)
        if(i===fps/5)assert.ok(span<.42)
        offset=max(offset,abs(span-probe))
      }
    }
    assert.ok(offset<.014,`maximum edge error ${offset} m`)
    assert.ok(widest>.34&&widest<.4)
    assert.ok(s.speed>20)
    assert.equal(s.hitCount+s.wingHits,0)
    assert.equal(s.line.counts.thread,1)
  }
})
test('A hard bank leads with the eyes and stays level above the water on either side',()=>{
  for(const steer of [-1,1]){
    const run=setup(.259),{pilot,bird,s}=run
    let wet=1
    for(let i=1;i<=60;i++){
      pilot.update(1/120,3+i/120,{stoop:true,steer},true,0)
      const head=bird.palette.subarray(16*57)
      if(i>24){
        const lead=(atan2(head[8],head[10])-s.yaw)*-steer
        assert.ok(lead>.18&&lead<.45)
        assert.ok(abs(head[9])<.07&&abs(atan2(head[1],head[5]))<.17)
        wet=min(wet,bird.vanes[steer<0?0:1].y)
      }
    }
    assert.ok(abs(s.bank)>.88&&s.wingDip>.62)
    assert.ok(wet>-.015&&wet<0)
  }
})
test('Strokes, tuck and roll give the same final skin when a frame spans several force steps',()=>{
  const results=[]
  for(const fps of [30,60,120]){
    const {pilot,bird}=setup()
    for(let i=0;i<fps;i++)pilot.update(1/fps,3+(i+1)/fps,{steer:i<fps*.6?1:-1,tuck:i<fps*.3,soar:i>=fps*.7},true,0)
    results.push(bird.palette)
  }
  for(const m of results.slice(1)){
    const error=max(...m.map((n,i)=>abs(n-results[0][i])))
    assert.ok(error<.0001,`pose drift ${error}`)
  }
})
