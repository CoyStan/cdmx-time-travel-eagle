// The lead bird hears the wing first. Share one dated alarm, not
// individual transforms, so the same turn can unfold on a backwards seek.
import {moment} from './encounters.js'
import {smooth} from './math.js'

const {abs,min,max,cos,sin,atan2,hypot,PI}=Math
const tau=PI*2
export const westernFlight=[-681,1.084,48,-PI*.5,-62,15.1,6.2,10.53,7,1]
export function calling(s,group){
  for(let j=s.moments.length-1;j>=0;j--){
    const e=s.moments[j]
    if(s.elapsed-e.at>6.4)break
    if(e.kind==='flight'&&e.group===group&&s.elapsed>=e.at)return e
  }
}
export function approach(s,q,t){
  if(!s.manual||s.replay||s.waterRun||s.resting||s.speed<9)return
  const x=q.x-s.p.x,y=q.y-s.p.y,z=q.z-s.p.z
  if(abs(x)>34||abs(z)>34||abs(y)>10.7)return
  const c=cos(q.yaw),b=sin(q.yaw)
  const speed=q.motion[3]*q.size
  const u=s.vx+speed*b,w=s.vz+speed*c
  const h=s.vy-q.ramp*q.rate*sin(q.rate*(t-q.time))
  const dot=x*u+z*w+y*h
  if(dot<1.4)return
  const v=max(6,hypot(u,w,h))
  const time=dot/(v*v)
  if(time>1.16||time>.614+4.35/v)return
  const dx=x-u*time,dy=y-h*time,dz=z-w*time
  const d=hypot(dx,dz,dy*1.25)
  if(d>6.36)return
  const seam=q.r-q.rise-(dx*c-dz*b)
  return moment(s,'flight',q.x,q.y,q.z,{group:q.group,seam,
    high:q.shore,force:.61+.39*smooth(6.36,2.38,d),lead:time,offset:q.order})
}

// A half-cosine outward stroke, short glide, then a longer return to
// formation. Derivatives give the heading and the direction of bank.
// Rise alone near the city, keeping the surveyed horizontal footprint.
export function disperse(q,e,now){
  const j=q.order
  const age=now-e.at-.037-.021*abs(j-e.offset)-.034*(1+cos(q.seed))*.5
  if(age<=0||age>=4.87)return
  const duration=.89+.09*sin(q.seed)+.117*min(1,e.lead)
  const phase=min(1,age/duration)
  const first=phase<1,last=age>1.52
  const width=last?3.31:duration
  const a=last?min(1,(age-1.52)/width):phase
  const sign=last?-1:1
  // Smooth curvature at both ends keeps the outside wing from
  // snapping flat when the bird finishes its first sidestep.
  const step=a-sin(tau*a)/tau
  const d=(first||last)?sign*(1-cos(tau*a))/width:0
  const accel=(first||last)?sign*tau*sin(tau*a)/(width*width):0
  const drift=last?1-step:step
  const c=cos(q.yaw),b=sin(q.yaw)
  const arm=q.r-q.rise
  const bank=arm>e.seam?1:-1
  const offset=(e.high?0:2.69+.164*abs(arm))*bank*e.force
  const up=((e.high?1.94:.817)+.185*sin(q.seed*1.7)+.209*(j%2))*e.force
  q.x+=offset*c*drift
  q.z-=offset*b*drift
  q.y+=up*drift
  const forward=q.motion[3]*q.size+q.rate*offset*drift
  const across=offset*d
  q.yaw-=atan2(across,forward)
  q.motion[2]+=atan2(forward*q.rate-offset*accel,9.81)-atan2(forward*q.rate,9.81)
  q.motion[3]=hypot(forward,across)/q.size
  const envelope=smooth(0,.197,age)*smooth(2.68,1.07,age)
  const frequency=19.63+1.32*sin(q.seed)
  const wing=frequency*age+q.seed*5.41
  const beat=sin(wing),recover=cos(wing)
  const lift=.169+.863*beat
  const wrist=-.148+.711*sin(wing-.794)-.686*beat-.325*recover
  q.motion[0]+=envelope*(lift-q.motion[0])
  q.motion[1]+=envelope*(wrist-q.motion[1])
  q.tint[0]+=envelope*(frequency*.863*recover-q.tint[0])
}
