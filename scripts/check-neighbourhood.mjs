// Repeat the launch through the populated city at different phases.
// Offsets are in the starting position only. Nothing follows a waypoint.
import {field,flights} from './flight-lines.mjs'
import {mkdirSync,writeFileSync,appendFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
const {abs,hypot,max,min,atan2,cos,sin}=Math
const delta=x=>atan2(sin(x),cos(x))
const round=n=>+n.toFixed(5)
// The display can sample a pair of steps with opposite wrist motion.
// Record the post-flex support speed on each single step as well.
export function trackHands(pilot){
  const w=pilot.world,flex=w.flex,gather=w.gather,r=w.rig,last=r.slice()
  let peak=0,when=0,which=0,steps=0
  w.gather=(s,dt,time)=>{
    gather(s,dt,time)
    if(s.elapsed===0){
      peak=which=when=steps=0
      last.set(r)
    }
  }
  w.flex=(s,dt)=>{
    flex(s,dt)
    if(s.elapsed>0&&dt>0){
      for(let i=0;i<r.length;i+=3){
        const d=(r[i]-last[i])**2+(r[i+1]-last[i+1])**2+(r[i+2]-last[i+2])**2
        if(d>peak*peak*dt*dt){
          peak=Math.sqrt(d)/dt;which=i;when=s.elapsed
        }
      }
      steps++
    }
    last.set(r)
  }
  return ()=>({stepPeak:round(peak),stepWhen:round(when),steps,
    stepHand:(which<r.length/2?'L':'R')+((which%(r.length/2))/3)})
}
export function trial(run,name,{offset=0,yaw=0,alt=0,extra=0,at=3,fps=60,mode=0,until}={}){
  const f=flights[name],start=[...f.start]
  start[0]+=offset*cos(start[3]);start[2]-=offset*sin(start[3]);start[3]+=yaw
  start[1]+=alt;start[4]+=extra
  let prev,n=0,moving=0,low=0,deep=0,slow=0,peak=0,velocity=0,maxAngular=0,arm=1,approach=0
  let accel=0,cropped=0,tip=0,bird=0,danger=0,people=0,high=0,altitude=Infinity,hit=null,worst=null
  const duration=until??f.duration
  const tr=run({start,input:f.input,at,fps,mode,duration,plunge:true,after(s,{camera,pilot,life}){
    const rig=pilot.world.rig
    const {p}=s
    camera.update()
    const pos=camera.position.array(),m=camera.matrix
    const rot=camera.rotation.array()
    if(prev){
      const deltaP=pos.map((x,j)=>(x-prev.pos[j])*fps)
      const omega=rot.map((x,j)=>delta(x-prev.rot[j])*fps)
      const a=hypot(...omega)
      const speed=hypot(...deltaP)
      if(prev.omega)accel=max(accel,hypot(...omega.map((v,i)=>v-prev.omega[i]))*fps)
      maxAngular=max(maxAngular,a);velocity=max(velocity,speed)
      prev.omega=omega
    }
    let extent=0,travel=0
    for(let i=0;i<rig.length;i+=3){
      const u=p.x+rig[i],v=p.y+rig[i+1],w=p.z+rig[i+2]
      const z=u*m[3]+v*m[7]+w*m[11]+m[15]
      const x=u*m[0]+v*m[4]+w*m[8]+m[12],y=u*m[1]+v*m[5]+w*m[9]+m[13]
      extent=max(extent,z>.001?max(abs(x),abs(y))/z:10)
      if(prev)travel=max(travel,fps*hypot(prev.rig[i]-rig[i],prev.rig[i+1]-rig[i+1],prev.rig[i+2]-rig[i+2]))
    }
    const floor=s.altitude
    if(extent>1)cropped++
    if(s.speed<12)slow++
    if(s.arm<.6)danger++
    if(floor<2.2&&s.speed>14)low++
    if(floor<.66&&s.speed>14)deep++
    if(travel>tip){tip=travel;worst=round(s.elapsed)}
    if(s.lastHit&&!hit)hit=s.lastHit
    altitude=min(altitude,floor);high=max(high,floor)
    arm=min(s.arm,arm);peak=max(peak,extent)
    people=max(people,life.stats.reacting)
    moving+=s.speed/fps
    bird+=s.speed
    n++
    if(!prev)prev={rig:new Float32Array(rig.length)}
    prev.rig.set(rig);prev.pos=pos;prev.rot=rot
  }})
  const events=tr.events.map(e=>[e.kind,round(e.at),e.actor??e.surface??e.side,e.net?1:0])
  return {name,start,at,fps,mode,n,low,deep,slow,arm:round(arm),danger,peak:round(peak),cropped,tip:round(tip),worst,
    maxAngular:round(maxAngular),accel:round(accel),eyeSpeed:round(velocity),minimum:round(altitude),maximum:round(high),
    speed:round(bird/n),end:round(tr.end),min:round(tr.low),distance:round(moving),score:tr.best,skim:round(tr.skim),
    hard:tr.hits,wing:tr.wing,contacts:tr.contacts,brush:tr.brush,spills:tr.spills,hit,people,events,xyz:tr.position.map(round)}
}
export function *probes(suite){
  const names=['canal','street','tree','quay','turn','vault']
  if(suite==='clock'||suite==='reserve'){
    for(let i=0;i<37;i++){
      const at=suite==='clock'?i===0?3:round((i*17.24319+i*i*.7711+3)%361):round((i*43.7641+i*i*4.79+5.072)%373)
      for(const name of names)yield {name,at}
    }
  }else if(suite==='lane'||suite==='quiet'){
    const shifts=[-.72,-.58,-.45,-.26,-.11,0,.11,.26,.45,.58,.72]
    const vars=[0,-.006,.006,-.013,.013]
    for(const yaw of vars)for(const offset of shifts)for(const name of names.slice(0,4))
      yield {name,offset,yaw,at:suite==='lane'?3:38.749}
  }else if(suite==='speed'){
    for(const extra of [-1,1,-2,2,-3,3,5,8,11,14])for(const name of names.slice(0,4))for(const alt of [0,.7,-.4])yield {name,extra,alt}
  }else if(suite==='all'){
    for(const s of ['clock','lane','speed'])yield*probes(s)
  }else if(suite==='default'){
    for(const name of Object.keys(flights))yield {name}
  }else throw Error('Unknown suite '+suite)
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [out,suite='default',...names]=process.argv.slice(2)
  mkdirSync(out,{recursive:true})
  const {run,life,pilot}=field(),hands=trackHands(pilot)
  const path=join(out,suite+'.jsonl')
  const options=[...probes(suite)].filter(o=>!names.length||names.includes(o.name))
  console.log('population',JSON.stringify(life.stats),'probes',options.length)
  writeFileSync(path,'')
  let i=0
  for(const spec of options){
    const r=trial(run,spec.name,{...spec,fps:+process.env.RATE||60})
    appendFileSync(path,JSON.stringify({...r,spec,...hands()})+'\n')
    if(++i%12===0||i===options.length)console.log(suite,i+'/'+options.length)
  }
}
