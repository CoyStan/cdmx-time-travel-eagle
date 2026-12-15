// Mirror the timing and controls of a keyboard player without a renderer.
// The browser capture checks both metadata and the actual displayed frames.
import {resumeFlight,resumeNeighbours} from '../src/native/relaunch.js'
import {field} from '../scripts/flight-lines.mjs'
import {focusClock,frameDelta} from '../src/native/focus.js'
import {intersect} from '../src/native/clearance.js'
import {freeSites} from '../src/native/sites.js'
import {takes} from './takes.mjs'
import {writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
export function pilotLine(){
 const sim=field()
 const {pilot,camera,eagle,city,life,s,ground}=sim
 const clock=focusClock(),list=[]
 const f=x=>Number.isFinite(x)?+x.toFixed(3):x
 function run({site=1,start=freeSites[site]?.start,at=freeSites[site]?.at??3,glide=!!freeSites[site]?.glide,keys=[],seconds=7,mode=0,fps=60,quiet=false,print=false,interval=.113,control,after,step,launch,people=true}={}){
   const frames=[]
   if(launch){at=launch.at;start=launch.start;glide=true}
   clock.restart(launch?.pose?.focusRate)
   life.restart()
   life.update(at,0,camera,s,true)
   pilot.reset(...start)
   s.firstDive=!glide
   if(launch){
     resumeFlight(s,launch,eagle,life.boats)
     pilot.update(0,at,{},true,mode)
   }else pilot.update(.016,at,{},false,mode)
   life.update(at,0,camera,s,!people)
   if(launch?.approach)resumeNeighbours(launch,life)
   const cues=[],events=[]
   let held=false,time=at,i=0,lastFrame=-1,last='',arm=1,body=0,lens=0,peak=0,min=100,omega=0,drift=0,travel=0,hitTime=0,seen=0
   const initial=.5*s.speed*s.speed+s.p.y*9.81
   const prior=camera.position.clone(),p0=s.p.clone()
   let angle=camera.rotation.y
   for(let rt=0;rt+1e-6<seconds;i++){
     const dtWall=step?step(i,rt):frameDelta(1000/fps)
     const down=name=>keys.some(([a,b,q])=>q===name&&(step?rt+1e-6>=a&&rt+1e-6<b:i>=Math.round(a*fps)&&i<Math.round(b*fps)))
     const input=control?control(rt,s,sim,i):{
       steer:+down('KeyD')-down('KeyA'),vertical:+down('KeyW')-down('KeyS'),tuck:down('KeyE'),
       focus:down('KeyZ'),brake:down('KeyQ'),stoop:down('ShiftLeft'),soar:down('Space'),plunge:down('KeyF'),snatch:down('KeyJ')}
     if(input.soar&&!held)pilot.beat()
     held=input.soar
     const dt=clock.tick(dtWall,input.focus)
     time+=dt
     pilot.update(dt,time,input,true,mode)
     s.focusRate=clock.speed
     s.raceTime=s.elapsed+clock.delay
     life.update(time,dt,camera,s,!people)
     const p=s.p,k=camera.position
     arm=Math.min(arm,s.arm)
     min=Math.min(min,s.speed)
     if(i)peak=Math.max(peak,Math.hypot(k.x-prior.x,k.y-prior.y,k.z-prior.z)/dtWall)
     prior.copy(k)
     const diff=camera.rotation.y-angle
     if(i)omega=Math.max(omega,Math.abs(Math.atan2(Math.sin(diff),Math.cos(diff)))/dtWall)
     angle=camera.rotation.y
     travel+=Math.hypot(p.x-p0.x,p.y-p0.y,p.z-p0.z)
     p0.copy(p)
     const residual=.5*s.speed*s.speed+9.81*p.y-initial-s.work-s.flowWork+s.losses+s.brakingWork
     drift=Math.max(drift,Math.abs(residual))
     ground.cover.query(list,p.x,p.y,p.z,9)
     for(const o of list){
       if(o.kind!=='wall'&&o.kind!=='post'&&o.kind!=='bridge'&&o.kind!=='beam')continue
       if(intersect({at:1},o,p.x,p.y,p.z,0,0,0,.349,.174))body++
       if(intersect({at:1},o,k.x,k.y,k.z,0,0,0,.093,.093))lens++
     }
     const row=[i,rt+dtWall,s.elapsed,p.x,p.y,p.z,s.speed,s.yaw,s.bank,s.groundLine,s.arm,s.focusTurn,s.focusSweep*180/Math.PI,camera.rotation.y,s.wallAim?.side||'-',s.windowCount,s.pushCount,s.hitCount,s.wingHits,s.touches,s.line.total].map(f)
     frames.push(row)
     const status=[s.wall?.side,s.windowCount,s.pushCount,s.hitCount,s.wingHits,s.touches,s.focusCount,s.snatches].join('-')
     if(print&&(rt-lastFrame>interval||status!==last)){
       lastFrame=rt
       console.log(row.join(' '))
     }
     last=status
     if(s.sequence!==seen){
       for(const e of s.moments)if(e.id>seen){
         events.push(Object.fromEntries(Object.entries(e).filter(([,v])=>typeof v!=='object')))
         if(e.kind==='strike')hitTime=rt
       }
       seen=s.sequence
     }
     rt+=dtWall
     if(after?.(s,sim,rt,dt,time)===false)break
   }
   const out=[site,fps,s.windowCount,s.pushCount,s.mostRebounds,s.focusCount,s.snatches||0,s.hitCount,s.wingHits,s.touches,body,lens,arm,s.speed,s.p.x,s.p.y,s.p.z,-s.yaw*180/Math.PI,travel,s.line.total,s.line.longest,min,peak,omega,drift].map(f)
   if(print)console.log('events',events.filter(e=>e.kind!=='scuff').map(e=>e.kind+'@'+f(e.at)+(e.surface?' '+e.surface:'')).join(' '))
   if(!quiet)console.log('pilot',out.join(' '))
   return {out,frames,events,keys,start,site,seconds,at,drift}
 }
 return {sim,run}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const {run}=pilotLine()
 const env=process.env
 const rows=[]
 const input=JSON.parse(env.OPTS||'{}')
 console.log('i rt elapsed x y z speed yaw bank goal arm focus sweep eye wall windows pushes hits wings people score')
 console.log('pilot site fps windows push streak corners snatches hits wing touches body lens arm end x y z heading travel score chain min peak omega drift')
 for(const plan of env.PLANS?JSON.parse(env.PLANS):[takes[process.argv[2]]??{}]){
   const result=run({print:!!env.SHOW,...plan,...input})
   rows.push(result)
 }
 if(process.argv[3])writeFileSync(process.argv[3]+'.json',JSON.stringify(rows))
}
