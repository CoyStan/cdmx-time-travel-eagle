// Position of the tie around a spray of flowers. Both the pilot's feet
// and the mesh use this point. Yaw follows the owner's forward (+Z) axis.
import {burden} from './loads.js'
const {min,max,sin,cos}=Math
export function sprig(p,boat,at={}){
  if(!p||p.id==null||p.sprig===false||p.sprig===null)return
  const size=p.size||1
  const a=boat?p.angle??p.a??p.yaw:p.drawA??p.a??p.yaw
  let u,y,v
  if(p.sprig){
    ;({u=0,y,v=0}=p.sprig)
  }else if(boat){
    if(p.moored||p.hull?.flip||p.cargo?.empty)return
    const h=p.deck
    u=(p.id&1?-.262:.262)*(p.width?.48*p.width:size)
    v=(p.length?.259*p.length:1.58*size)
    y=h!=null?h+1.16:1.884*size
  }else{
    if(!p.lane||!p.walker||!p.motion||p.size<.855||p.procession)return
    const q=burden(p)
    if(!q)return
    at.a=q.angle
    at.x=q.x;at.y=q.high+.226*size;at.z=q.z
    at.size=size
    return at
  }
  if(!Number.isFinite(a+y))return
  const c=cos(a),s=sin(a)
  const dx=c*u+s*v,dz=c*v-s*u
  const base=boat?0:p.y||0
  at.x=(boat?p.x:p.drawX??p.x)+dx
  at.y=base+y
  at.z=(boat?p.z:p.drawZ??p.z)+dz
  if(boat&&p.tilt){
    const t=p.tilt
    at.y+=size*t.heave+t.roll*u-t.pitch*v
    at.x-=y*(c*t.roll-s*t.pitch)
    at.z+=y*(s*t.roll+c*t.pitch)
  }
  at.a=a;at.size=min(1.26,max(.8,size))
  return at
}
