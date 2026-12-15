import {chipLoad,trailLink} from './spall.js'
// Reconstruct a short trail in the tangent plane of the contacted face.
// The existing flight history owns the clock. A replay, cut or return to
// free flight can rebuild a trail without an extra simulation or save slot.
const {hypot,min,max,abs}=Math
const allowed=new Set(['wall','post','trestle','rail','bridge','trunk','stone','wood'])
export const capacity=40
function accepts(e,now){
  return e&&e.fixed&&!e.submerged&&e.y>.035&&e.at<=now&&e.at>now-38&&e.force>.052&&
    (e.kind==='strike'||e.kind==='wing'||e.kind==='scuff')&&allowed.has(e.surface)&&
    (e.kind==='scuff'||e.closing>.74)&&abs(e.ny)<.78
}
function add(array,index,x,y,z,nx,ny,nz,dx,dy,dz,width,energy,seed,age,wet,type){
  const len=hypot(dx,dy,dz)
  if(!(len>.022&&len<4.7))return index
  const i=index*16
  array[i]=x+dx*.5;array[i+1]=y+dy*.5;array[i+2]=z+dz*.5;array[i+3]=len*.5
  array[i+4]=nx;array[i+5]=ny;array[i+6]=nz;array[i+7]=width
  array[i+8]=dx/len;array[i+9]=dy/len;array[i+10]=dz/len;array[i+11]=energy
  array[i+12]=seed;array[i+13]=age;array[i+14]=wet?1:0;array[i+15]=type
  return index+1
}
export function rubPath(buffer,state,eye){
  const events=state?.moments,now=state?.elapsed
  if(!events?.length||!Number.isFinite(now))return 0
  let count=0,next=null
  for(let i=events.length-1;i>=0&&count<capacity;i--){
    const e=events[i]
    if(!accepts(e,now))continue
    const x=e.x,y=e.y,z=e.z
    if(abs(x-eye.x)>42||abs(z-eye.z)>42||abs(y-eye.y)>36)continue
    const norm=hypot(e.nx,e.ny,e.nz)
    if(!(norm>.71&&norm<1.29)||!Number.isFinite(x+y+z+e.vx+e.vy+e.vz+e.force))continue
    const nx=e.nx/norm,ny=e.ny/norm,nz=e.nz/norm
    const dot=e.vx*nx+e.vy*ny+e.vz*nz
    const vx=e.vx-dot*nx,vy=e.vy-dot*ny,vz=e.vz-dot*nz
    const speed=hypot(vx,vy,vz),age=now-e.at
    const type=chipLoad(e)
    const ride=e.kind==='scuff'
    const energy=min(1,(ride?.19:.096)+min(.8,e.force*.82)+min(.14,speed*.005))*(e.kind==='wing'?.758:1)
    const width=type===3?.223+energy*.105:type===2?.126+energy*.064:.024+energy*(ride?.128:.121)
    const seed=((e.id??i)*97%193)*.387
    let linked=false
    if(ride&&trailLink(e,next)&&
      nx*next.nx+ny*next.ny+nz*next.nz>.988){
      const dx=next.x-x,dy=next.y-y,dz=next.z-z
      const d=hypot(dx,dy,dz),off=nx*dx+ny*dy+nz*dz
      if(d<3.86&&abs(off)<.134&&(vx*dx+vy*dy+vz*dz)>.53*speed*d){
        const extra=min(.052,e.behind??Infinity,next.ahead??Infinity)/max(.12,d)
        count=add(buffer,count,x-dx*extra,y-dy*extra,z-dz*extra,nx,ny,nz,
          dx*(1+extra*2),dy*(1+extra*2),dz*(1+extra*2),width,energy,seed,age,e.wet,type)
        linked=true
      }
    }
    if(!linked){
      // Deposit up to the actual wrist. Never draw a long line ahead of
      // it while waiting for the next measured point on a bent quay.
      const back=min(e.behind??Infinity,type===3?width*.93:type===2?.31:ride?.096:.161+.148*energy)
      const forward=min(e.ahead??Infinity,type===3?back:type===2?.045:ride?min(1.57,age*speed,.073*speed):min(.81,.113+.037*speed,age*speed+.035))
      const len=back+forward
      const tx=speed>.17?vx/speed:nz,ty=speed>.17?vy/speed:0,tz=speed>.17?vz/speed:-nx
      count=add(buffer,count,x-tx*back,y-ty*back,z-tz*back,nx,ny,nz,
        tx*len,ty*len,tz*len,width,energy,seed,age,e.wet,type)
    }
    next=e
  }
  return count
}
