// Independent fine subdivision of relative motion. Check entrance time
// on both caps and the moving cylinder, including nearly parallel motion.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {movingEntry} from '../src/native/boughs.js'
import {random} from '../src/native/math.js'
const {max,min,sin,cos}=Math
const rng=random(304109)
const rand=(a=1)=>a*(2*rng()-1)
const exact=(old,q,x,y,z,dx,dy,dz,r)=>{
  const len=t=>{
    const a=x+t*dx-(1-t)*old.x-t*q.x,b=y+t*dy-(1-t)*old.y-t*q.y,c=z+t*dz-(1-t)*old.z-t*q.z
    const u=(1-t)*old.u+t*q.u,v=(1-t)*old.v+t*q.v,w=(1-t)*old.w+t*q.w
    const h=max(0,min(1,(a*u+b*v+c*w)/max(1e-14,u*u+v*v+w*w)))
    return Math.sqrt((a-h*u)**2+(b-h*v)**2+(c-h*w)**2)-r-q.radius
  }
  let lo=2,hi=2,deep=9
  for(let j=0;j<=512;j++){
    const t=j/512,d=len(t)
    if(d<=0&&hi===2){lo=max(0,t-1/512);hi=t}
    deep=min(deep,d)
  }
  if(hi!==2)for(let j=0;j<16;j++){
    const mid=.5*(lo+hi)
    if(len(mid)>0)lo=mid
    else hi=mid
  }
  return {deep,hi,len}
}
const count=Number(process.env.COUNT)||32768
const out={count,hits:0,movesIn:0,movesOut:0,missed:0,early:0,fake:0,worst:0,late:0,depthGap:0,cases:[]}
const point={}
for(let i=0;i<count;i++){
  const height=i%13===0?0:rng()*1.26
  const old={x:0,y:0,z:0,u:0,v:height,w:0}
  const radius=.013+rng()**3*.68
  const q={x:rand(.054),y:rand(.022),z:rand(.054),u:rand(.065),v:height+rand(.043),w:rand(.063),radius}
  const r=[.071,.098,.147,.21][i%4]
  const a=rand(Math.PI),d=r+radius+.03+rand(.191)
  const x=sin(a)*d,y=-d+rng()*(height+2*d),z=cos(a)*d
  const dx=rand(.41),dy=rand(.33),dz=rand(.39)
  const data=[x,y,z,dx,dy,dz,r]
  const hit=movingEntry(point,q,old,...data,1/120)
  const {deep,hi,len}=exact(old,q,...data)
  if(hi<2)out.hits++
  if(len(0)>0&&len(1)<=0)out.movesIn++
  if(len(0)<=0&&len(1)>0)out.movesOut++
  const report=()=>{
    if(out.cases.length<12)out.cases.push({i,old,q,data,hit,deep,hi,impact:hit?{...point}:null})
  }
  if(!hit){if(hi<2){out.missed++;report()}continue}
  const time=point.entry
  const gap=len(time)
  out.worst=max(gap,out.worst)
  if(hi===2&&gap>.000011){out.fake++;report()}
  if(hi<2&&time<hi-.002){out.early++;report()}
  if(time>hi+.00005){out.late++;report()}
  out.depthGap=max(out.depthGap,-deep-point.depth*(r+radius))
  assert.ok(time>=0&&time<=1&&point.closing<=point.relative+.00001)
}
console.log(JSON.stringify({...out,cases:undefined}))
writeFileSync(process.argv[2],JSON.stringify(out,null,2))
assert.ok(out.missed===0&&out.fake===0&&out.late===0&&out.early===0)
