// Fast geometric companion to the depth readback. Count centre lines
// behind wood from the posed camera to body and feather supports. A leaf
// crossing or a neighbouring roof requires the separate rendered check.
import {field,flights} from './flight-lines.mjs'
import {canopy} from '../src/native/canopy.js'
import {launches} from '../src/native/courses.js'
import {join} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'
const {max,min,sin,cos,hypot,abs,atan2}=Math
const [out,...names]=process.argv.slice(2)
const rates=(process.env.RATES||'60').split(',').map(Number)
const world=field(),tree=canopy(),hit={}
const round=x=>+x.toFixed(5)
const maxOf=(rows,k)=>round(max(...rows.map(r=>r[k])))
const change=(a,b)=>a.map((v,i)=>v-b[i])
mkdirSync(out,{recursive:true})
const summary={}
const extra={
  pivot:{start:launches.canal,duration:4.97,
    input:t=>t>=2.4-1e-7&&t<3.4-1e-7?{brake:true,soar:true,steer:-1}:{stoop:true}},
  blooms:{start:launches.flowers,duration:6.7,
    input:t=>({stoop:true,vertical:t<1.4?-1:0,plunge:t>=2&&t<3.2})},
  rebound:{start:launches.canal,duration:4.4,
    input:t=>({stoop:true,steer:t<1.2?-1:0,soar:t>=47/30&&t<50/30})}
}
for(const name of names.length?names:Object.keys(flights))for(const fps of rates){
  const f=flights[name]??extra[name],rows=[]
  if(!f)throw Error('Unknown approach '+name)
  const mode=Number(process.env.VIEW||0)
  let prev
  const result=world.run({...f,plunge:true,fps,mode,after(s,{camera,pilot,eagle},time){
    const {rig,list}=pilot.world
    const n=tree.gather(list,s,time,mode?9:7.4)
    const c=camera.position,r=camera.rotation.array(),p=s.p,m=eagle.palette
    const frame=rows.length+1
    const row={frame,p:p.array().map(round),eye:c.array().map(round),n,body:0,left:0,right:0,wings:0,
      nearest:100,near:0,omega:0,accel:0,speed:0,edge:0,arm:s.arm,angle:0,
      eyeStep:0,jolt:0,travel:0,jump:0}
    camera.update()
    const matrix=camera.matrix
    // Measure the projected chest in a 1080-line frame. A boom can
    // jump sideways around a post even when its yaw stays smooth.
    const chest=[]
    function point(x,y,z,which,limit){
      const u=x-c.x,v=y-c.y,w=z-c.z
      const k=x*matrix[3]+y*matrix[7]+z*matrix[11]+matrix[15]
      const X=x*matrix[0]+y*matrix[4]+z*matrix[8]+matrix[12]
      const Y=x*matrix[1]+y*matrix[5]+z*matrix[9]+matrix[13]
      if(which==='body'&&k>.001)chest.push([X*540*camera.aspect/k,Y*540/k])
      row.edge=max(row.edge,k>.001?max(abs(X),abs(Y))/k:10)
      if(!n||!tree.trace(c,u,v,w,0,hit))return
      const d=hypot(u,v,w)
      if((1-hit.along)*d<limit)return
      row[which]++
      row.nearest=min(row.nearest,hit.along*d)
    }
    for(const x of [-.061,0,.061])for(const z of [-.157,0,.145])
      point(m[12]+m[0]*x+m[8]*z,m[13]+m[1]*x+m[9]*z,m[14]+m[2]*x+m[10]*z,'body',.42)
    for(let i=0;i<rig.length;i+=3)
      point(p.x+rig[i],p.y+rig[i+1],p.z+rig[i+2],i<rig.length/2?'left':'right',.234)
    row.wings=row.left+row.right
    if(n&&tree.trace(c,0,0,0,.24,hit)){
      row.near=hit.depth*(hit.radius+.24)
      row.branch=[hit.x,hit.y,hit.z,hit.radius].map(round)
    }
    const eye=c.array()
    row.angle=atan2(c.x-p.x,c.z-p.z)-s.yaw
    const centre=chest.length?chest[Math.floor(chest.length/2)]:null
    let omega,move,screen
    if(prev){
      omega=r.map((v,j)=>atan2(sin(v-prev.r[j]),cos(v-prev.r[j]))*fps)
      row.omega=hypot(...omega)
      if(prev.omega)row.accel=hypot(...omega.map((x,j)=>x-prev.omega[j]))*fps
      move=change(eye,prev.eye)
      row.eyeStep=hypot(...move)
      row.speed=row.eyeStep*fps
      if(prev.move)row.jolt=hypot(...change(move,prev.move))
      if(centre&&prev.centre){
        screen=change(centre,prev.centre)
        row.travel=hypot(...screen)
        if(prev.screen)row.jump=hypot(...change(screen,prev.screen))
      }
    }
    prev={eye,r,omega,move,centre,screen}
    for(const k of ['nearest','near','omega','accel','speed','edge','arm','angle','eyeStep','jolt','travel','jump'])row[k]=round(row[k])
    if(!Number.isFinite(row.jolt+row.jump+row.omega+row.speed+row.edge))throw Error(name+' invalid camera at '+frame)
    rows.push(row)
  }})
  const count=f=>rows.filter(f).length,total=k=>rows.reduce((v,r)=>v+r[k],0)
  const key=name+'-'+fps+'-'+mode
  const q=summary[key]={body:count(r=>r.body),wings:total('wings'),peak:maxOf(rows,'wings'),
    jolt:maxOf(rows,'jolt'),travel:maxOf(rows,'travel'),jump:maxOf(rows,'jump'),
    near:count(r=>r.near>0),worst:maxOf(rows,'near'),omega:maxOf(rows,'omega'),accel:maxOf(rows,'accel'),
    speed:maxOf(rows,'speed'),edge:maxOf(rows,'edge'),crop:count(r=>r.edge>1),arm:round(min(...rows.map(r=>r.arm)))}
  console.log(key,JSON.stringify(q))
  writeFileSync(join(out,key+'.json'),JSON.stringify({result,rows}))
  writeFileSync(join(out,'summary.json'),JSON.stringify(summary,null,2))
}
