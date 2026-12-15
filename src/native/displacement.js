// Short pressure lobes travelling with the bird under the surface.
// Use the leading edges of both wrists and the crown of the head,
// so the surface feels the rising mass before the tail actually exits.
// Purely visual inputs to the existing disturbance solver.
import {smooth} from './math.js'
const {hypot,min,max,exp,abs}=Math
export function bowPressure(state,eagle,dt,patches){
  if(!state.plunge||!(dt>0&&dt<.095&&state.vy>1.2))return
  const {p,vx,vy,vz}=state
  if(p.y< -1.29||p.y>.683||!eagle.palette)return
  const speed=hypot(vx,vz)
  const along=1/max(1,speed)
  const rise=smooth(1.21,13.41,vy)
  function push(j,x,y,z,scale,area){
    const m=eagle.palette
    const k=16*j
    const qx=m[k]*x+m[k+4]*y+m[k+8]*z+m[k+12]
    const height=m[k+1]*x+m[k+5]*y+m[k+9]*z+m[k+13]
    const qz=m[k+2]*x+m[k+6]*y+m[k+10]*z+m[k+14]
    const h=height-.5*vy*dt
    const depth=max(0,-h)
    const fill=exp(-4.87*depth*depth)*(1-smooth(.041,.234,h))
    if(fill<.017)return
    const amount=rise*fill*scale
    if(amount<.003)return
    const reach=.239+.187*min(1,speed/26)
    const u=qx+vx*reach*along,v=qz+vz*reach*along
    const width=area+.249*depth
    patches.push({kind:'swell',side:0,x:u,z:v,fromX:u-dt*vx,fromZ:v-dt*vz,
      width,amplitude:-1.387*amount,foam:.493*amount*(1-smooth(.003,.317,abs(h)))})
  }
  push(57,0,.083,-.297,.953,.243)
  push(6,-.444,.034,-.141,.871,.219)
  push(31,.444,.034,-.141,.871,.219)
}
