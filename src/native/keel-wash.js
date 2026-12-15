// A clean dive can move a canoe without the bird ever touching it.
// Sample both rails at the stern, middle and bow. The time difference
// across each pair makes a passing wave lift one side before the other.
// Store only the crossings so a backwards seek gives the same deck.
import {intersect} from './clearance.js'
import {beam} from './stroke.js'
import {smooth} from './math.js'

const {abs,min,max,sin,exp,sqrt}=Math
const ray={}
const span=2.18,decay=2.14
const clamp=(a,b)=>min(b,max(-b,a))

function screened(list,p,dx,dz){
  for(const o of list){
    if(o.craft||o.actor||o.lo>-.044||o.hi<-.19||o.kind==='leaves'||o.kind==='cloth')continue
    ray.at=1
    if(intersect(ray,o,p.x,-.109,p.z,dx,0,dz,.022,.05))return true
  }
  return false
}

// Positive solution for a disturbance expanding at c metres per second
// to meet a station that is advancing and turning with the log.
function arrival(x,z,u,v,c){
  const a=c*c-u*u-v*v,b=x*u+z*v,d=x*x+z*z
  if(d<.000001)return 0
  const root=b*b+a*d
  if(root<0||sqrt(root)<=b)return Infinity
  return d/(sqrt(root)-b)
}

export function keelWash(s,t,dt,moving,list){
  const now=s.elapsed
  const splash=s.lastBreach?.at===now?s.lastBreach:s.lastPlunge?.at===now?s.lastPlunge:null
  const under=s.waterRun&&s.depth>.34&&s.speed>6
  if((!splash&&!under)||!moving.length||dt<=0)return
  const p=s.p
  for(const o of moving){
    if(o.keel===undefined)continue
    const b=o.craft,old=b.hull
    if(old&&!old.wash)continue
    const x=o.x-o.c*o.keel-p.x,z=o.z+o.s*o.keel-p.z
    const k=b.size||1
    if(x*x+z*z>(span*k+(splash?7:3.4))**2)continue
    const radius=beam[b.kind]||.483
    const width=radius*k
    const load=(b.kind===3?1.064:b.kind===2?.911:1)*(b.moored?.49:1)/(k*(b.rider?1.11:1))
    const omega=(o.rotation||0)/dt
    const currentX=o.dx/dt,currentZ=o.dz/dt
    let waves=null
    for(let end=-1;end<=1;end++)for(let side=-1;side<=1;side+=2){
      const a=end*span*k*o.s+side*width*o.c,d=end*span*k*o.c-side*width*o.s
      const dx=x+a,dz=z+d
      const vx=currentX+d*omega,vz=currentZ-a*omega
      let time,amount
      if(splash){
        const c=4.81
        time=arrival(dx,dz,vx,vz,c)
        if(time>=1.21)continue
        const metres=c*time
        const forward=clamp((dx*s.vx+dz*s.vz)/(max(.1,s.speed)*max(.33,metres)),1)
        amount=(.23+.083*forward)*splash.force*(1-smooth(1.15,5.82,metres))/(1+.234*metres)
      }else{
        // Measure closest passage inside the force step in the frame
        // of this rail. A deeper or slower dive disturbs a wider strip
        // with a much smaller crest. Only drive a rail on crossing it.
        const u=vx-s.vx,v=vz-s.vz,w=u*u+v*v
        const along=u*dx+v*dz
        if(w<18||along<0||along>=t*w)continue
        const back=along/w
        const offX=dx-u*back,offZ=dz-v*back
        const depth=max(0,s.depth+s.vy*back-.38)
        const reach=.624+.242*depth
        const energy=min(1.34,w/508)
        amount=.228*energy*exp(-.714*(offX*offX+offZ*offZ)/(reach*reach))/(1+.418*depth*depth)
        time=.033+.019*depth-back
      }
      const lift=amount*load*(end?.821:1)
      if(lift<.005||screened(list,p,dx,dz))continue
      waves??=old?.waves.filter(q=>now-q.start<decay)||[]
      waves.push({start:now+time,lift,end,side,under:!splash})
    }
    if(!waves)continue
    // Immutable records are shared with the flight recorder. A real
    // rail strike can take over at any instant, including this step.
    b.hull={craft:b.id,at:now,wash:true,radius,waves}
    if(!old){s.washed++;s.hulls.add(b)}
  }
}

export function readWash(q,time,out,weight=1){
  let roll=0,heave=0,pitch=0,surprise=0,alive=false
  for(const wave of q.waves){
    const t=time-wave.start
    if(t>=decay)continue
    alive=true
    if(t<0)continue
    const force=wave.lift*exp(-2.86*t)*(1-smooth(1.73,decay,t))
    // Project the six heights to the best rigid deck. The mass of
    // the hull resists roll more than vertical translation.
    const height=force*sin(12.93*t)
    heave+=height
    roll+=wave.side*force*sin(9.43*t)
    pitch-=wave.end*force*sin(8.81*t)
    surprise=max(surprise,force*smooth(0,.102,t))
  }
  const heel=clamp(roll/(6*q.radius),.229)*weight
  out.heel+=heel
  out.roll+=heel
  out.heave+=clamp(heave/6,.135)*weight
  out.pitch+=clamp(pitch/(4*span),.071)*weight
  if(q.wash){
    out.done=!alive
    out.alarm=min(.88,surprise*7.78)
  }
  return out
}
