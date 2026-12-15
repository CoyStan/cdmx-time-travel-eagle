// Use the built house axes after layout. All support blocks remain
// underneath the sill, outside the flight openings and below the lintel.
import assert from 'node:assert/strict'
import {course} from '../flight-bench.mjs'
import {marketRooms} from '../../src/native/market-rooms.js'
import {districtPack} from './district-pack.mjs'
import {courseKits} from './coursing.mjs'
import {colors} from './workshop.mjs'
import {readFileSync} from 'node:fs'
const pack=districtPack()
const {sin,cos,PI,min,max,hypot,abs,floor,round}=Math
const {place}=courseKits(pack)
const walls=process.env.FACES?JSON.parse(readFileSync(process.env.FACES)).faces:course({cast:true}).city.elevations
let pieces=0,metres=0,rooms=0,widest=0
for(const q of walls){
 const {x,z,len,depth,plinth,face}=q
 const id=(Math.imul(30277,round(x*37.259))^Math.imul(713791,round(z*19.41)))>>>0
 const {r,pick}=colors(id)
 const change=marketRooms.find(room=>room.seed===id)
 if(change)rooms++
 const w=change?change.width+.25:len+.323
 const d=change?change.depth+.21:depth+.306
 const yaw=change?.face??face
 const h=change?change.y-1.6:plinth
 if(h<.179)continue
 const base=1.595
 const rise=h-.016
 const tint=pick([0xf2eff0,0xfff2db,0xfff3df,0xfff6ea,0xf2e2d1,0xf5ece1,0xf4efd4,0xece1d5,0xe6e4e4])
 for(let side=0;side<4;side++){
  const theta=yaw+side*PI/2
  const axis=side%2?w:d,span=(side%2?d:w)-.066
  const distance=axis*.5-.007
  if(span<1.4)continue
  const u=x+distance*sin(theta),v=z+distance*cos(theta)
  assert(hypot(x-u,z-v)<axis*.5+.001)
  pieces+=place({x:u,z:v,y:base,yaw:theta,len:span,h:rise,tint,seed:id+side*2183})
  metres+=span
  widest=max(widest,span)
 }
}
assert(rooms===marketRooms.length)
const out=pack.save(process.env.OUTPUT||'public/art/footings.bin.gz')
assert(out.count===pieces)
for(const [name,v] of Object.entries(out.report)){
 assert(v.b[2]<.54&&v.a[2]>-.038,'Debris footprint '+name)
}
console.log(JSON.stringify({walls:walls.length,pieces,metres,rooms,widest,...out}))
