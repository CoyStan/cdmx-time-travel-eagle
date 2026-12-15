import {smooth} from './math.js'
const {abs,min,max}=Math

// The bird can see a landing rise before its centre crosses the lip.
// Intersect the velocity tangent with the two slabs of each horizontal
// support. Work in seconds, so the anticipatory stroke is independent of
// speed and refresh. Passing *below* a roof or across a wall doesn't
// count as landing on the upper surface.
export function strokeClearance({p,vx,vy,vz,altitude,floor},objects){
  const reach=.165
  let room=altitude
  if(altitude<.31||!objects||vx*vx+vz*vz<1)return room
  for(const o of objects){
    if(o.hi<=floor+.03||o.round||o.leanX||o.kind==='cloth'||o.craft)continue
    if(o.hi>p.y+.036+max(0,vy)*reach||o.hi<p.y-4.9+min(0,vy)*reach)continue
    const x=p.x-o.x,z=p.z-o.z
    const u=x*o.c-z*o.s,v=x*o.s+z*o.c
    const dx=vx*o.c-vz*o.s,dz=vx*o.s+vz*o.c
    const a=o.w+.028,b=o.d+.028
    let start=0,end=reach,chord=.025
    if(abs(dx)<1e-5){
      if(abs(u)>a)continue
    }else{
      const t=-u/dx,h=a/abs(dx)
      start=max(start,t-h);end=min(end,t+h);chord=min(chord,1.5*h)
      if(start>=end)continue
    }
    if(abs(dz)<1e-5){
      if(abs(v)>b)continue
    }else{
      const t=-v/dz,h=b/abs(dz)
      start=max(start,t-h);end=min(end,t+h);chord=min(chord,1.5*h)
      if(start>=end)continue
    }
    const height=p.y+start*vy-o.hi
    if(height<-.036||height>=room)continue
    // Complete most of the raise before the knuckles reach the edge.
    // A tangent barely grazing a corner exerts less influence.
    // A narrow parapet crosses both hands squarely, even when its
    // whole width goes by in under 25 ms. Compare the tangent with
    // the width along this path. Raise a little earlier for a deep
    // step to spend the last part of the stroke over the rim.
    const deep=smooth(1.6,2.57,altitude-height)
    const demand=smooth(reach,.02+.006*deep,start)*smooth(0,chord,end-start)
    // The wrist uses only the last 1.47 m. Absorb spare altitude early
    // above a high roof. A low quay can spend the whole approach raising
    // the wing smoothly without an abrupt change of clearance.
    const base=altitude-deep*max(0,altitude-max(1.47,height))
    const above=(altitude-base)*(1-smooth(0,.109,demand))
    room=min(room,base+above+(height-base)*demand)
  }
  return room
}

// A shoulder directly below a primary needs the high part of the stroke.
// Work in the occupant's frame so a walker can duck out of the way
// and a moving stern can cross under a wing. Never change velocity
// or pitch here. A pass over the centre can involve both arms.
export function shoulderRoom(out,{p,vx,vy,vz},objects,dt){
  const speed=vx*vx+vz*vz
  if(speed<16||dt<=0)return
  const inv=1/Math.sqrt(speed)
  for(const o of objects){
    if((!o.actor&&o.kind!=='paddler')||o.yielding||o.lo>=p.y||o.hi<p.y-1.65+min(0,vy*.19))continue
    const x=o.x-p.x,z=o.z-p.z
    const dx=vx-o.dx/dt,dz=vz-o.dz/dt
    const t=(x*dx+z*dz)/max(1,dx*dx+dz*dz)
    if(t<-.079||t>.192)continue
    const d=((z-t*dz)*vx-(x-t*dx)*vz)*inv
    const lateral=abs(d)-o.w
    // A moving passenger can sweep back under the last open primaries
    // before the next pose sample, even after the hand clears the rail.
    const reach=o.craft?1.46:1.39
    if(lateral>reach)continue
    const height=p.y+max(0,t)*vy-o.hi
    if(height<-.11||height>1.21)continue
    const lift=smooth(.192,.067,t)*smooth(-.079,-.02,t)*smooth(reach,o.craft?1.22:1.07,lateral)*
      smooth(-.11,.128,height)*smooth(1.21,.35,height)
    const side=d<0?0:1
    out[side]=max(out[side],lift)
    if(lateral<.23)out[1-side]=max(out[1-side],lift*smooth(.23,0,lateral))
  }
}
