import {smooth} from './math.js'
import {intersect} from './clearance.js'
import {swimPose} from './shoals.js'
const {min,max,abs,exp,sin,cos,hypot,atan2,PI}=Math
const gravity=9.81,returnTime=1.97

// Only the little group just under the surface bolts into the air. Use
// the predicted passing side, so they peel away from a turning wing.
function jump(q,f,i,now,speed,fx,fz,side,obstacles,frame){
  const t=now+i*(.024+.017*f.seed),lead=.158+.023*f.seed
  const angle=f.angle+q.rate*t,x0=q.x+f.radial*sin(angle),z0=q.z+f.radial*cos(angle)
  const axis=atan2(fx,fz)+side*(1.18+.711*f.splay)
  const heading=angle+PI/2
  const yaw=heading+atan2(sin(axis-heading),cos(axis-heading))
  const thrust=smooth(14,26,speed)
  const h=1.96+.556*thrust+.436*f.seed
  const vx=h*sin(yaw),vz=h*cos(yaw),vy=1.94+.817*thrust+.847*f.splay
  const flight=2*vy/gravity
  const x=x0+.5*lead*vx,z=z0+.5*lead*vz
  const dx=x-x0+vx*(flight+1/3),dz=z-z0+vz*(flight+1/3)
  // Keep even the slide back into the water inside the wet cell. Check
  // the whole corridor against bridge legs and a moving canoe. Allow
  // for the changing angle of the bow during that brief trip.
  if(hypot(x0+dx-q.x,z0+dz-q.z)>q.space)return
  const hit={at:1},duration=t-now+lead+flight+.33
  const scale=duration/max(.001,frame)
  for(const o of obstacles){
    const pad=o.craft?.567+min(.93,abs(o.rotation||0)*scale*o.d):.29
    if(intersect(hit,o,x0,-.133,z0,dx,0,dz,pad,.967,scale))return
  }
  return {id:q.id,i,t,at:t+lead,flight,x,z,vx,vy,vz,yaw,side,seed:f.phase,length:f.length}
}

export function skimFish(s,lake,obstacles,frame){
  const {elapsed:now,p}=s
  if(now<s.nextLeap||s.waterRun||s.entryPitch||s.floor>0||p.y<.154||p.y>1.01||
    s.speed<15||abs(s.vy)>3.47)return
  s.nextLeap=now+.024
  const speed=hypot(s.vx,s.vz),reach=s.angling?min(14.8,.57*speed):min(8.5,.365*speed)
  const fx=s.vx/speed,fz=s.vz/speed
  let found=false
  lake.nearby(p.x,p.z,reach+.7,q=>{
    if(found)return
    const x=q.x-p.x,z=q.z-p.z
    const ahead=x*fx+z*fz,lateral=x*fz-z*fx
    const eta=ahead/speed
    if(ahead>reach||eta<.255||abs(lateral)>2.63)return
    const pass=lateral-.5*eta*ahead*s.yawRate
    if(s.angling){
      if(abs(pass)>1.56||eta<.298)return
    }else if(abs(pass)<.94||abs(pass)>2.71||lateral*pass<.549)return
    if(s.shoals.some(e=>e.id===q.id&&now-e.at<3.48)||
       s.leaps.some(e=>e.id===q.id&&now-e.at<3.31))return
    const group=[]
    for(const [i,f] of q.feeders.entries()){
      // The bow wave makes the outer school part. A closer feeding
      // group breaks across both sides of the wake. Each launch uses
      // its own seeded tangent. Nothing changes course after takeoff.
      const side=s.angling?(f.splay<0?-1:1):(pass<0?-1:1)
      const e=jump(q,f,i,now,speed,fx,fz,side,obstacles,frame)
      if(e)group.push(e)
    }
    if(!group.length)return
    s.leaps=[...s.leaps.filter(e=>now-e.at<3.41),...group]
    s.nextLeap=now+(s.angling?.283+.271*q.feeders[0].seed:1.49+1.071*q.feeders[0].seed)
    found=true
  })
}

// No simulation cursor. The live view, a cut and a reverse seek all
// follow the same parabolic arc and reach the water at the same spot.
export function feedingPose(out,i,q,f,escape,e,now){
  swimPose(out,i,q,f,escape,now)
  if(!e||now<e.t)return
  const age=now-e.at,wet=max(0,age-e.flight)
  if(wet>=returnTime)return
  const into=smooth(e.t,e.at,now)
  const arc=into*(1-smooth(.204,returnTime,wet))
  const drag=(1-exp(-3*wet))/3
  // Hermite approach to the meniscus. Join both position and velocity
  // without accelerating all the way from the orbit in the last instant.
  const kick=age<0?age*((now-e.t)/(e.at-e.t))**2:0
  const run=min(max(0,age),e.flight)+drag
  const rise=age<0?0:wet>0?-e.vy*drag:age*(e.vy-.5*gravity*age)
  const pitch=atan2(wet>0?-e.vy:e.vy-gravity*age,hypot(e.vx,e.vz))
  const flick=sin(PI*min(1,max(0,age/e.flight)))
  const twist=e.side*(.384+.783*f.seed)
  out[i]+=(e.x+run*e.vx-out[i])*arc+kick*e.vx
  out[i+1]+=(rise-out[i+1])*arc+kick*e.vy
  out[i+2]+=(e.z+run*e.vz-out[i+2])*arc+kick*e.vz
  out[i+4]+=(e.yaw-out[i+4])*arc
  out[i+5]+=(pitch*(1-smooth(.053,.51,wet))-out[i+5])*arc
  out[i+6]+=(twist*(.15+.84*flick)-out[i+6])*arc
  out[i+7]+=3.74*arc
  out[i+8]+=(.764-1.19*flick-out[i+8])*arc
  out[i+9]+=(twist*.475*sin(8*age)-out[i+9])*arc
}
