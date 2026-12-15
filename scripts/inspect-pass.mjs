// Minimum envelope needed to touch a moving shoulder on one force step.
// Compare a translated wrist with the actual joint motion over the step.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const lib=path=>import(pathToFileURL(resolve(process.env.BASE||'.',path)))
const {field,flights}=await lib('scripts/flight-lines.mjs')
const {intersect}=await lib('src/native/clearance.js')
const {pilot,run,eagle}=field()
const w=pilot.world,move=w.fly,flex=w.flex
const {sin,cos,max}=Math
const rates=(process.env.RATES||'24,30,45,50,60,75,90,120,144,165,240').split(',').map(Number)
const target=process.argv.slice(2)
const round=x=>+x.toFixed(5)
const desc={
  market:{id:460,side:1,t:2.36,off:0,yaw:0,at:3},
  quay:{id:8999,side:-1,t:5.225,off:.58,yaw:.013,at:38.749}
}
const m=eagle.palette
function skin(out,side){
  const i0=side<0?1:26,points=eagle.wingData.contact[side<0?0:1]
  let i=0
  for(const [j,k,t,x,y,z] of points){
    for(let d=0;d<3;d++){
      const a=16*(i0+j)+d,b=16*(i0+k)+d
      const u=m[a]*x+m[a+4]*y+m[a+8]*z+m[a+12]
      const v=m[b]*x+m[b+4]*y+m[b+8]*z+m[b+12]
      out[i++]=u+(v-u)*t
    }
  }
}
const hit={},a=[],b=[]
function distance(o,i,dx,dy,dz,scale,maxRadius){
  const check=(r)=>{
    hit.at=1
    return intersect(hit,o,a[i],a[i+1],a[i+2],dx,dy,dz,r,r*.035/.042,scale)
  }
  if(!check(maxRadius))return Infinity
  let lo=0,hi=maxRadius
  for(let n=0;n<14;n++){
    const m=(lo+hi)*.5
    if(check(m))hi=m
    else lo=m
  }
  return hi
}
for(const name of target.length?target:Object.keys(desc))for(const fps of rates){
  const {id,side,t,off,yaw,at}=desc[name]
  const f=flights[name],start=f.start.slice()
  start[0]+=off*cos(start[3]);start[2]-=off*sin(start[3]);start[3]+=yaw
  const row={name,fps,translate:.23,pose:.23,flex:.23}
  let o
  w.fly=(s,dt,input,wind)=>{
    o=null
    if(Math.abs(s.elapsed-t)<.126){
      const q=w.list.find(x=>x.actor?.id===id&&!x.load)
      if(q&&!q.yielding){
        o={...q}
        skin(a,side)
      }
    }
    move(s,dt,input,wind)
  }
  w.flex=(s,dt)=>{
    function test(kind){
      if(!o)return
      if(kind!=='translate')skin(b,side)
      for(let i=0;i<a.length;i+=3){
        const shift=kind==='translate'
        const d=distance(o,i,shift?s.dx:b[i]-a[i],shift?s.dy:b[i+1]-a[i+1],shift?s.dz:b[i+2]-a[i+2],dt*fps,row[kind])
        if(d>=row[kind])continue
        row[kind]=d;row[kind+'At']=round(s.elapsed);row[kind+'Point']=i/3
      }
    }
    test('translate')
    test('pose')
    flex(s,dt)
    test('flex')
  }
  const r=run({start,input:f.input,plunge:true,fps,at,duration:t+.17})
  for(const k of ['translate','pose','flex'])row[k]=round(row[k])
  row.events=r.events.filter(e=>e.actor===id).map(e=>[e.kind,round(e.at)])
  console.log(JSON.stringify(row))
}
