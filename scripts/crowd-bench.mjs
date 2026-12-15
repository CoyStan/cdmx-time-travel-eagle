// Fixed-rate CPU cost and trajectory consistency for the crowd. The normal
// GPU test is scripts/pacing.cjs. Here, no draws are submitted.
import {createHash} from 'node:crypto'
import {course} from './flight-bench.mjs'
import {Camera,V3} from '../src/native/math.js'

const {life}=course()
const camera=new Camera(),p=new V3()
const state={p,speed:13.87,yaw:-Math.PI/2,manual:true,vx:13.87,vy:0,vz:0}
const ms=[],digest=createHash('sha256'),totals={active:0,nearby:0,reacting:0,contacts:0}
const samples=new Float32Array(15*life.people.length)
function fly(k,width,height,direction,rate){
  state.yaw=direction;state.speed=rate
  state.vx=-Math.sin(direction)*rate;state.vz=-Math.cos(direction)*rate
  const dt=1/60
  const t=dt*k
  p.set(width+t*state.vx,height[0]+.639*Math.sin(t*1.45),height[1]+t*state.vz)
  camera.position.set(p.x-.182*state.vx,p.y+.425,p.z-.182*state.vz)
  const start=performance.now()
  life.update(t+13,dt,camera,state)
  if(k<0)return
  ms.push(performance.now()-start)
  for(const key of Object.keys(totals))totals[key]+=life.stats[key]
  let n=0
  for(const a of life.near){
    const data=[a.id,a.x,a.y,a.z,a.drawX,a.drawZ,a.drawA,a.approach,a.sx,a.sz,a.pitch,a.disturbance,a.avoidX,a.avoidZ,a.authority]
    if(!data.every(Number.isFinite))throw Error('Invalid walker '+a.id)
    samples.set(data,n);n+=data.length
  }
  digest.update(samples.subarray(0,n))
}
for(const [x,pos,yaw,v] of [[-92,[3.26,210.57],-Math.PI/2,13.87],[14.28,[3.8,279],0,16.6],[1.39,[.43,245],0,26.11]]){
  for(let k=-51;k<351;k++)fly(k,x,pos,yaw,v)
}
ms.sort((a,b)=>a-b)
console.log(JSON.stringify({totals,frames:ms.length,median:ms[ms.length>>1],p95:ms[Math.floor(ms.length*.95)],poses:digest.digest('hex')},null,2))
