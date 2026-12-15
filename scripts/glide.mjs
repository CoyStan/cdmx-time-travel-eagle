// Deterministic replays with the shipped controller, motion palette and
// lens. The city contact bench additionally loads roads and moving boats.
import {Camera} from '../src/native/math.js'
import {raptor} from '../src/native/raptor.js'
import {flight,heights} from '../src/flight.js'
import {stillAir} from '../src/native/soaring.js'
import {fileURLToPath} from 'node:url'
export function glide({start=[0,110,240,0,18],wind=stillAir,duration=5,controls={},layout=()=>{},fps=60,tap=false,instinct=false}={}){
  const city={bridges:[],standards:[],boats:[],markets:[]},ground=heights()
  layout(ground,city)
  const eagle=raptor(),camera=new Camera()
  const pilot=flight(city,ground,camera,eagle,{wind,instinct})
  const s=pilot.state,dt=1/fps
  pilot.reset(...start)
  const neutral={steer:0,vertical:0,brake:false,soar:false,stoop:false}
  for(let i=0;i<24;i++)pilot.update(dt,0,neutral,false,0)
  const energy=()=>9.81*s.p.y+.5*s.speed**2
  const before=energy(),y=s.p.y
  const today=[],trace=[]
  if(tap)pilot.beat()
  let total=0,drift=0,peak=0,velocity=0,beats=0,height=y
  for(let frame=0;frame<Math.round(duration*fps);frame++){
    const t=frame*dt
    const cmd=typeof controls==='function'?controls(t,pilot):controls
    pilot.update(dt,t,{...neutral,...cmd},true,0)
    const delta=energy()-before
    total=Math.max(total,delta)
    peak=Math.max(peak,s.speed)
    height=Math.max(height,s.p.y)
    velocity=Math.min(velocity,s.vy)
    drift=Math.max(drift,Math.abs(delta-s.work-s.flowWork+s.losses+s.brakingWork))
    if(s.beats>beats){beats=s.beats;today.push(t)}
    trace.push({t:t+dt,x:s.p.x,y:s.p.y,z:s.p.z,speed:s.speed,gain:delta,bank:s.bank,yaw:s.yaw,lift:s.liftG,
      area:s.wingArea,alpha:s.alpha,stall:s.stall,vy:s.vy,pressure:s.pressure,beats,stroke:s.strokePower,roll:s.bankRate,
      wing:eagle.palette[19*16+13]-s.p.y,fan:s.fan,arm:s.arm,skim:s.skim,under:s.under,contact:s.hitCount,
      eyeY:camera.position.y,gaze:camera.rotation.x,keelETA:s.waterRun?.keelETA})
  }
  const summary={dy:s.p.y-y,peak:height-y,speed:s.speed,fastest:peak,vy:s.vy,minVy:velocity,heading:-s.yaw*180/Math.PI,
    roll:s.bank*180/Math.PI,beats,work:s.work,loss:s.losses+s.brakingWork,flow:s.flowWork,energy:energy()-before,
    gain:total,error:drift,distance:s.distance,skim:s.bestSkim,hits:s.hitCount,brush:s.brushCount}
  return {s,summary,trace,beats:today}
}
const bank={steer:1},dive={stoop:true},hold={soar:true}
export const runs={
  glide:{duration:20,start:[0,105,235,0,13.18]},neutral:{duration:5},
  dive:{duration:2,controls:dive},swoop:{start:[0,30,251,0,18],duration:4,controls:dive},
  climb:{controls:t=>t<2?dive:{vertical:1},duration:4.75},
  stall:{start:[0,60,251,0,8.9],duration:6,controls:t=>t<1?{vertical:1,brake:true,steer:-1}:{}},
  level:{start:[0,.25,251,0,25],controls:dive},
  single:{duration:2,tap:true},hold:{duration:4,controls:t=>t<3?hold:{}},
  slow:{duration:1,controls:bank},fast:{duration:1,start:[0,110,240,0,36],controls:bank},
  tail:{duration:1,controls:{...bank,brake:true}},
  linked:{duration:3,controls:t=>({steer:t<1?1:t<2?-1:0})},
  tree:{start:[0,2.5,30,0,18],layout:g=>g.plant(0,0,0,9,2),duration:2.5},
  wing:{start:[2.55,7.5,30,0,18],layout:g=>g.plant(0,0,0,9,2),duration:2.5},
  trunk:{start:[0,3.7,30,0,25],layout:g=>g.plant(0,0,0,11,2),duration:2.4,controls:t=>t>1.34?hold:{}},
  wall:{start:[0,5,30,0,22],layout:g=>g.add(-10,-7,10,0,8),duration:3.2,controls:t=>t>1.4?hold:{}},
  passage:{start:[0,.28,24,0,25],layout:(_,c)=>c.bridges.push({span:17,x:0,z:0}),duration:1.6,controls:dive}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const report={}
  for(const [name,setup] of Object.entries(runs)){
    const v=glide(setup)
    report[name]=Object.fromEntries(Object.entries(v.summary).map(([key,n])=>[key,+n.toFixed(key==='error'?9:2)]))
  }
  if(process.argv.includes('--json'))console.log(JSON.stringify(report,null,2))
  else console.table(report)
}
