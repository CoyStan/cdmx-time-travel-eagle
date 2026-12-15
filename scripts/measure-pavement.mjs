// Distances from deformed vertices to a flat street in world metres.
// The rigid pack is exact. Hands and soles use the packed four weights,
// without the normal or crease adjustments made by the surface shader.
// Cloth is judged separately in the images. It carries a further moving
// displacement and a floor constraint beyond the palette read here.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import {STRIDE,surf} from '../src/native/materials.js'
const bytes=gunzipSync(readFileSync('public/art/sculpt.bin.gz'))
const {models}=JSON.parse(bytes.toString('utf8',4,4+bytes.readUInt32LE(0)))
const raw=bytes.subarray((bytes.readUInt32LE(0)+7)&~3)
const cache=new Map()
const carrier=k=>[0,6,7].includes(k)
const cargo=new Set([surf.harvest,surf.plait,surf.plain,surf.timber,surf.slip,surf.loom])
const round=x=>Number.isFinite(x)?+x.toFixed(4):null
const {min,max,hypot}=Math

export function points(model){
  if(cache.has(model))return cache.get(model)
  const m=models['actor'+model+'0']
  const part={}
  for(let i=m.v*STRIDE;i<(m.v+m.nv)*STRIDE;i+=STRIDE){
    const x=raw.readFloatLE(i),y=raw.readFloatLE(i+4),z=raw.readFloatLE(i+8)
    const w=[],j=[]
    if(raw.readInt16LE(i+34)<0)continue
    for(let k=0;k<4;k++){
      const u=raw.readUInt16LE(i+28+k*2)
      if(u&1023){j.push(u>>>10);w.push((u&1023)/1023)}
    }
    let key
    const id=j[0]
    if(id===2&&j.length===1&&carrier(model)&&z<-.121&&cargo.has(raw[i+27]))key='load'
    else if(id===10||id===21||id===23||id===25)key='handR'
    else if(id===16||id===22||id===24||id===26)key='handL'
    else if(id===7)key='footR'
    else if(id===13)key='footL'
    else if(id===0&&y<.88&&raw[i+27]>=surf.face0&&raw[i+27]<=surf.face3)key='hips'
    else if(id===6||id===12)key='shin'
    else continue
    const v=part[key]??=[]
    v.push({x,y,z,j,w})
  }
  cache.set(model,part)
  return part
}

export function gaps(model,row){
  const {pose:a,y:floor}=row
  const out={}
  for(const [name,v] of Object.entries(points(model))){
    let lo=Infinity
    for(const q of v){
      let h=0
      for(let i=0;i<q.j.length;i++){
        const k=12*q.j[i]+4
        h+=q.w[i]*(a[k]*q.x+a[k+1]*q.y+a[k+2]*q.z+a[k+3])
      }
      lo=min(lo,h)
    }
    out[name]=lo-floor
  }
  return out
}

export function pivot(track,row,j){
  const {pose:a}=row,[x,y,z]=track.joints[j]
  const p=[]
  for(let k=12*j;k<12*j+12;k+=4)p.push(x*a[k]+y*a[k+1]+z*a[k+2]+a[k+3])
  return p
}
function rotation(a,b,j){
  const o=j*12
  let trace=0
  for(let i=o;i<o+3;i++){
    const p=hypot(a[i],a[i+4],a[i+8])*hypot(b[i],b[i+4],b[i+8])
    trace+=(a[i]*b[i]+a[i+4]*b[i+4]+a[i+8]*b[i+8])/p
  }
  return Math.acos(max(-1,min(1,(trace-1)*.5)))
}

export function measureLanding(track){
  const {kind,rows}=track
  const deep={},high={},time={},fast={},radians={}
  let prev,planted=0,reach=-Infinity
  for(const row of rows){
    if(row.t<0)break
    const low=gaps(kind,row)
    const hold=track.type!==1&&row.t>.64&&row.t<1.315
    for(const k in low){
      if((deep[k]??Infinity)>low[k]){deep[k]=low[k];time[k]=row.t}
      if(hold)high[k]=max(high[k]??-Infinity,low[k])
    }
    if(hold){
      planted++
      for(const j of [10,16])reach=max(reach,pivot(track,row,j)[1]-row.y)
    }
    if(prev){
      const rate=1/(row.at-prev.at)
      for(const [k,j] of [['upper',8],['forearm',9],['wrist',10],['sleeve',28]]){
        const left=j===28?29:j+6
        radians[k]=max(radians[k]||0,rotation(prev.pose,row.pose,j)*rate,rotation(prev.pose,row.pose,left)*rate)
      }
      const velocity=j=>{
        const p=pivot(track,row,j),q=pivot(track,prev,j)
        return hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])/(row.at-prev.at)
      }
      for(const [k,j] of [['head',4],['knee',6],['ankle',7],['elbow',9],['hand',10]]){
        fast[k]=max(fast[k]||0,velocity(j),j===4?0:velocity(j+6))
      }
    }
    prev=row
  }
  const rounded=m=>Object.fromEntries(Object.keys(m).map(k=>[k,round(m[k])]))
  return {planted,reach:round(reach),deep:rounded(deep),high:rounded(high),time:rounded(time),fast:rounded(fast),radians:rounded(radians)}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  for(const f of process.argv.slice(2)){
    const {tracks}=JSON.parse(readFileSync(f,'utf8'))
    for(const t of tracks)console.log(t.id,t.kind,t.type,JSON.stringify(measureLanding(t)))
  }
}
