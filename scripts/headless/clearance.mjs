// Vertex-to-support distance, in metres, at real points on two flights.
// On the actor this includes panel motion, face keys and joint volume.
// On the wing it includes the two-weight skins after contact compliance.
// It is a sampled separation, not a signed or continuous volume test.
import {writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {field,flights} from '../flight-lines.mjs'
import {localDevice,actorStage,sculpt} from './actor-stage.mjs'
import {walkers} from './walkers.mjs'
const {cos,sin,abs,max,min,sqrt}=Math
const round=x=>+x.toFixed(6)
// Check every vertex of the major flight surfaces when the contact
// supports are close. Exclude the independent coverts driven by the
// feather compute pass. No proxy is used for their displacement.
function flightMesh(bytes,m,side,body,limit){
  const grid=new Map()
  const idx=(x,y,z)=>x+128*(y+128*z)
  const cell=x=>Math.floor(x*14)
  let loY=Infinity,hiY=-Infinity,loX=Infinity,hiX=-Infinity,loZ=Infinity,hiZ=-Infinity
  for(let i=0;i<body.length;i+=4){
    const x=body[i],y=body[i+1],z=body[i+2]
    loX=min(loX,x);hiX=max(hiX,x);loY=min(loY,y);hiY=max(hiY,y);loZ=min(loZ,z);hiZ=max(hiZ,z)
    const k=idx(cell(x),cell(y),cell(z))
    if(!grid.has(k))grid.set(k,[])
    grid.get(k).push(i)
  }
  let best=limit,r2=limit*limit,pair=null,n=0
  for(let i=0;i<bytes.length;i+=40){
    const a=bytes.readInt16LE(i+28),b=bytes.readInt16LE(i+30)
    if(bytes.readInt16LE(i+34)>0||(side<0?a>=26:a<26))continue
    const t=bytes.readInt16LE(i+32)/16384
    const x=bytes.readFloatLE(i),y=bytes.readFloatLE(i+4),z=bytes.readFloatLE(i+8)
    n++
    function axis(d){
      const u=a*16+d,v=b*16+d
      const j=m[u]*x+m[u+4]*y+m[u+8]*z+m[u+12]
      return j+t*(m[v]*x+m[v+4]*y+m[v+8]*z+m[v+12]-j)
    }
    const X=axis(0)
    if(X<loX-best||X>hiX+best)continue
    const Y=axis(1),Z=axis(2)
    if(Y<loY-best||Y>hiY+best||Z<loZ-best||Z>hiZ+best)continue
    for(let u=cell(X-best);u<=cell(X+best);u++)
    for(let v=cell(Y-best);v<=cell(Y+best);v++)
    for(let w=cell(Z-best);w<=cell(Z+best);w++){
      const ids=grid.get(idx(u,v,w))
      if(!ids)continue
      for(const j of ids){
        const d=(X-body[j])**2+(Y-body[j+1])**2+(Z-body[j+2])**2
        if(d>=r2)continue
        r2=d;best=sqrt(d)
        pair={distance:round(best),wing:[X,Y,Z].map(round),wingId:i/40,actor:Array.from(body.subarray(j,j+3),round),
          material:body[j+3],vertex:j/4}
      }
    }
  }
  return {vertices:n,limit,pair}
}
function closest(points,m,side,body){
  const base=side<0?1:26,p=[0,0,0]
  let nearest={},r2=Infinity
  for(let i=0;i<points.length;i++){
    const [j,k,t,x,y,z]=points[i]
    for(let d=0;d<3;d++){
      const a=16*(base+j)+d,b=16*(base+k)+d
      const u=m[a]*x+m[a+4]*y+m[a+8]*z+m[a+12]
      const v=m[b]*x+m[b+4]*y+m[b+8]*z+m[b+12]
      p[d]=u+(v-u)*t
    }
    const [X,Y,Z]=p
    for(let a=0;a<body.length;a+=4){
      const v=body[a+1]-Y
      if(v*v>=r2)continue
      const u=body[a]-X,w=body[a+2]-Z
      const r=u*u+v*v+w*w
      if(r>=r2)continue
      r2=r
      nearest={wing:p.map(round),point:i,actor:Array.from(body.subarray(a,a+3),round),material:body[a+3],vertex:a/4}
    }
  }
  assert.ok(Number.isFinite(r2))
  return {distance:round(sqrt(r2)),...nearest}
}
const cases={
  market:{id:460,side:1,t:2.367,off:0,yaw:0,at:3},
  quay:{id:8999,side:-1,t:5.225,off:.58,yaw:.013,at:38.749}
}
async function main(){
  const [out,...names]=process.argv.slice(2)
  mkdirSync(out,{recursive:true})
  const gpu=await localDevice(),mesh=sculpt()
  const world=field({cast:true}),{run,life,eagle,scene}=world
  const stage=await actorStage(gpu,world),sample=await walkers(gpu,stage,mesh)
  const rates=(process.env.RATES||'30,60,120').split(',').map(Number)
  const pre=+(process.env.PREROLL||.68),radius=+(process.env.WINDOW||.103)
  const log={adapter:gpu.info,pre,radius,runs:[]}
  const dump=()=>writeFileSync(join(out,'clearance.json'),JSON.stringify(log,null,2))
  for(const name of names.length?names:Object.keys(cases))for(const fps of rates){
    const {id,side,t,off,yaw,at}=cases[name]
    const f=flights[name],start=f.start.slice(),reads=[]
    start[0]+=off*cos(start[3]);start[2]-=off*sin(start[3]);start[3]+=yaw
    const actor=life.people.find(a=>a.id===id)
    const info={name,fps,at,id,kind:actor.kind,side,start,minActors:Infinity,maxActors:0,dispatches:0,rows:[]}
    console.log('Approach',name,id,fps)
    const tr=run({start,input:f.input,at,plunge:true,fps,duration:t+radius+1/fps,after(s,world,now){
      if(s.elapsed<t-pre)return
      const cmd=gpu.device.createCommandEncoder()
      stage.draw(cmd,s,!info.dispatches)
      info.dispatches++
      info.minActors=min(info.minActors,scene.company.count)
      info.maxActors=max(info.maxActors,scene.company.count)
      if(abs(s.elapsed-t)<radius){
        const time=round(s.elapsed)
        const get=sample(cmd,id,actor.kind,s,now),palette=eagle.palette.slice()
        const row={time,pos:s.p.array().map(round),centre:[actor.drawX,actor.y,actor.drawZ].map(round),
          tuck:round(s.tuck),check:round(side<0?s.checkLeft:s.checkRight),cloth:stage.cast.cloth.lookup[id],
          reaction:actor.response?.type||0}
        reads.push(async()=>{
          const body=await get()
          const nearest=closest(eagle.wingData.contact[side<0?0:1],palette,side,body)
          if(nearest.distance<.28)nearest.primary=flightMesh(mesh.vertices('wings'),palette,side,body,nearest.distance+.005)
          assert.ok(Math.hypot(...nearest.actor.map((v,i)=>v-row.centre[i]))<2.35)
          info.rows.push({...row,...nearest})
        })
      }
      gpu.device.queue.submit([cmd.finish()])
    }})
    await gpu.device.queue.onSubmittedWorkDone()
    for(const pull of reads)await pull()
    assert.ok(info.rows.length&&gpu.info.errors.length===0)
    info.events=tr.events.filter(e=>e.actor===id)
    info.closest=info.rows.reduce((a,b)=>a.distance<b.distance?a:b)
    info.primary=info.rows.map(q=>q.primary?.pair&&{...q.primary.pair,time:q.time}).filter(Boolean).sort((a,b)=>a.distance-b.distance)[0]
    log.runs.push(info)
    console.log('Closest',name,fps,info.closest.time,info.closest.distance,'m',info.closest.material,'primary',info.primary?.distance,info.events.map(q=>q.kind))
    dump()
  }
  gpu.device.destroy()
}
main().then(()=>process.exit(0),e=>{console.error(e.stack);process.exit(1)})
