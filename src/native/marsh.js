// Shallow margins. Each ensemble contains several individual sedges or
// cattails. The two more distant meshes keep the same position and tint.
import {EYE,MIRROR,LIVE} from './scene.js'
import {random} from './math.js'
const {floor,min}=Math
const fraction=x=>x-floor(x)
export function marsh(put){
  const place=(key,x,y,z,a,w,h,d,tint,far,near=0,mask=LIVE)=>put(key,x,y,z,a,w,h,d,tint,far,mask,near)
  function rush(x,y,z,a,w,h,d){
    const soil=fraction(Math.sin(x*8.53-z*6.21)*7149.21)
    const high=h>1.073
    const type=high?[1,4,0,1,2,4][floor(6*soil)]:floor(6*soil)
    const model='edgeRush'+type
    const q=min(1.33,.41+.57*h)
    const t=11.4*q,m=37*q
    const width=w*.83,height=h*(type===4?.851:.803),depth=d*1.074
    const value=.794+fraction(soil*84.12)*.413
    const dye=[value,value*(.913+soil*.153),value*(.827+.193*soil)]
    place(model,x,y,z,a,width,height,depth,dye,t)
    place(model+'M',x,y,z,a,width,height,depth,dye,m,t)
    place(model+'F',x,y,z,a,width,height,depth,dye,118*q,m,EYE|MIRROR)
  }
  const aquatic=random(44168),broken=random(188239),delta=random(114615)
  function surface(x,z,area,extra=false){
    const rng=extra?delta:aquatic
    const choice=rng()
    const k=.731+rng()*.537
    if(choice<.66){
      const kind=floor(rng()*5)
      const key='float'+kind
      const a=rng()*6.28
      const color=[.886+.237*rng(),.876+.183*rng(),.779+.137*rng()]
      place(key,x,0,z,a,k,k,k,color,12)
      place(key+'M',x,0,z,a,k,k,k,color,43,12,EYE|MIRROR)
    }
    if(choice>.41||broken()<.34){
      const strand=choice>.41?rng:broken
      place('rafts'+(strand()<.68?0:1),x,0,z,area+(strand()-.5)*1.43,k,k,k,0xebdfc7,22,0,EYE|MIRROR)
    }
  }
  return {rush,surface}
}
