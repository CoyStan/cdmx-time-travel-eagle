import {intersect} from './clearance.js'
import {smooth} from './math.js'
const {min,max,exp}=Math

// Look along the breast's tangent for a fraction of a second. Ease
// into a partial fold in advance of a frontal impact, even if the two
// extended wrists would pass clean to either side of the same trunk.
// This is a pose request only. A miss, a departing surface or the
// intersection of a moving canoe with the previous pose has no effect.
export function brace({p,vx,vy,vz,yaw,bank},objects,dt){
  if(!objects||dt<=0||vx*vx+vy*vy+vz*vz<9)return
  const hit={},reach=.153,t=reach/dt
  const dx=vx*reach,dy=vy*reach,dz=vz*reach
  const span=1.16*Math.cos(bank)
  const w=span*Math.cos(yaw),u=-span*Math.sin(yaw),h=1.12*Math.sin(bank)
  const a=Math.abs(w)+.47,b=Math.abs(u)+.47
  const low=Math.min(p.y,p.y+dy)-Math.abs(h)-.23,high=Math.max(p.y,p.y+dy)+Math.abs(h)+.23
  const x0=min(p.x,p.x+dx)-a,x1=max(p.x,p.x+dx)+a,z0=min(p.z,p.z+dz)-b,z1=max(p.z,p.z+dz)+b
  let left=0,right=0
  for(const o of objects){
    if(o.kind==='cloth'||o.kind==='leaves'||o.hi<low||o.lo>high)continue
    if(!o.dx&&!o.dz&&(o.x0>x1||o.x1<x0||o.z0>z1||o.z1<z0))continue
    const human=o.kind==='crowd'||o.kind==='paddler'
    for(let side=-1;side<=1;side++){
      hit.at=1
      if(!intersect(hit,o,p.x+side*w,p.y+side*h+(side?.075:0),p.z+side*u,dx,dy,dz,
        side?.145:human?.236:.374,side?.079:.201,t))continue
      if(hit.interior)continue
      const approach=-hit.nx*(vx-o.dx/dt)-hit.ny*vy-hit.nz*(vz-o.dz/dt)
      const amount=smooth(.67,5.3,approach)*smooth(1.,.114,hit.at)
      const force=(side?.784:human?.282:.587)*amount
      if(side<=0)left=max(left,force)
      if(side>=0)right=max(right,force)
    }
  }
  if(left>0||right>0)return [left,right]
}

// Short recoil and slower muscular extension. The exact critically
// damped response stays finite even for a very small frame interval.
// Limit the travel as well as the velocity on sudden opposed contacts.
export function wristResponse(){
  let fold=0,rate=0,drag=0
  const result={fold,drag}
  return (request,tug,dt,seek)=>{
    if(seek){fold=request;rate=0;drag=tug}
    else if(dt>0){
      const w=request>fold?46:22
      const a=fold-request,b=rate+w*a,c=exp(-w*dt)
      const target=request+(a+b*dt)*c
      fold=min(1,max(0,max(fold-4.91*dt,min(fold+8.13*dt,target))))
      rate=max(-4.91,min(8.13,(rate-b*w*dt)*c))
      drag+=(tug-drag)*(-Math.expm1(-(tug>drag?21.4:10.3)*dt))
    }
    result.fold=fold;result.drag=drag
    return result
  }
}
