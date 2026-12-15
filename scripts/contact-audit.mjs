import {inspectBird} from './raptor/audit.mjs'
import {course,maneuvers} from './flight-bench.mjs'
import {Camera,V3,random} from '../src/native/math.js'
import {flight} from '../src/flight.js'
import {director} from '../src/tour.js'
import {raptor} from '../src/native/raptor.js'
import {intersect} from '../src/native/clearance.js'
import {mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const {max,abs,hypot,min,round,cos,sin}=Math
const stat=x=>round(x*1e3)/1e3
const origin='output/playwright/v4/bench/'
const empty={stoop:false,soar:false,steer:0,vertical:0,brake:false,look:0,tilt:0}
const solid=o=>!['crowd','cloth','leaves','paddler'].includes(o.kind)
const inside=(obj,x,y,z,r=0)=>{
  if(y<obj.lo-r||y>obj.hi+r)return false
  const a=(x-obj.x),b=(z-obj.z)
  const u=abs(a*obj.c-b*obj.s),v=abs(a*obj.s+b*obj.c)
  if(obj.round)return (u/(obj.w+r))**2+(v/(obj.d+r))**2<1
  const h=max(0,y-obj.lo)
  return u<obj.w+r-h*(obj.leanX||0)&&v<obj.d+r-h*(obj.leanZ||0)
}
const demo=[[.01,'soar',true],[.13,'soar',false],[.36,'stoop',true],[4.73,'stoop',false],[5.38,'steer',-1],[5.66,'soar',true],[5.9,'steer',0],[6.11,'steer',1],[6.47,'steer',0],[6.94,'soar',false],[7.15,'steer',1],[8.68,'steer',0],[8.83,'vertical',1],[9.7,'vertical',0],[10.32,'soar',true],[10.7,'vertical',1],[11.54,'vertical',0],[12.28,'steer',1],[13.6,'steer',0],[13.73,'soar',false]]
export const scripted={...maneuvers,
  raking:{start:maneuvers.manual.start,duration:14.64,control(t,k){for(const [when,input,value] of demo)if(t>=when)k[input]=value;else break}},
  pole:{start:[-6.91,5.18,158,0,21],duration:6,control:(t,k)=>{k.soar=t>2}},
  leaves:{start:[-9.55,6.23,155,0,18],duration:4,control:()=>{}},
  flare:{start:[2,3.56,82,0,15],duration:5.26,control:(t,k)=>{k.stoop=t<242/60;k.brake=t>=100/60;k.soar=t>=242/60;k.vertical=k.soar?1:0}},
  perch:{start:[2,2.06,82,0,4.8],duration:6.43,control:(t,k)=>{k.brake=t<5;k.stoop=t<5;k.soar=t>=5;k.vertical=k.soar?1:0}},
  aisle:{start:[-32.3,3.13,231,0,18],duration:4,control:(t,k)=>{k.soar=t>1.73}},
}
export function audit(world,setup,fps=60,mode=0,offset=3,crowd=false){
  const {city,ground,life}=world
  const camera=new Camera(),bird=raptor(world.pack.models.wings)
  const pilot=flight(city,ground,camera,bird),s=pilot.state,ctrl={...empty}
  const guide=director(),dt=1/fps
  life.update(offset,0,camera,s,true)
  pilot.reset(...setup.start)
  for(let i=0;i<24;i++)pilot.update(dt,offset,ctrl,false,mode)
  let standing=0,landed=0,longest=0,spin=0,lens=0,view=0,body=0,vanes=0,hits=0,corner=0,done=false
  let narrow=0,canopy=0,wet=0,through=0,furthest=0,wingWater=0,overlap=0,peak=0
  let last=null
  const issue=[],collisions=[],trace=[],angles=[],speeds=[],sample={}
  const test=process.argv.includes('--mesh')?inspectBird(process.argv.find(k=>k.startsWith('--parts='))?.slice(8).split(',')||(process.argv.includes('--all')?['wings','tail','mantle','head','feet']:['wings'])):null
  const loc=new V3(),prev=new V3(),now=new V3(),drive=new V3()
  const q=(a,f)=>a.sort((a,b)=>a-b)[floorIndex(a,f)]
  for(let i=0;i<setup.duration*fps;i++){
    const t=i*dt
    const guided=!setup.control||t<setup.release
    const held=ctrl.soar
    Object.assign(ctrl,empty)
    if(guided){
      if(!guide(s,ctrl)){done=true;break}
    }else{
      setup.control(t,ctrl)
      if(!held&&ctrl.soar)pilot.beat()
    }
    const {position:eye}=camera
    loc.copy(eye)
    camera.getWorldDirection(prev)
    pilot.update(dt,offset+t,ctrl,true,mode)
    life.update(offset+t,dt,camera,s,!crowd)
    const p=s.p
    camera.getWorldDirection(now)
    drive.subVectors(eye,p)
    const speed=loc.distanceTo(eye)*fps
    const rot=prev.distanceTo(now)*fps
    const distance=eye.distanceTo(p)
    let wall='',side='',hidden='',entered='',blade=''
    if(s.hitCount>hits){
      hits=s.hitCount;collisions.push(s.lastHit)
    }
    if(s.under)through++
    if(s.skim>.5)wet++
    if(s.resting&&s.speed<2.78){standing++;landed++;longest=max(longest,standing)}else standing=0
    if(i){
      angles.push(rot);speeds.push(speed)
      spin=max(spin,rot);lens=max(lens,speed)
    }
    if(!guided){
      for(const o of pilot.world.list){
        if(!solid(o)){
          if(o.kind==='leaves'&&inside(o,eye.x,eye.y,eye.z))canopy++
          if(o.kind==='crowd'&&inside(o,p.x,p.y,p.z,.061))overlap++
          continue
        }
        if(inside(o,p.x,p.y,p.z,.091))wall=o.kind
        if(inside(o,eye.x,eye.y,eye.z,.055))entered=o.kind
        sample.at=1
        if(intersect(sample,o,p.x,p.y,p.z,drive.x,drive.y,drive.z,.019))hidden=o.kind
      }
      if(distance<1.65)narrow++
      if(distance<.67)corner++
      if(test){
        const [kind,dipped]=test.check(bird.palette,p,pilot.world.list,t)
        side=kind;blade=dipped?'wet':''
      }else for(let sign of [-1,1])for(const [j,u,w] of [[6,.52,0],[11,.89,0],[18,1.331,-.094],[20,1.284,.041],[22,1.201,.191]]){
        const m=bird.palette,k=16*((sign<0?1:26)+j)
        const a=m[k]*u*sign+m[k+8]*w+m[k+12]
        const b=m[k+1]*u*sign+m[k+9]*w+m[k+13]
        const c=m[k+2]*u*sign+m[k+10]*w+m[k+14]
        if(b<-.023)blade='wet'
        for(const o of pilot.world.list)if(solid(o)&&inside(o,a,b,c,-.012))side=o.kind
      }
      if(entered)view++
      if(wall)body++
      if(side)vanes++
      if(blade)wingWater++
    }
    if(hidden)furthest++
    peak=max(peak,s.speed)
    const problem=[wall,entered,hidden,side,blade,rot>4.42?'spin':'',speed>71?'whip':'',distance<1.65?'close':''].join('|')
    if(problem!=='|||||||'&&problem!==last)issue.push({t:stat(t),problem,p:p.array().map(stat),v:stat(s.speed),omega:stat(rot),rate:stat(speed),camera:eye.array().map(stat),length:stat(distance)})
    last=problem
    trace.push([t,p.x,p.y,p.z,s.speed,s.yaw,s.bank,s.glide,s.checkLeft,s.checkRight,s.perch,distance,rot,speed,s.impact,s.brush,s.under,s.skim,s.beats,s.stall,s.vy,s.liftG].map(stat))
  }
  return {result:{done,hits,brush:s.brushCount,wing:s.wingHits,body,view,hidden:furthest,vanes,wetWing:wingWater,canopy,overlap,close:narrow,corner,
    spin99:stat(q(angles,.99)),spin:stat(spin),speed99:stat(q(speeds,.99)),lens:stat(lens),rest:stat(longest*dt),top:stat(peak),out:stat(s.speed),wet,through},
    start:setup.start,mesh:test?.result(),collisions,issue,trace}
}
function floorIndex(a,f){return Math.floor((a.length-1)*f)}
function randomPass(i,rng){
  const phase=rng()*6.28
  const start=[rng()*400-200,12+rng()*33,rng()*700-350,rng()*6.28,19+rng()*14]
  return {start,duration:18,control:(t,k)=>{
    k.steer=.97*sin(t*1.66+phase)*sin(.41*t-phase)
    k.stoop=t%7.3<(i%3===0?5.85:3.62)
    k.soar=t%7.3>6
    k.brake=t>8.2&&t<8.9
  }}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const label=process.argv[2]||'contacts'
 const world=course(),runs={},rng=random(1447)
 mkdirSync(origin,{recursive:true})
 for(let i=0;i<(Number(process.argv[3])||0);i++)scripted['case'+i]=randomPass(i,rng)
 const targets=process.argv.find(s=>s.startsWith('--only='))?.slice(7).split(',')
 for(const [name,setup] of Object.entries(scripted)){
   const id=Number(name.replace('case',''))
   if(targets&&!targets.includes(name)&&!targets.includes(String(id)))continue
   const sample=audit(world,setup,Number.isFinite(id)&&!(id%2)?30:60,id%3===2?1:0,Number.isFinite(id)?0:3,process.argv.includes('--people'))
   runs[name]=sample.result
   writeFileSync(origin+label+'-'+name+'.json',JSON.stringify(sample))
 }
 writeFileSync(origin+label+'.json',JSON.stringify(runs,null,1))
 console.table(runs)
}
