import {cast,hitPart} from './swept-mesh.js'
import {sideStride} from './feathers.js'
import {swinging} from './swing-contact.js'
const {sin,cos,min,max,abs,hypot}=Math

// Head, breast and hips followed by the leading/trailing wrist stations
// and each primary tip. Compare two actual poses after the airframe
// and collision response have moved, including the motion of a fold.
const breast=3
function sample(target,s,rig){
  const {p,yaw,glide}=s
  const a=sin(yaw),b=cos(yaw),climb=sin(glide||0),along=cos(glide||0)
  target[0]=p.x-.328*a*along;target[1]=p.y+.061+.328*climb;target[2]=p.z-.328*b*along
  target[3]=p.x-.071*a;target[4]=p.y;target[5]=p.z-.071*b
  target[6]=p.x+.153*a;target[7]=p.y-.021;target[8]=p.z+.153*b
  for(let i=0,j=9;i<rig.length;i+=3,j+=3){
    target[j]=p.x+rig[i];target[j+1]=p.y+rig[i+1];target[j+2]=p.z+rig[i+2]
  }
}

export function wareSweep(stock){
  const from=new Float64Array(sideStride*2+9),to=from.slice(),ray={}
  const candidates=[],events=[]
  const fabric=swinging()
  let duration=0,pending=false,epoch=0
  function gather(s,t,time=s.elapsed+t){
    pending=false
    if(!stock||!s.instinct)return
    epoch=time-s.elapsed-t
    const {x,y,z}=s.p,r=1.73+max(.43,t*(s.speed+15))
    stock.query(candidates,x,y,z,r)
  }
  function begin(s,rig,dt){
    pending=!!(candidates.length&&dt>0)
    if(!pending)return
    fabric.before(s)
    sample(from,s,rig)
    duration=dt
  }
  function test(site,entry,state){
    const {w,h,d,c,s,form}=site
    const ox=from[3]-site.x,oz=from[5]-site.z
    const u=ox*c-oz*s,v=ox*s+oz*c,y=from[4]-site.y
    const reach=1.63+hypot(to[3]-from[3],to[4]-from[4],to[5]-from[5])
    for(let index=0;index<form.groups.length;index++){
      if(entry?.empty&(1<<index))continue
      const row=entry?.groups[index],moved=row?.items
      const g=form.groups[index],xg=w*g.x,yg=h*g.y,zg=d*g.z
      const rw=w*g.w+.0002,rh=h*g.h+.0002,rd=d*g.d+.0002
      const space=max(abs(u-xg)-rw,abs(y-yg)-rh,abs(v-zg)-rd)
      if(g.pivot&&(g.flex>0||row?.until>state.elapsed-duration)){
        const travel=row?.until>state.elapsed-duration?2*h*(g.pivot.length+.319):0
        if(space<reach+travel+.78*g.flex){
          const contact=fabric.sweep(site,index,row,state,epoch+state.elapsed,duration,from,to)
          if(contact)events.push(contact)
        }
        continue
      }
      if(space>reach)continue
      let event=null
      for(let j=0;j<from.length;j+=3){
        const startX=from[j]-site.x,startZ=from[j+2]-site.z
        const x=startX*c-startZ*s,y=from[j+1]-site.y,z=startX*s+startZ*c
        const dx=to[j]-from[j],dy=to[j+1]-from[j+1],dz=to[j+2]-from[j+2]
        const wing=j>=breast*3
        const radius=wing?.031:j===0?.101:j===3?.174:.145
        const vx=c*dx-s*dz,vz=s*dx+c*dz
        if(x+max(0,vx)<xg-rw-radius||x+min(0,vx)>xg+rw+radius||
          y+max(0,dy)<yg-rh-radius||y+min(0,dy)>yg+rh+radius||
          z+max(0,vz)<zg-rd-radius||z+min(0,vz)>zg+rd+radius)continue
        cast(ray,vx,dy,vz,radius,event?.time??1)
        if(ray.dd<1e-10)continue
        let struck
        for(const part of g.parts){
          if(moved?.[part.id])continue
          const last=ray.triangle,score=ray.approach
          hitPart(ray,form.p,form.faces,part,site,x,y,z)
          if(ray.approach>0&&(ray.triangle!==last||score===0))struck=part
        }
        if(!struck||event&&ray.t===event.time&&ray.approach<=event.closing*duration)continue
        event={site,index,group:g,piece:struck.id,material:struck.kind,triangle:ray.triangle,
          side:wing?(j<9+sideStride?-1:1):0,probe:j/3,time:ray.t,
          x:from[j]+c*ray.hx+s*ray.hz,y:from[j+1]+ray.hy,z:from[j+2]-s*ray.hx+c*ray.hz,
          nx:c*ray.nx+s*ray.nz,ny:ray.ny,nz:-s*ray.nx+c*ray.nz,
          vx:dx/duration,vy:dy/duration,vz:dz/duration,closing:ray.approach/duration}
      }
      if(event)events.push(event)
    }
  }
  function finish(s,rig,response){
    if(!pending)return
    pending=false
    sample(to,s,rig)
    events.length=0
    for(const o of candidates)test(o.site,s.damage?.get(o.site.id),s)
    if(!events.length)return
    events.sort((a,b)=>a.time-b.time||a.probe-b.probe)
    for(const e of events)response(s,e)
    s.speed=hypot(s.vx,s.vy,s.vz)
  }
  return {begin,gather,finish,candidates}
}
