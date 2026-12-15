// Thin obstacles need different clearance from a roof. A standard's fabric
// hangs forward from a crossarm and streams to the right in the morning wind.
export function standard(m,phase){
  const angle=Math.atan2(m[8],m[10])
  const s=Math.sin(angle),c=Math.cos(angle)
  const size=m[5]/5.74
  return {x:m[12]-.12*s,z:m[14]-.12*c,y:m[13],s,c,size,phase,base:m[13]-9.6*size,top:m[13]+.72*size}
}

const {min,max,cos,sin,atan2,abs,sqrt,asin}=Math
// Find the smallest heading change that will take both extended wings
// tangent to the obstacle. An eagle already close to the finial can simply
// crest it, as on the last few steps of a climb.
export function avoidStandards(list,state,yaw,dt){
  const {p,speed,glide,bank}=state
  const c=cos(yaw),s=sin(yaw),reach=min(27,11.68+.336*speed)
  let turn=0,lift=0,priority=0
  for(const marker of list){
    const dx=marker.x-p.x,dz=marker.z-p.z
    const along=-dx*s-dz*c,side=dx*c-dz*s
    if(along< -6||along>reach+3||abs(side)>8||p.y<marker.base-3||p.y>marker.top+23)continue
    const k=marker.size
    const height=p.y-min(1.78,abs(min(glide,0))*max(0,along)*.39)
    if(height>marker.top-3.09){
      if(abs(side)>2+2.32*k)continue
      const d=max(0,abs(along)-k*1.7-speed*.087)
      const w=max(0,abs(side)-1.51*k-1.63)
      lift=max(lift,marker.top+1.43+.36*abs(bank)-.445*d*d/(d+3)-.67*w)
      continue
    }
    const high=max(0,min(1,(p.y+max(0,glide)*max(0,along)-marker.base-1.97*k)/(1.36*k)))
    const x=dx+high*k*(marker.c*.502+marker.s*.774)
    const z=dz+high*k*(marker.c*.774-marker.s*.502)
    const forward=-x*s-z*c,lateral=x*c-z*s
    if(forward<-.05||forward>reach)continue
    const radius=1.647+k*(.158+high*1.58)
    if(abs(lateral)>radius)continue
    const r=sqrt(x*x+z*z)
    const target=max(0,asin(min(.9999,radius/max(.001,r)))-atan2(abs(lateral),forward))
    const score=target*max(.015,min(1,(reach-forward)*1.48/reach))
    if(score>priority){
      priority=score
      const sign=abs(lateral)<.13&&abs(state.slip)>.023?Math.sign(state.slip):lateral>=0?1:-1
      turn=sign*min(.92,score*1.11)
    }
  }
  const lead=abs(turn)>abs(state.slip)?19.1:8.71
  state.slip+=(turn-state.slip)*(-Math.expm1(-lead*dt))
  return lift
}
