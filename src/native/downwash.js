// A stroke leaves a moving pair of narrow pressure fronts on whatever
// lies below the hand. Keep the launch times fixed in the flight clock
// so the bird can roll away and the air can still reach the ground.
import {random,smooth} from './math.js'
import {intersect} from './clearance.js'
import {sideStride} from './feathers.js'
const {min,max,abs,sin,cos,hypot,round,floor}=Math

// Six samples across the strong part of a downstroke. Use the middle
// of the actual feather chord. A raised wing puts less pressure on the
// surface and arrives later than its partner on the inside of a turn.
export function downstroke(s,rig,list,blow){
  if(s.pressure<.31||s.strokePower<.38||s.waterRun||s.entryPitch||s.tuck>.71)return
  const step=floor((s.cycle-.353)*14)
  if(step<0||step>=6)return
  const pass=s.beats*8+step
  if(pass===s.washPass)return
  s.washPass=pass
  const {p,yaw}=s
  const u=cos(yaw),v=-sin(yaw)
  const now=s.elapsed
  const strength=min(1,.282*s.pressure)*s.strokePower*(1-.91*s.tuck)
  const roll=.5*(rig[sideStride+19]+rig[sideStride+22]-rig[19]-rig[22])
  const tilt=.54*min(1,max(-1,roll))
  let out
  for(const side of [-1,1]){
    const j=side===1?sideStride:0
    const x=p.x+.5*(rig[j+18]+rig[j+21])
    const y=p.y+.5*(rig[j+19]+rig[j+22])
    const z=p.z+.5*(rig[j+20]+rig[j+23])
    if(y<.024)continue
    const span=hypot(x-p.x,z-p.z)
    const check=side<0?s.checkLeft:s.checkRight
    const load=strength*smooth(.231,.66,span)*(1-.78*check)
    if(load<.066)continue
    const dx=u*tilt+.005*s.vx,dz=v*tilt+.005*s.vz
    const stamp=pass*2+(side===1?1:0)
    if(blow)blow(s,{x,y,z,dx,dz,side,load,stamp,u,v})
    const height=min(y,2.51),hit={at:1}
    for(const o of list)intersect(hit,o,x,y,z,height*dx,-height,height*dz,.006,0)
    const wet=!hit.o&&y<=height
    if(!wet&&(!hit.o||hit.interior||hit.ny<.98||hit.o.kind!=='wall'))continue
    const drop=height*hit.at
    const power=load*(1-smooth(.173,2.51,drop))
    if(power<.087||drop<.026)continue
    out??=s.downwash.filter(q=>now-q.at<1.18)
    out.push({stamp,at:now+drop/(8.41+7.34*power),power,side,wet,
      x:x+dx*drop,y:y-drop,z:z+dz*drop,width:.128+.132*drop,
      vx:.114*s.vx+side*u*2.13*power,vz:.114*s.vz+side*v*2.13*power})
  }
  if(out)s.downwash=out
}

// A loaded skip pulls a short pair of jets off the moving claws.
// Interpolate each contact in its own time. A bank can leave one
// foot completely dry. Keep the samples immutable across retries.
export function shedWater(s,talons){
  const q=s.waterDrive
  if(!q||s.floor>0||s.waterRun)return
  for(let i=0;i<2;i++){
    const field=i?'right':'left'
    const prev=q[field],p=talons[i]
    if(prev===false||!p)continue
    if(p.y<=0){
      q[field]={x:p.x,y:p.y,z:p.z,at:s.elapsed}
      continue
    }
    if(!prev||q.start===null||q.spent<=0)continue
    q[field]=false
    const dt=s.elapsed-prev.at
    if(dt<=0||dt>.091)continue
    const f=-prev.y/(p.y-prev.y),side=i?1:-1
    const speed=min(4.3,(p.y-prev.y)/dt)
    const power=q.strength*smooth(.096,1.94,speed)
    if(power<.076)continue
    const vx=(p.x-prev.x)/dt,vz=(p.z-prev.z)/dt
    s.downwash=[...s.downwash.filter(e=>s.elapsed-e.at<1.18),{
      stamp:982113+s.beats*2+i,at:prev.at+dt*f,side,power,wet:true,
      x:prev.x+dt*f*vx,y:0,z:prev.z+dt*f*vz,width:.081,
      vx:vx*.286+side*cos(s.yaw)*.803,vz:vz*.286-side*sin(s.yaw)*.803,
      lift:speed,trail:true
    }]
  }
}

export function wingWaves(s,sources,dt){
  const events=s.downwash
  if(!events?.length||dt<=0||s.elapsed-events.at(-1).at>.439)return
  for(const e of events){
    if(!e.wet)continue
    const age=s.elapsed-e.at,duration=.108
    if(age<=0||age-dt>=duration)continue
    const a=max(0,age-dt),b=min(duration,age)
    const pressure=e.power*(b-a)/dt*(1-smooth(.008,duration,.5*(a+b)))
    sources.push({kind:'downwash',side:e.side*.271,width:e.width+.984*b,
      fromX:e.x+a*e.vx,fromZ:e.z+a*e.vz,x:e.x+b*e.vx,z:e.z+b*e.vz,
      amplitude:(e.trail?-.374:-1.137)*pressure,foam:(e.trail?.652:.294)*pressure})
  }
}

// The advancing rim of air shears the surface. Feed beads into the lake
// spray pass, or light puffs of earth into the footfall volume in town.
export function liftGrains(air,first,slots,offset,e,when){
  const {wet,power,trail}=e
  const n=round(power*(trail?87:wet?35:5))
  const rng=random(49313+18121*e.stamp)
  for(let i=0;i<n;i++){
    const t=rng()*(trail?.024:.069),phase=rng()*6.2831853
    const x=cos(phase),z=sin(phase)
    const radius=e.width*(.46+.823*rng())
    const spread=power*(.831+2.181*rng())
    const up=(.51+.49*power)*(trail?.61+e.lift*.914*rng():wet?.349+1.817*rng():.513+1.27*rng())
    const carry=trail?.39+1.17*rng():1
    let j=first+((offset+i)%slots)*12
    air[j++]=e.x+radius*x+t*e.vx
    air[j++]=e.y+.021+.014*rng()
    air[j++]=e.z+radius*z+t*e.vz
    air[j++]=when+t
    air[j++]=carry*e.vx+spread*x
    air[j++]=up
    air[j++]=carry*e.vz+spread*z
    air[j++]=wet?.204*up+.042:.413+.312*rng()
    air[j++]=wet?.00168+.00567*rng()**2:.087+.068*rng()
    air[j++]=wet?.376+.54*rng():power*(.101+.217*rng())
    air[j++]=rng()
    air[j]=wet?0:6
  }
  return n
}
