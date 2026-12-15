// Replays for a fixed collision, snag or flick of the wing. The anchor
// comes from the actual bird in the recording. A location on stone or
// inside a branch is a poor place to start checking camera clearance.
import {smooth} from './math.js'
import {intersect} from './clearance.js'
import {clothName} from './washline.js'
const {sin,cos,min,max,abs,hypot,atan2,PI}=Math
const clamp=(x,a,b)=>max(a,min(x,b))

export function impactValue(e){
  if(e.site!==undefined)return 0
  if(e.kind==='strike'&&e.fixed&&!e.submerged){
    return e.grade==='hard'?4.78:e.grade==='glance'?3.54:2.13
  }
  if(e.kind==='branch'&&e.index!==undefined)return 3.38+.49*e.force
  if(e.kind==='cloth'){
    if(e.net)return 3.21
    if(e.drapes)return 3.76+.23*e.force
  }
  return 0
}
export function impactName(e){
  if(!impactValue(e))return
  if(e.kind==='strike')return e.grade==='hard'?'Hard rebound':e.grade==='glance'?'Glancing blow':'Scrape'
  if(e.kind==='branch')return 'Branch clip'
  if(e.net)return 'Fishing net'
  return clothName(e.drapes[0])
}

function room(frame,a,x,y,z,r){
  const {hit,objects}=frame
  hit.at=1
  for(const o of objects){
    if(o.kind==='cloth'||o.kind==='leaves'||o.yielding)continue
    const before=hit.at
    if(intersect(hit,o,a.x,a.y,a.z,x,y,z,r,r)&&hit.interior)hit.at=before
  }
  return hit.at
}
function arm(frame,angle,rise=frame.rise){
  return room(frame,frame.p,frame.radius*sin(angle),rise,frame.radius*cos(angle),.192)
}

// Compare views of the approach, the contact and the first recovery
// movement. Prefer a three-quarter view that keeps the path clear of
// the lens itself. One side is chosen for the whole shot, even on seek.
export function impactAngle(e,ground,point){
  const p=point(e.at),hard=e.kind==='strike'
  const frame={p,hard,hit:{},radius:hard?4.24:3.87,objects:[]}
  ground.cover.query(frame.objects,p.x,p.y,p.z,9)
  const samples=[-.24,-.117,-.083,-.049,0,.058,.083,.117,.254,.397].map(t=>
    ({q:point(e.at+t),pull:1-.102*smooth(-.41,.14,t),close:abs(t)<.12}))
  const front=samples[0].q,back=atan2(front.x-p.x,front.z-p.z)
  let score=-Infinity
  for(const side of [e.side||1,-(e.side||1)])for(const span of [1.24,.846,1.69,.457,2.16,.07,2.63,PI]){
    const angle=back+span*side
    for(const rise of [.596,1.596,-.567,2.51,.01]){
      if(p.y+rise<.224)continue
      const free=arm(frame,angle,rise)
      const x=free*frame.radius*sin(angle),y=free*rise,z=free*frame.radius*cos(angle)
      let value=free-.071*abs(span-1.24)-.053*abs(rise-.596)
      for(const {q,pull,close} of samples){
        const a=p.x+x*pull-q.x,b=p.y+y*pull-q.y,c=p.z+z*pull-q.z
        const separation=hypot(a,b,c)
        value-=.33*smooth(2.16,.67,separation)
        const clear=room(frame,q,a,b,c,.053)
        if(clear<1)value-=close?.34+.12*(1-clear):.13*(1-clear)
        if(value<score)break
      }
      if(value>score){
        score=value
        frame.angle=angle;frame.rise=rise;frame.distance=free
      }
    }
  }
  // Stop dragging at the post, before an orbit would put the eye in a
  // wall. In a square the viewer can make a full turn in either direction.
  function limit(sign){
    for(let i=1;i<=120;i++){
      const delta=i*PI/60
      if(arm(frame,frame.angle+sign*delta)<min(.58,.76*frame.distance))return delta-PI/60
    }
    return Infinity
  }
  frame.left=limit(-1);frame.right=limit(1)
  return frame
}

export function impactView(e,frame,camera,s,orbit){
  const {p,hard}=frame
  const age=s.elapsed-e.at
  const angle=frame.angle+clamp(orbit,-frame.left,frame.right)
  const travel=smooth(-.41,.14,age)
  const free=orbit?arm(frame,angle):frame.distance
  const zoom=free*(1-.102*travel)
  camera.position.set(p.x+frame.radius*zoom*sin(angle),p.y+frame.rise*zoom,p.z+frame.radius*zoom*cos(angle))
  // Follow the rebound longer than a passing wing. On a brush let the
  // recoil of the branch or hanging hem stay in view after the pass.
  const x=s.p.x-p.x,y=s.p.y-p.y,z=s.p.z-p.z
  const reach=hypot(x,y,z)
  const stay=hard?smooth(.03,.46,age):smooth(-.061,.279,age)
  const follow=(.893-(hard?.49:.893)*stay)*min(1,(hard?3.21:2.78)*free/max(.001,reach))
  const focus=hard?.087:.317+.403*stay
  camera.lookAt({x:p.x+(e.x-p.x)*focus+x*follow,y:p.y+(e.y-p.y)*focus+y*follow,z:p.z+(e.z-p.z)*focus+z*follow})
  camera.fov=clamp(44.8+52*(1-free)+10.3*(1-travel)+6.1*stay+15*max(0,1.27-camera.aspect),44,101)
}
