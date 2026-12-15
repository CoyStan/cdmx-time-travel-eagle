// Golden eagle tarsus, articulated toes and black keratin. The local
// tarsal axis is +Z. Positive Y runs into the pads on the ventral side.
import * as T from 'three'
import {feet} from '../../src/native/digits.js'
import {surf} from '../../src/native/materials.js'
import {random,smooth} from '../../src/native/math.js'
const {min,max,abs,sin,cos,PI,pow,hypot,exp,sqrt}=Math
const tau=2*PI
const bell=t=>exp(-t*t)
const blend=(x,y,t)=>x+(y-x)*t
const color=(a,b,w,k=1)=>new T.Color(a).lerp(new T.Color(b),w).multiplyScalar(k)
function geometry(){
  const grids=[],p=[],n=[],col=[],uv=[],layer=[],joints=[],weights=[],faces=[]
  function grid(cols,rows,mat,profile){
    grids.push(cols,rows)
    const stride=cols+1
    for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
      const u=x/cols,t=y/rows
      const [pt,normal,dye,a,b=a,f=0,s=u,v=t]=profile(u,t,x,y)
      const i=p.length/3
      p.push(pt[0]*.001,pt[1]*.001,pt[2]*.001)
      n.push(...normal)
      col.push(dye.r,dye.g,dye.b)
      layer.push(mat)
      uv.push(s,1-v)
      joints.push(a,b,0,0)
      weights.push(1-f,f,0,0)
      if(x&&y)faces.push(i-stride-1,i-stride,i,i-stride-1,i,i-1)
    }
  }
  function finish(){
    const geo=new T.BufferGeometry()
    for(const [k,v,r] of [['position',p,3],['normal',n,3],['color',col,3],['uv',uv,2],['layer',layer,1],['skinIndex',joints,4],['skinWeight',weights,4]]){
      geo.setAttribute(k,new T.Float32BufferAttribute(v,r))
    }
    geo.userData.grids=grids
    geo.setIndex(faces)
    return geo
  }
  return {grid,finish}
}
const normal=(a,b,c)=>{
  const h=1/max(1e-7,hypot(a,b,c))
  return [a*h,b*h,c*h]
}
function oval(g,center,scale,tone,joint){
  const [x,y,z]=center,[w,h,d]=scale
  g.grid(22,13,surf.scute,(u,t)=>{
    const a=tau*u,b=PI*(t-.5)
    const i=cos(a)*cos(b),j=sin(a)*cos(b),k=sin(b)
    const p=[x+w*i,y+h*j,z+d*k]
    const c=color(tone,0xf7e1a9,.32*smooth(.2,.86,j),.782+.19*k)
    return [p,normal(i/w,j/h,k/d),c,joint,joint,0,u*34,t*15]
  })
}
function paw(g,q,ankle,rnd){
  const {id,a,b,pitch,len,r,depth,width,joint}=q
  const C=cos(pitch),S=sin(pitch)
  const reach=id===2?.586:.521
  const thick=t=>.92+.161*bell((t-.218)/.174)+.115*bell((t-.885)/.148)-.188*bell((t-.742)/.097)+.046*cos(t*12.)
  function skin(phi,t,raise,slope){
    const ca=cos(phi),sa=sin(phi)
    const palm=smooth(.0,.7,sa)
    const pinch=smooth(.931,1.108,t)
    const pad=(.174*bell((t-.309)/.128)+.111*bell((t-.856)/.103))*palm
    const radius=(r*(thick(t)+pad)+raise)*(1-.463*pinch)
    const [x,y,z]=q.toe(len*t)
    const px=ca*radius*.926,py=sa*radius
    const p=[x+b*px-a*S*py,y+C*py,z-a*px-b*S*py]
    const n=normal(b*ca-a*S*sa+a*C*slope,C*sa+slope*S,-a*ca-b*S*sa+b*C*slope)
    const anchor=smooth(-.092,.183,t)
    const curl=smooth(reach-.13,reach+.132,t)
    const blend=t<.245?[ankle,joint,anchor]:[joint,joint+1,curl]
    return {p,n,blend,palm}
  }
  // A broad plantar cushion and smaller scallops at the base of each claw.
  const count=id===2?13:id?10:9
  g.grid(18,23,surf.scute,(u,v)=>{
    const phi=u*tau,t=1.126*v-.099
    const rise=.088*cos(count*t*tau)+.11*sin(phi*7+t)
    const slope=1.21*(thick(t-.046)-thick(t+.046))+.387*smooth(.93,1.04,t)
    const {p,n,blend,palm}=skin(phi,t,rise,slope)
    const c=color(0xeca538,0xbba275,palm*.773,.74+.123*cos(t*tau*count)+.096*sin(17*t+id))
    return [p,n,c,...blend,u*(id<2?29:24),t*len*.715]
  })
  // Raised, overlapping scutes on the upper side, narrowing between
  // knuckles and widening into a final collar around the nail.
  for(let j=0;j<count;j++){
    const span=.487+.265*(j/count)+rnd()*.17
    const tone=rnd()
    g.grid(8,4,surf.scute,(u,t)=>{
      const w=u*2-1
      const phi=-PI*.5+span*w*(.87+.122*sin(t*PI))
      const height=.123+(.983-.324*abs(w))*(t===1?.21:sin(t*1.734))
      const s=(j+.108+1.17*t-.198*w*w)/count
      const {p,n,blend}=skin(phi,s,height,t===1?.664:-.193*cos(PI*t))
      const c=color(0xde8e1d,0xffdf8d,.27+.18*tone+.265*t,.721+.31*t)
      return [p,n,c,...blend,u*5+j+64,t*1.66]
    })
  }
  // The hooked point narrows to a fine tip. Slightly triangular inner
  // aspect of the horn, with dark longitudinal seams on the sides.
  g.grid(13,26,surf.claw,(u,t)=>{
    const f=t*1.056-.056
    const s=q.claw(f),lo=q.claw(f-.007),hi=q.claw(f+.007)
    const v=normal(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])
    const d=[-a*v[1],v[2]*b+v[0]*a,-b*v[1]]
    const phi=u*tau
    const radius=pow(1.003-t,.694)*.5
    const y=sin(phi),x=cos(phi)*(1.-.28*y)
    const w=width*radius*x,h=depth*radius*y
    const p=[s[0]+b*w+d[0]*h,s[1]+d[1]*h,s[2]-a*w+d[2]*h]
    const n=normal(b*x+d[0]*y+.081*v[0],d[1]*y+.081*v[1],-a*x+d[2]*y+.081*v[2])
    const c=color(0x101014,0x464037,.267+.353*t+.17*cos(phi*4.))
    return [p,n,c,joint+1,joint+1,0,u,t]
  })
}
// Stagger the crowns and feather tracts so compacting a leg nests the
// shorter boot feathers below the flange of the larger trousers.
function boot(g,side,hip,rnd){
  const x=53*side
  function loft(z,hock){
    if(hock){
      const t=(z-168)/91
      return [x,-70,21.1-9*t+2.8*sin(PI*t)]
    }
    const t=(z-51)/143
    return [x,-43-26*t,28+13.1*sin(t*PI)-7*t]
  }
  for(let k=0;k<2;k++){
    const start=k?165:52,end=k?256:189
    const len=end-start,joint=hip+k
    g.grid(21,12,surf.covert,(u,v)=>{
      const z=start+v*len
      const [px,py,r]=loft(z,k)
      const a=tau*u
      const radius=r*(.83+.14*sin(PI*v))
      const w=sin(a),h=cos(a)
      const p=[px+radius*w,py+h*radius,z]
      const c=color(0x221913,0x574338,.397+.282*v)
      return [p,[w,h,0],c,joint,joint,0]
    })
    const rows=k?5:6
    for(let i=0;i<rows;i++){
      const count=k?13:17
      for(let j=0;j<count;j++){
        const a0=tau*(j+.491*i+.22*rnd())/count
        const tile=(Math.floor(6*rnd())+(k?12:6))
        const z0=start+(i-.391+rnd()*.677)*len/rows
        const h=min(end-z0+7.1+rnd()*7.1,(k?45.:63.)*(.766+.353*rnd()))
        const w0=(k?.561:.473)*(.68+.532*rnd())
        const lift=1.5+5.8*rnd()
        const slip=.251*(rnd()-.5)-.217*side
        const light=.83+rnd()*.359
        const tint=color(k?0x785642:0x402d1e,k?0xb99a70:0x865e42,rnd()*(k?.819:.7))
        g.grid(4,5,surf.down,(u,v)=>{
          const w=2*u-1
          const a=a0+w*w0*(1.19-.336*v)+slip*v
          const z=z0+v*h
          const [px,py,rad]=loft(z,k)
          let radius=rad*(.912-.054*w*w)+v*(lift+.36*i)
          const x=sin(a),y=cos(a)
          const p=[px+radius*x,py+radius*y,z]
          const n=normal(x,y,.139-.189*v)
          const c=tint.clone().multiplyScalar((.653+.591*v+.19*cos(w*PI))*light)
          const f=k?0:.643*smooth(149,191,z)
          return [p,n,c,joint,joint+(k?0:1),f,(tile%6+.016+.968*u)/6,(Math.floor(tile/6)+.01+.977*v)/3]
        })
      }
    }
  }
}
export function tarsi(){
  const g=geometry(),rnd=random(74371)
  for(let k=0;k<2;k++){
    const side=2*k-1,hip=51+3*k,ankle=hip+2
    boot(g,side,hip,rnd)
    oval(g,[53*side,-70,259],[18.2,11.96,15.3],0xf0aa33,ankle)
    for(const q of feet[k])paw(g,q,ankle,rnd)
  }
  return g.finish()
}
