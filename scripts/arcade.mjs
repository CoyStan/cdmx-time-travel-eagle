// Cross the two covered lanes under player control. Sample the same pose,
// crowd solve and camera as the 60 Hz reviewer, with independent offsets.
import {course} from './flight-bench.mjs'
import {Camera} from '../src/native/math.js'
import {flight} from '../src/flight.js'
import {raptor} from '../src/native/raptor.js'
import {fileURLToPath} from 'node:url'
export function glide(world,options={}){
 const {life,city,ground,pack}=world
 const camera=new Camera(),bird=raptor(pack.models.wings)
 const pilot=flight(city,ground,camera,bird),s=pilot.state
 const {start=[-56.936,3.72,233.387,.0005,17],at=5.994,frames=172,keys=[],inspect}=options
 const command={steer:0,vertical:0,soar:false,brake:false,stoop:false,look:0,tilt:0}
 const dt=1/60
 let t=at
 life.update(t,0,camera,s,true)
 pilot.reset(...start)
 for(let i=0;i<44;i++)pilot.update(dt,t,command,false,0)
 for(let i=0;i<17;i++)life.update(t,0,camera,s)
 let hits=0,thumps=0
 const collisions=[],wingHits=[]
 const round=k=>+k.toFixed(3)
 for(let i=0;i<frames;i++){
   const input={...command}
   for(const [a,b,k,v=true] of keys)if(i>=a&&i<b)input[k]=v
   t+=dt
   pilot.update(dt,t,input,true,0)
   if(s.hitCount>hits){
     const o=s.lastHit;hits=s.hitCount
     const at=a=>Math.hypot(a.drawX-o.x,a.drawZ-o.z)
     const p=[...city.nearby].filter(a=>Math.abs(a.y-o.y)<2).sort((a,b)=>at(a)-at(b))[0]
     const record=[i,o.kind,...[o.x,o.y,o.z,o.speed,o.after,o.closing].map(round)]
     if(p&&o.kind==='crowd')record.push(p.id,...[p.drawX,p.y,p.drawZ,p.avoidX,p.a,p.radius,p.size,p.disturbance].map(round))
     collisions.push(record)
   }
   if(s.wingHits>thumps){
     const o=s.lastWing;thumps=s.wingHits
     wingHits.push([i,o.kind,round(o.x),round(o.y),round(o.z)])
   }
   life.update(t,dt,camera,s)
   if(inspect)inspect(s,i,life.people,camera,bird,pilot.world.list)
 }
 return {at,hits,thumps,collisions,wingHits,x:round(s.p.x),z:round(s.p.z),speed:round(s.speed)}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const world=course()
 const n=Number(process.argv[2])||1
 for(let i=0;i<n;i++)console.log(JSON.stringify(glide(world,{at:5.994+i*2.51})))
}
