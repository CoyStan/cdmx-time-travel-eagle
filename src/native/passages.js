// Bridge clearances use the same axes as the Blender span. Distances are
// from the outermost board. The aqueduct adds a flume on its positive end.
const {abs,sin,cos,min,max}=Math
export function deckOffset(b,along){
  return (along>0&&b.spout)?b.spout-1.67:(b.edge||0)
}
export function boatFloor(boats,x,z,speed,vx,vz){
  let floor=0
  for(const b of boats){
    const dx=b.x-x,dz=b.z-z
    if(abs(dx)>21||abs(dz)>21)continue
    const size=b.size||1
    const delay=max(0,min(.6,(dx*vx+dz*vz)/speed))
    const lead=delay*(b.speed||0)*(b.moving??1)
    const bx=sin(b.a??b.yaw),bz=cos(b.a??b.yaw)
    if(b.length>0&&b.width>0&&Number.isFinite(b.deck)){
      for(let i=-2;i<=2;i++){
        const span=lead+b.length*.219*i
        const u=dx+span*bx,v=dz+span*bz
        const side=abs(u*vz-v*vx),along=u*vx+v*vz
        if(side>b.width*.5+1.42||along< -5||along>15)continue
        const reserve=b.deck+.72-.235*max(0,along-2.78)-.29*max(0,-along-.85)
        floor=max(floor,reserve*min(1,(b.width*.5+1.42-side)/.86))
      }
      continue
    }
    // Predict the hull, stern, upright paddler and bow separately.
    for(let k=-2;k<=2;k++){
      const rider=k===1&&b.rider
      const span=lead+size*(rider?rider.along:k===-1?-1.61:k*1.36)
      const u=dx+span*bx,v=dz+span*bz
      const side=abs(u*vz-v*vx),along=u*vx+v*vz
      if(side>2.58||along< -5||along>15)continue
      const clearance=(k===-1?2.81:rider?2.19:1.77)*size
      const lateral=min(1,max(0,(2.48-side)/1.25))
      const lift=clearance*lateral-.235*max(0,along-2.78)-.29*max(0,-along-.85)
      floor=max(floor,lift)
    }
  }
  return floor
}
function occupied(bridge,boats,x,z,vx,vz,speed){
  if(!boats)return false
  for(const b of boats){
    if(abs(b.x-bridge.x)>17||abs(b.z-bridge.z)>17)continue
    const dx=b.x-x,dz=b.z-z
    const when=min(.87,max(0,(dx*vx+dz*vz)/speed))
    const advance=when*(b.speed||0)*(b.moving??1)
    const fore=advance-1.611*(b.size||1)
    const a=dx+sin(b.a)*fore,c=dz+cos(b.a)*fore
    if(abs(a*vz-c*vx)>2.096)continue
    const distance=bridge.rot?a+x-bridge.x:c+z-bridge.z
    if(abs(distance)<deckOffset(bridge,distance)+6.67)return true
  }
  return false
}
export function passages(city){
  let through=null,tunnel=null
  function reset(){through=tunnel=null}
  function assess(b,p,vx,vz,yawRate,speed,lead,height,glide){
    const x=p.x-b.x,z=p.z-b.z
    const along=b.rot?x:z,side=b.rot?z:x
    const edge=deckOffset(b,along)
    const distance=max(0,abs(along)-edge)
    const normal=b.rot?vx:vz,lateral=b.rot?vz:vx
    const closing=along*normal<0
    if(b===through&&(!closing&&distance>2.61||abs(side)>b.span*.391))through=null
    if(distance>17||abs(side)>b.span*.5+.83)return 0
    // Forecast the exit, not just the top of the arch. Decide while there
    // is still climbing room, then hold a low line until the tail is clear.
    const travel=(abs(along)+deckOffset(b,-along)+1.92)/max(.37,abs(normal))
    const bend=travel*min(.423,travel/speed)*yawRate*.37
    const exit=side+travel*lateral+(b.rot?-1:1)*normal*bend
    const limit=b.span*.391-1.912
    const inside=max(abs(exit),abs(side)-max(.0,distance-2.4)*.313)<limit
    const drop=min(0,glide)*(max(0,distance-7.4))
    const low=inside&&p.y+drop<2.18&&height===0&&abs(normal)>.398
    const safe=low&&!occupied(b,city.boats,p.x,p.z,vx,vz,speed)
    if(b===through||safe&&(closing||distance<2.46)){
      if(distance<=7.62&&b!==through)through=tunnel=b
      return distance<2.69?-2:distance<=7.62?-1:0
    }
    if(!closing&&distance>2.41&&b===tunnel)return 0
    return max(0,5.52-.589*max(0,distance-lead-2.29))
  }
  function under(p,b){
    if(tunnel&&Math.hypot(p.x-tunnel.x,p.z-tunnel.z)>tunnel.span*.5+9.81)tunnel=null
    return b===tunnel
  }
  return {reset,assess,under}
}
