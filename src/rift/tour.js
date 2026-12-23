// @ts-check
import {smooth,V3} from '../native/math.js'
import {crossing} from './space.js'
import {wingbeat} from '../native/air.js'

// Seconds and world metres. A timed Hermite rail keeps the cuts at the
// same landmarks on displays with different refresh rates.
const keys=[
  [0,1,7,266],[3,0,6,177],[5,0,12,113],[7.8,0,54,5],
  [9.4,0,66,-54],[10.8,16,67,-87],[12.2,53,57,-91],
  [14,64,37,-52],[16,57,24,12],[18,34,23,93],[20.5,25,21,199],
  [23,47,32,318],[26,64,52,466],[28,115,47,559],[30,189,51,681],
  [32.9,278,28,878],[34.6,322,34,949],[36,363,31,1013],
  [37,382,22,1057],[38.5,351,30,1114],[39.8,284,44,1110],
  [41,225,48,1066],[43,124,30,975],[45,70,18,873]
]
export function sample(t){
  let i=1
  while(i<keys.length-1&&keys[i][0]<t)i++
  const a=keys[Math.max(0,i-2)],b=keys[i-1],c=keys[i],d=keys[Math.min(i+1,keys.length-1)]
  const span=c[0]-b[0],u=(t-b[0])/span
  const axis=k=>b[k]+(c[k]-b[k])*u*u*(3-2*u)+span*u*(1-u)*
    ((1-u)*(c[k]-a[k])/(c[0]-a[0])-u*(d[k]-b[k])/(d[0]-b[0]))
  return new V3(axis(1),axis(2),axis(3))
}
function tangent(t){return sample(t+.21).sub(sample(t-.21))}
const yaw=d=>Math.atan2(-d.x,-d.z)
export function showcase(s,camera,shift,roof){
  let t=0,wall=0,cut=-1
  function frame(dt){
    const was=t
    wall+=dt
    // Pay back the 140 ms slowdown as a speed surge so the route still
    // finishes on the same wall-clock frame.
    const age=wall-cut
    const lag=age<.14?.65*age:.091*(1-smooth(.14,.76,age))
    t=Math.min(45,wall-lag)
    const dir=tangent(t),ahead=tangent(t+.38),back=tangent(t-.38)
    const head=yaw(dir),turn=yaw(ahead)-yaw(back)
    const pitch=Math.atan2(dir.y,Math.hypot(dir.x,dir.z))
    const bank=Math.max(-.86,Math.min(.86,Math.atan2(Math.sin(turn),Math.cos(turn))*1.18))
    const next=sample(t)
    const gate=crossing(s.p,next)
    s.p.copy(next)
    if(gate>=0||was<40&&t>=40){
      cut=wall
      shift(gate)
    }
    if(s.modern)s.p.y=Math.max(s.p.y,roof(s.p.x,s.p.z)+2)
    s.elapsed+=t-was;s.sunset=smooth(39.7,43,t)
    Object.assign(s,{yaw:head,track:head,heading:-head,bank,glide:pitch,slope:pitch,manual:false,slip:0,
      speed:Math.hypot(dir.x,dir.y,dir.z)/.42,altitude:s.p.y,flap:.76*smooth(.02,.39,pitch)+.16})
    wingbeat(s,t-was)
    return t<45
  }
  function aim(){
    const d=tangent(t+.12)
    const a=yaw(d),pitch=.46*Math.atan2(d.y,Math.hypot(d.x,d.z))-.18-.19*smooth(18,55,s.p.y)
    const distance=4.04*Math.max(1,1.42/camera.aspect)
    const reach=distance*Math.cos(pitch-.145)
    camera.position.set(s.p.x+Math.sin(a)*reach,s.p.y-Math.sin(pitch-.145)*distance,s.p.z+Math.cos(a)*reach)
    camera.rotation.set(pitch,a,s.bank*.21)
    camera.fov=52+smooth(18,32,t)*6
  }
  return {frame,aim,get time(){return t}}
}
