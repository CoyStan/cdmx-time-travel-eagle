// Compare the motion and visibility of the actual schools in manual
// canal dives. Projection is only a screen-space estimate. The renderer
// and readbacks still determine visibility behind feathers and caustics.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {field,flights} from './flight-lines.mjs'
import {launches} from '../src/native/courses.js'
import {fishery,swimPose} from '../src/native/shoals.js'
const {abs,hypot,round,max,min}=Math
const fixed=x=>+x.toFixed(4)
const [out,...filter]=process.argv.slice(2)
mkdirSync(out,{recursive:true})
const {run,city,camera,s}=field()
const lake=fishery(city)
const v=new Float64Array(24)
camera.aspect=Number(process.env.ASPECT||16/9)
const rates=(process.env.RATES||'24,30,60,120').split(',').map(Number)
const flightsInWater={
  breach:t=>({plunge:t<1.67-1e-8,soar:t>=1.67-1e-8&&t<1.77-1e-8}),
  duck:t=>({stoop:true,plunge:t>=1.26-1e-8&&t<2.02-1e-8,soar:t>=2.02-1e-8&&t<2.12-1e-8}),
  plunge:t=>({plunge:t<3.6}),
  blooms:t=>({stoop:true,vertical:t<1.4?-1:0,plunge:t>=2&&t<3.2}),
  skim:{stoop:true}
}
for(const [key,input] of Object.entries(flightsInWater))for(const fps of rates){
  if(filter.length&&!filter.includes(key))continue
  let angle=0,moving=0,close=0,maxMove=0,maxTurn=0,low=24,gap=24,seen=0
  const rows=[]
  const start=key==='blooms'?launches.flowers:flights.canal.start
  const tr=run({start,input,duration:key==='blooms'?4.6:4,fps,plunge:true,after(s){
    const {p}=s,eye=camera.position
    if(eye.y>.36)return
    camera.update()
    const m=camera.matrix
    let visible=0,reacting=0,n=0,span=0,dist=50,nearest=50,shoals=[]
    lake.nearby(eye.x,eye.z,17,q=>{
      const e=s.shoals.findLast(a=>a.id===q.id&&a.at<=s.elapsed)
      let count=0
      for(const f of q.fish){
        swimPose(v,0,q,f,e,s.elapsed)
        swimPose(v,12,q,f,e,s.elapsed-1/fps)
        const [x,y,z,length,yaw]=v
        low=min(low,y)
        assert.ok(hypot(x-q.x,z-q.z)<=q.space+.0001)
        assert.ok(y<-.125&&y>-3.39)
        maxMove=max(maxMove,hypot(x-v[12],y-v[13],z-v[14])*fps)
        maxTurn=max(maxTurn,abs(yaw-v[16])*fps)
        n++
        const w=x*m[3]+y*m[7]+z*m[11]+m[15]
        const u=x*m[0]+y*m[4]+z*m[8]+m[12],h=x*m[1]+y*m[5]+z*m[9]+m[13]
        const body=hypot(x-p.x,y-p.y,z-p.z)
        nearest=min(nearest,body)
        if(w<=0||abs(u)>w||abs(h)>w||w>12.5)continue
        visible++;count++
        span=max(span,length*360*camera.projection[5]/w)
        dist=min(dist,w)
        if(v[8]>.14)reacting++
      }
      if(count)shoals.push([q.id,count])
    })
    angle=max(angle,span);seen+=+(visible>0);moving+=+(reacting>0)
    gap=min(gap,nearest);close+=+(dist<5)
    // Is there room in the frame to see the belly of the log?
    const ships=[]
    for(const b of city.boats){
      if(abs(b.x-eye.x)>16||abs(b.z-eye.z)>16||eye.y>-.4)continue
      let count=0,widest=0
      for(let j=-6;j<=6;j++){
        const u=j*.422*b.size
        const x=b.x+u*Math.sin(b.a),y=-.276,z=b.z+u*Math.cos(b.a)
        const w=x*m[3]+y*m[7]+z*m[11]+m[15]
        const a=x*m[0]+y*m[4]+z*m[8]+m[12],h=x*m[1]+y*m[5]+z*m[9]+m[13]
        if(w<.1||w>13||abs(a)>.951*w||abs(h)>.917*w)continue
        count++;widest=max(widest,1.0/w)
      }
      if(count)ships.push([b.id,count,fixed(widest)])
    }
    rows.push({t:fixed(s.elapsed),frame:round(s.elapsed*fps),eye:[eye.x,eye.y,eye.z].map(fixed),
      n,visible,reacting,span:fixed(span),dist:fixed(dist),nearest:fixed(nearest),shoals,ships,
      pitch:fixed(camera.rotation.x),depth:fixed(s.depth),keel:s.waterRun?.keel})
  }})
  const id=tr.events.find(e=>e.kind==='breach')?.craft
  const hull=rows.filter(r=>r.ships.some(([i,n])=>i===id&&n>=3)).map(r=>r.frame)
  const summary={key,fps,frames:rows.length,seen,moving,close,hull,low:fixed(low),gap:fixed(gap),
    maxMove:fixed(maxMove),maxTurn:fixed(maxTurn),maxPixels:fixed(angle),count:s.flushed,sites:s.shoals}
  console.log(key,fps,rows.length,seen,moving,close,summary.gap,summary.maxPixels,s.flushed,
    'keel',hull.length,hull[0],hull.at(-1))
  writeFileSync(join(out,key+'-'+fps+'.json'),JSON.stringify({summary,rows})+'\n')
}
