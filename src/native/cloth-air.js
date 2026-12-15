import {intersect} from './clearance.js'
import {windLoad} from './market-breeze.js'
import {drivePanel,hemAngle} from './washline.js'

const {min,max,abs,cos,sin,PI}=Math
const clamp=(x,a,b)=>min(b,max(a,x))

// Project the falling jet on the actual fabric, including the pinched
// middle of a tied drop. A wing alongside a screen blows the near hem
// away from it. A fully banked stroke also pushes across the rail.
export function fanCloth(s,jet,list){
  if(jet.load<.14)return
  for(const o of list){
    if(!o.rack||jet.y<=o.lo+.09||jet.y>o.hi+2.25)continue
    const {id,key,height,kind,style,layers}=o.rack
    const x=jet.x-o.x,z=jet.z-o.z
    const u=x*o.c-z*o.s,n=x*o.s+z*o.c
    if(abs(u)>o.w+2.57||abs(n)>2.57)continue
    const prior=s.panels?.findLast(e=>e.id===id)
    const same=prior?.air&&prior.beat===s.beats
    if(same?prior.at<=s.elapsed:prior&&s.elapsed-prior.at<(prior.air?.169:.42))continue
    const across=jet.dx*o.c-jet.dz*o.s,normal=jet.dx*o.s+jet.dz*o.c
    let force=0,edge=0,drop=0,direction=0
    for(const f of [.28,.56,.85]){
      const y=o.hi-f*height,h=jet.y-y
      if(h<.094||h>2.26||y<o.lo)continue
      const knot=kind===3?.5*sin(PI*f)**2:0
      const mid=.9*o.w*knot
      const half=o.w*(kind===3?max(.07,.94-1.68*knot):1)
      const a=mid+clamp(u+h*across-mid,-half,half)
      const d=n+normal*h
      if(abs(d)>1.42)continue
      const spot={px:o.x+o.c*a,py:y,pz:o.z-o.s*a}
      const load=windLoad(spot,jet,list,o)
      const push=clamp(normal*1.18-d/(.354+.176*h),-1,1)
      const value=load*(.59+.52*f)*abs(push)
      if(value>force){
        force=value;edge=(a-mid)/half;direction=push>0?1:-1;drop=h
      }
    }
    if(force<.094||same&&force<=prior.force)continue
    const reed=kind===2
    const at=min(same?prior.at:Infinity,s.elapsed+drop/(8.41+7.34*force))
    const pitch=direction*min(.88,force*(reed?.67:1.39))*(style==='blind'?.41:1)
    const roll=edge*(reed?.26:.71)
    drivePanel(s,{id,key,at,force,reed,edge,pitch,roll,height,style,layers,air:true,beat:s.beats})
  }
}

// Work in the plane of the swinging panel. The inverse hinge rotation
// maps the moving test segment to a stationary one. The twist between
// edges is sampled near the expected crossing. Keep the original slab
// and its fixed bounds untouched for unrelated contacts and retries.
export function panelPose(s,o){
  if(!s.panels?.length||!o.rack)return
  const hit=s.panels.findLast(e=>e.id===o.rack.id&&e.at<=s.elapsed)
  if(!hit||s.elapsed-hit.at>=2.43)return
  const left=hemAngle(hit,s.elapsed,-1),right=hemAngle(hit,s.elapsed,1)
  if(abs(left)+abs(right)<.002)return
  return {left,right,reach:o.rack.height*min(1,max(abs(left),abs(right)))}
}

export function throughPanel(out,o,pose,x,y,z,dx,dy,dz,r,ry){
  const mx=x-o.x,my=y-o.hi,mz=z-o.z
  const h=mx*o.s+mz*o.c,v=dx*o.s+dz*o.c
  const t=abs(v)<1e-6?.5:clamp(-h/v,0,1)
  const along=(mx+t*dx)*o.c-(mz+t*dz)*o.s
  const f=clamp(.5+.5*along/o.w,0,1)
  const a=pose.left+f*(pose.right-pose.left)
  const c=cos(a),b=sin(a)
  const shift=(c-1)*h+b*my,move=(c-1)*v+b*dy
  const Y=o.hi+c*my-b*h,V=c*dy-b*v
  if(!intersect(out,o,x+shift*o.s,Y,z+shift*o.c,dx+move*o.s,V,dz+move*o.c,r,ry))return false
  out.clothY=Y+V*out.at
  return true
}
