// A reverse tracking shot along the actual passage and a three-quarter
// view of a rebound. Test the complete path against the real walls,
// sills, crossbars and recorded heads before settling on one side.
import {smooth} from './math.js'
import {cover,addCrossings,intersect} from './clearance.js'

const {sin,cos,PI,min,max,abs,hypot,atan2}=Math
export const lineSubject=e=>e?.kind==='window'||e?.kind==='push'||e?.kind==='wall'||e?.kind==='corner'
const leads=(e,t)=>e.kind==='window'?min(abs(t-e.pass),abs(t-e.at)):abs(t-e.at)
export const lineRate=(e,t)=>e.kind==='corner'?.205+.552*smooth(.111,.428,abs(t-.5*(e.start+e.at))):
  e.kind==='window'?.257+.396*smooth(.078,.332,leads(e,t)):
  .166+.471*smooth(.046,.337,leads(e,t))

function cameraPath(e,w,p,t,orbit){
  const house=e.kind==='window'
  const k=smooth(w.from,w.to,t)
  // Opposite openings constrain any sideways movement. Gently ease
  // onto the axis of each real opening, including an oblique crossing.
  const bay=house?smooth(e.pass+.026,e.pass+.257,t)*smooth(e.at-.035,e.at-.354,t):0
  const a=w.heading+orbit+w.angle*(house?.248+.752*bay:1)+
    (house?.072*bay:w.pan)*(k-.5)
  const r=w.radius*(house?1-.114*bay:1-.167*sin(PI*k))
  const dx=sin(a)*r,dz=cos(a)*r
  const dy=house?w.rise+bay*.143+min(.19,max(-.19,(e.exit[1]-e.entry[1])*r/e.metres)):
    w.rise+.368*k
  const {x,z}=p,y=p.y+.028
  let free=1
  for(const o of p.objects){
    if(o.kind==='leaves'||o.kind==='cloth'||o.yielding)continue
    w.hit.at=free
    if(intersect(w.hit,o,x,y,z,dx,dy,dz,.161)&&!w.hit.interior)free=w.hit.at
  }
  return {x:x+free*dx,y:y+free*dy,z:z+free*dz,free,k,bay}
}
function personPenalty(p,cam){
  const x=cam.x-p.x,z=cam.z-p.z,span=x*x+z*z
  if(span<.03)return 2
  let pen=0
  for(const q of p.people){
    const a=q.x-p.x,b=q.z-p.z
    const f=(a*x+b*z)/span
    if(f<.054||f>1.16)continue
    const gap=hypot(a-x*min(1,f),b-z*min(1,f))
    pen=max(pen,smooth(q.r+.486,q.r-.042,gap)*smooth(.419,-.016,p.y+(cam.y-p.y)*f-q.y))
  }
  return pen
}
export function lineAngle(e,take,ground,city={}){
  const bridge=cover(),other=[]
  addCrossings(bridge,city)
  const objects=p=>{
    const a=[]
    ground.cover.query(a,p.x,p.y,p.z,6)
    bridge.query(other,p.x,p.y,p.z,6)
    if(other.length)a.push(...other)
    return a
  }
  const house=e.kind==='window',turn=e.kind==='corner'
  const from=max(take.first,house?e.pass-.289:turn?e.start-.177:e.at-.396)
  const to=min(take.end,e.at+(house?.253:turn?.397:.37))
  const w={objects,hit:{},from,to}
  const views=[]
  const n=Math.ceil(max(.01,to-from)*28)
  for(let i=0;i<=n;i++){
    const t=from+(to-from)*i/n,p=take.point(t)
    p.objects=objects(p);p.people=take.crowd(t);p.time=t
    views.push(p)
  }
  // Local tangent points along the pilot's velocity and points out
  // of the house, including a pass made in the reverse direction.
  w.heading=house?atan2(e.exit[0]-e.entry[0],e.exit[2]-e.entry[2]):
    turn?e.heading+e.side*e.turn*.5:atan2(-e.nz*e.side,e.nx*e.side)
  w.pan=house?0:(turn?.548:.218)*e.side
  const angles=house?[.238,-.238,.116,-.116,0]:
    turn?[.307,-.48,.869,-1.03,1.55,-1.668,2.178,-2.334,2.752,-2.88]:
      [1.163,1.56,.784,2.108,.468,2.642,.216,2.97,0,PI]
  const rises=house?[-.078,.13,-.241,.025]:turn?[4.12,2.51,5.51,1.048]:[.48,1.19,1.92,.113]
  const lengths=house?[2.93,2.38]:turn?[4.82,3.11]:[3.61,2.94]
  let best=-Infinity,choice
  for(const radius of lengths)for(const angle of angles)for(const rise of rises){
    w.radius=radius
    w.angle=house?angle:e.side*angle
    w.rise=rise
    let worst=0,total=0,delta=0,last=1
    for(const p of views){
      const q=cameraPath(e,w,p,p.time,0)
      const harm=1-q.free+.518*personPenalty(p,q)
      worst=max(harm,worst)
      total+=harm
      delta=max(delta,abs(q.free-last))
      last=q.free
    }
    const score=-worst-.74*total/views.length-.79*delta-.102*abs(rise-rises[0])-
      .112*abs(abs(angle)-angles[0])-.084*abs(radius-lengths[0])
    if(score>best){
      best=score
      choice={angle:w.angle,radius,rise}
    }
  }
  return Object.assign(w,choice)
}

export function lineView(e,w,camera,s,orbit){
  const {p}=s
  const q=cameraPath(e,w,{x:p.x,y:p.y,z:p.z,objects:w.objects(p)},s.elapsed,orbit)
  if(q.free<.37||q.y<.119)return
  camera.position.set(q.x,q.y,q.z)
  const house=e.kind==='window'
  const lead=house?.002:(e.kind==='corner'?.041:.018)*q.free
  camera.lookAt({x:p.x+lead*s.vx,y:p.y+.056+lead*s.vy,z:p.z+lead*s.vz})
  camera.fov=(house?39.4+7*q.bay:45.2)+25*(1-q.free)+max(0,1.49-camera.aspect)*22
}
