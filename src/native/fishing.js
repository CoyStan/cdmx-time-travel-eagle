// A fish can be taken only on the airborne part of its own arc. The
// hand steers and sets height. Holding J opens the feet, never steers
// towards a school. All hit tests are relative to a swept, posed toe.
import {smooth} from './math.js'
import {moment} from './encounters.js'
import {award} from './lines.js'
const {min,max,sqrt,hypot,exp,cos,sin,atan2}=Math
export function resetFishing(s){
  s.fishCatch=s.releasedFish=null
  s.fishCount=s.angling=0;s.fishHeld=false
  s.lastFish=null
  s.fishLock=-1
}
export function openTalons(s,input,dt){
  const live=!!(input.snatch&&s.manual&&!s.carry&&!s.target&&!s.waterRun&&!s.entryPitch&&
    !input.plunge&&!input.brake&&!s.resting&&s.impact<.17&&!s.floor&&s.speed>9)
  const open=live&&!s.fishCatch&&s.p.y<1.42&&s.elapsed>s.fishLock
  s.angling=open?1:0
  s.fishHeld=live
  if(open){
    s.reach+=(1-s.reach)*-Math.expm1(-23*dt)
  }
  if(s.fishCatch){
    const age=s.elapsed-s.fishCatch.at
    s.grip=smooth(0,.076,age)
    s.reach=max(s.reach,.76-.31*smooth(.01,.23,age))
  }
}
export function finCrossing(e,time,foot,dt,vx,vy,vz){
  const t=time-e.at
  if(t<0||t>e.flight+dt)return null
  // Minimise separation over the final force step. At 30 m/s a
  // 120 Hz point sample can skip most of a silverside.
  const x=foot.x-e.x-t*e.vx,y=foot.y-t*(e.vy-4.905*t),z=foot.z-e.z-t*e.vz
  const u=vx-e.vx,v=vy-e.vy+9.81*t,w=vz-e.vz
  const back=min(t,dt,max(0,t-e.flight,(x*u+y*v+z*w)/max(.001,u*u+v*v+w*w)))
  const d=hypot(x-u*back,1.034*(y-v*back),z-w*back)
  return {d,t:t-back}
}
function letGo(s,foot){
  const e=s.fishCatch
  const x=foot.x,y=max(.082,foot.y),z=foot.z,vy=.815+.31*s.vy
  const flight=(vy+sqrt(vy*vy+19.62*y))/9.81
  s.releasedFish={...e,drop:s.elapsed,x,y,z,vx:.706*s.vx,vz:.706*s.vz,vy,flight}
  s.fishCatch=null
  s.fishLock=s.elapsed+.526
  moment(s,'release',x,y,z,{fish:e.fish,foot:e.foot,flight})
}
export function takeFish(s,eagle,dt){
  if(!dt||!eagle?.talons)return
  if(s.fishCatch){
    const age=s.elapsed-s.fishCatch.at
    if(age>=1.71||!s.fishHeld||s.target||s.impact>.15||s.waterRun)letGo(s,eagle.talons[s.fishCatch.foot])
    return
  }
  if(!s.angling||s.hitTime>s.elapsed||!s.leaps?.length)return
  let best=null,dist=Infinity,index=0,t=0
  for(const e of s.leaps){
    if(e===s.lastFish?.leap)continue
    for(let i=0;i<2;i++){
      const q=finCrossing(e,s.elapsed,eagle.talons[i],dt,s.vx,s.vy,s.vz)
      if(!q||q.d>=dist||q.d>.147+e.length*.31)continue
      best=e;dist=q.d;index=i;t=q.t
    }
  }
  if(!best)return
  const f=best
  const x=f.x+t*f.vx,y=t*(f.vy-4.905*t),z=f.z+t*f.vz
  const q={fish:f.id,foot:index,miss:dist,seed:f.seed,x,y,z,length:f.length}
  const scored=award(s,'fish','Silver catch',340,'fish'+f.id,q)
  const e=scored?s.moments.at(-1):moment(s,'fish',x,y,z,q)
  s.lastFish=s.fishCatch={...e,leap:f}
  s.fishCount++
  s.swoopSpent=true
}

// Sample the rigged feet for both flight and replay. The fish travels
// with the foot, flexes and falls back into the water on release.
export function caughtPose(out,k,e,t,foot,yaw,dt,vx,vy,vz){
  const u=t-e.at,wiggle=e.seed+u*31.37
  const side=e.foot?1:-1
  const h=yaw+.5*side*Math.PI
  let x,y,z,angle=-h,pitch=.16*sin(wiggle),tilt=side*.73
  if(foot){
    const a=smooth(-.016,.058,u)
    x=e.x+(foot.x-vx*dt-e.x+.047*side*cos(yaw))*a
    y=e.y+(foot.y-vy*dt-e.y-.012)*a
    z=e.z+(foot.z-vz*dt-e.z-.047*side*sin(yaw))*a
    angle=e.leap.yaw+atan2(sin(angle-e.leap.yaw),cos(angle-e.leap.yaw))*a+.19*sin(wiggle)
  }else{
    const air=max(0,t-e.drop),flight=min(air,e.flight)
    const wet=air-flight,drag=(1-exp(-3.67*wet))/3.67
    x=e.x+e.vx*(flight+.391*drag)
    y=e.y+flight*(e.vy-4.905*flight)-min(2.3,(9.81*e.flight-e.vy)*drag)
    z=e.z+e.vz*(flight+.391*drag)
    angle=atan2(e.vx,e.vz)+side*1.42*exp(-9*air)
    pitch=atan2(e.vy-9.81*flight,hypot(e.vx,e.vz))
    tilt*=1-smooth(0,.19,air)
  }
  out[k]=x;out[k+1]=y;out[k+2]=z;out[k+3]=e.length
  out[k+4]=angle;out[k+5]=pitch;out[k+6]=tilt+.37*cos(wiggle)
  out[k+7]=wiggle;out[k+8]=.92;out[k+9]=.49*sin(wiggle)
  out[k+10]=.617;out[k+11]=e.seed
}
