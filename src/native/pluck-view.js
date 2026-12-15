// Broadside on the transfer, then drift towards the person who felt it.
// Preflight against recorded shoulders on the way in and on the way out.
// Neither the search nor the displayed view alters the live city.
import {smooth} from './math.js'
import {cover,addCrossings,intersect} from './clearance.js'
const {sin,cos,atan2,abs,max,min,hypot}=Math
const lerp=(a,b,k)=>a+(b-a)*k

function subject(e,frame,age,p){
  const owner=frame.at(age)
  const bow=e.boat
  const x=owner.x,z=owner.z
  const shift=smooth(-.036,.724,age)
  const range=hypot(p.x-e.x,p.z-e.z)
  const attention=min(.338,(bow?1.56:1.18)/max(.1,range))*(1-smooth(.042,.348,age))
  const aft=bow?1.29*e.size:0
  const y=bow?1.11*e.size:e.floor+1.12*e.size
  return {
    x:lerp(e.x,x-aft*sin(e.heading),shift)+(p.x-e.x)*attention,
    z:lerp(e.z,z-aft*cos(e.heading),shift)+(p.z-e.z)*attention,
    y:lerp(e.y-.173,y,shift)+max(-.25,min(.28,attention*(p.y-e.y))),
    shift
  }
}
function shot(frame,aim,age,orbit,aspect){
  const pan=smooth(-.683,.812,age)
  const a=frame.angle+frame.side*(pan-.46)*.244+orbit
  const r=frame.radius*(1.081-.091*pan-.146*aim.shift)*min(1.7,max(1,1.49/aspect))
  const dx=sin(a)*r,dz=cos(a)*r,dy=frame.lift+.17*sin(3.1415*pan)+.237*aim.shift
  const {x,y,z}=aim
  let arm=1
  for(const o of frame.walls){
    if(o.kind==='leaves'||o.kind==='cloth')continue
    frame.hit.at=arm
    if(intersect(frame.hit,o,x,y,z,dx,dy,dz,.176)&&!frame.hit.interior)arm=frame.hit.at
  }
  return {x:x+arm*dx,y:max(.28,y+arm*dy),z:z+arm*dz,arm,r}
}
function crowded(aim,q,people,id){
  const x=q.x-aim.x,z=q.z-aim.z,y=q.y-aim.y
  const rr=max(.015,x*x+z*z)
  let obstruction=0
  for(const p of people){
    if(p.id===id)continue
    const u=p.x-aim.x,v=p.z-aim.z
    const t=(u*x+v*z)/rr
    if(t<.015||t>1.18)continue
    const d=hypot(u-min(1,t)*x,v-min(1,t)*z)
    const w=smooth(p.r+.483,p.r-.05,d)*smooth(.43,-.046,aim.y+t*y-p.y)
    obstruction=max(obstruction,w*(1+smooth(.48,1,t)))
  }
  return obstruction
}

export function pluckAngle(e,take,ground,city={}){
  const bridges=cover(),list=[]
  addCrossings(bridges,city)
  const walls=[]
  ground.cover.query(walls,e.x,e.y,e.z,15)
  bridges.query(list,e.x,e.y,e.z,15)
  walls.push(...list)
  // Read the carrier's recorded position. Crew and cargo ride at the
  // speed of the whole occupied lane, slowing briefly after the tug.
  const path=[]
  if(!e.boat){
    let x=e.anchorX,z=e.anchorZ
    for(let i=0;i<=64;i++){
      const actor=take.crowd(e.at+i/30).find(a=>a.id===e.actor)
      if(actor){
        x=actor.x;z=actor.z
      }else{
        x+=e.flowX/30;z+=e.flowZ/30
      }
      path.push({x,z})
    }
  }
  function at(age){
    if(path.length){
      const u=min(max(0,age*30),path.length-1.001),i=Math.floor(u)
      return {x:lerp(path[i].x,path[i+1].x,u-i),z:lerp(path[i].z,path[i+1].z,u-i)}
    }
    const d=age-.232*smooth(.042,.92,age)
    return {x:e.anchorX+e.flowX*d,z:e.anchorZ+e.flowZ*d}
  }
  const frame={walls,hit:{},at,radius:e.boat?5.17:3.51}
  const samples=[-.628,-.38,-.18,-.074,0,.072,.173,.312,.598,.89,1.3,1.9].map(age=>({
    aim:subject(e,frame,age,take.point(e.at+age)),age,people:take.crowd(e.at+age)
  }))
  const direction=atan2(e.vx,e.vz)
  let best=-1e9,choice
  for(const side of [1,-1])for(const span of [1.294,1.56,1.028,1.878,.769,2.27,2.62,.45]){
    const angle=direction+span*side
    for(const lift of [.49,1.09,1.716,.114]){
      frame.angle=angle;frame.lift=lift;frame.side=side
      let worst=0,mean=0
      for(const {aim,age,people} of samples){
        const q=shot(frame,aim,age,0,16/9)
        const penalty=1.3*(1-q.arm)+.7*crowded(aim,q,people,e.actor)
        const harm=penalty*(1-.29*smooth(.238,1.83,abs(age)))
        worst=max(worst,harm)
        mean+=harm/samples.length
      }
      const face=cos(e.heading-angle)
      const score=-worst-.59*mean-.112*abs(span-1.32)-.064*abs(lift-.48)+
        (e.boat?-.239*abs(face):.089*face)
      if(score>best){best=score;choice={angle,lift,side}}
    }
  }
  return Object.assign(frame,choice)
}
export function pluckView(e,frame,camera,s,orbit){
  const age=s.elapsed-e.at
  const aim=subject(e,frame,age,s.p)
  const q=shot(frame,aim,age,orbit,camera.aspect)
  if(q.arm<.296)return
  camera.position.set(q.x,q.y,q.z)
  camera.lookAt(aim)
  camera.fov=42.8+4.45*(1-aim.shift)+max(0,1.36-camera.aspect)*15+21*(1-q.arm)
}
