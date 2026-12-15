// A rolling log drives a long fan off the leading rail. The second
// burst follows the underside smacking down. Small jets from individual
// loads are timed to the intersection of each trajectory and the lake.
import {random} from './math.js'
import {cargoPose} from './cargo.js'
import {dot} from './pieces.js'
const {sin,cos,exp,min,max,abs,sqrt,floor}=Math

// Match the colour intervals of the four lots on board. Keep the
// arithmetic in the same precision as the instance shader.
function floretSeed(x,y){
  const f=Math.fround
  const fract=x=>x-floor(x)
  const a=fract(f(x*f(.1031))),b=fract(f(y*f(.103))),c=fract(f(x*f(.0973)))
  const sum=f(f(f(a*f(b+f(33.33)))+f(b*f(c+f(33.33))))+f(c*f(a+f(33.33))))
  return fract(f(f(f(a+sum)+f(b+sum))*f(c+sum)))
}
// Water retained by the struck flank of the hull leaves as soon as
// it recoils. The longer fan at the opposite rail starts later, as
// that side actually reaches the lake. Share its original slot budget.
function recoil(air,first,slots,offset,q,when,state,n){
  if(!q.flip||!Number.isFinite(q.u+q.v+q.h+q.closing+q.craft)||q.h<-.046||q.h>.529||q.closing<5.4)return
  const r=random(152113+q.id*32801+q.craft)
  const c=cos(q.heading),a=sin(q.heading)
  const sign=q.u<0?-1:1
  const energy=min(1,q.closing/19.1)
  const along=q.vx*a+q.vz*c
  const spray=floor(n*(.102+.178*energy)*min(1,1.793-2.49*q.h))
  let j=0
  for(;j<spray;j++){
    const wet=j%3===1,fine=j%11===6
    const delay=r()**2*(wet?.021:.034)
    const splay=r()-.5
    const near=q.u+sign*(.017+.072*r())
    const reach=q.v+splay*(wet?.493:.217)+delay*q.cruise
    const height=wet?.018+.077*r():max(.021,min(.314,q.h)+.091*r()-.061)
    const forward=q.cruise+along*.183+splay*(1.24+energy*(wet?6.13:10.52))
    const outward=sign*(.47+(1.172+3.836*r())*energy)
    const lift=(.241+.693*r()+(wet?2.327:3.897)*r()**2)*energy
    const radius=fine?.021+.026*r():.0022+.0068*r()**2
    let i=first+12*((offset+j)%slots)
    air[i++]=q.x+q.size*(a*reach+c*near)
    air[i++]=q.size*height
    air[i++]=q.z+q.size*(c*reach-a*near)
    air[i++]=when+delay
    air[i++]=c*outward+a*forward
    air[i++]=lift
    air[i++]=c*forward-a*outward
    air[i++]=fine?.161:.116+.126*lift
    air[i++]=radius
    air[i++]=fine?.143+.104*r():.483+.391*r()
    air[i++]=r()
    air[i]=fine?-2:0
  }
  // Loose marigold rays follow the individual head until its own
  // release, then tumble independently. Evaluate its rigid transform
  // at both sides of the release to inherit angular as well as linear
  // velocity. This is part of the display stream, outside the solver.
  const craft=state?.replay?.actors?.[q.craft]||[...(state?.freight||[])].find(b=>b.id===q.craft)
  const items=craft?.cargo?.items
  if(!items||!items.some(p=>p?.kind==='flower'&&p.event===q.id))return
  const matrix=new Float64Array(20)
  const step=1/480
  const base=floretSeed(3,q.craft)
  let lot=-1
  for(const [index,p] of items.entries()){
    if(!p)continue
    if(p.kind==='basket')lot++
    if(p.event!==q.id||p.kind!=='flower'||r()>.347||p.water<.196)continue
    const stem=floretSeed(q.craft,index+1)
    const batch=floretSeed(q.craft,lot+51)
    const hue=lot*.618034+base
    const gold=min(1,max(0,(hue-floor(hue)-.19)*1.63+.526*(stem-.5)))
    const stretch=(batch-.57)*.231+(stem-.49)*.198
    const apex=1.968*p.y-.248
    const shoot=max(0,min(.792,apex-.317))
    const bend=shoot*shoot
    const x=p.x+bend*(batch-.5)*.281
    const y=apex+shoot*stretch
    const z=p.z+bend*(stem-.5)*.377
    const delay=.012+.086*r()
    const t=p.start+delay
    cargoPose(matrix,0,p,t)
    const at=j=>matrix[j+3]+dot(matrix,j,x,y,z)
    const px=at(0),py=at(4),pz=at(8)
    cargoPose(matrix,0,p,t+step)
    const vx=(at(0)-px)/step,vy=(at(4)-py)/step,vz=(at(8)-pz)/step
    const number=1+floor(r()*2.74)
    for(let k=0;k<number&&j<floor(n*.38);k++){
      const angle=r()*6.283185,u=sin(angle),v=cos(angle)
      let i=first+12*((offset+j++)%slots)
      air[i++]=px+.033*u
      air[i++]=py+.037*r()
      air[i++]=pz+.033*v
      air[i++]=when+t-q.at
      air[i++]=vx+u*(.47+2.1*r())
      air[i++]=vy+.326+2.01*r()
      air[i++]=vz+v*(.47+2.1*r())
      air[i++]=.524+.534*r()
      air[i++]=.012+.018*r()
      air[i++]=.807+.17*r()
      air[i++]=min(.999,max(.0,.093+.831*gold+.176*(r()-.5)))
      air[i]=10
    }
    if(j>=floor(n*.38))break
  }
}

export function boatSpray(air,first,slots,offset,e,when,state){
  const r=random(37917+e.id*42391)
  let n=0
  function push(x,z,birth,vx,vy,vz,size,mist){
    let i=first+12*((offset+n++)%slots)
    air[i++]=x;air[i++]=.014+.022*r();air[i++]=z;air[i++]=when+birth
    air[i++]=vx;air[i++]=vy;air[i++]=vz
    air[i++]=mist?.189:min(.951,.225*vy+.092)
    air[i++]=size*(mist?.026+.047*r():.0026+.0094*r()**2)
    air[i++]=mist?.159+.152*r():.45+.46*r()
    air[i++]=r();air[i]=mist?-2:0
  }
  if(e.kind==='spill'){
    const boat=state.replay?.actors?.[e.craft]||[...state.freight].find(b=>b.id===e.craft)
    if(!boat?.cargo)return 0
    for(const p of boat.cargo.items){
      if(!p||p.event!==e.hull)continue
      const entry=p.start-e.at+p.water
      const speed=max(.32,9.81*p.water-p.vy)
      const drag=.394*exp(-p.air*p.water)
      const lift=min(3.92,(.246+.64*sqrt(p.radius))*speed)
      const amount=floor(1.42+117*p.radius**1.17+r())
      const size=.528+2.23*p.radius
      for(let i=0;i<amount;i++){
        const angle=r()*6.283185,dx=sin(angle),dz=cos(angle)
        const ring=p.radius*(.541+.617*r())
        const forward=(.42+1.076*r())*size
        push(p.splashX+dx*ring,p.splashZ+dz*ring,entry+.071*r()**2,
          forward*dx+p.vx*drag,(.47+.57*r())*lift,forward*dz+p.vz*drag,
          size,r()<.134)
      }
    }
    return n
  }
  if(e.wing||!e.flip&&e.kick<.32)return 0
  const energy=e.flip?.782+.218*e.force:min(1,e.kick*e.force)
  const drops=floor((e.flip?516:243)*energy)
  for(let i=0;i<drops;i++){
    const other=e.flip&&i%7<3
    const along=e.size*(r()-.5)*4.84
    const edge=(abs(along)/2.66)**2
    const t=(other?e.period*(.682+.204*r()):.064+.146*r())+.083*edge
    const side=e.side*(other?-1:1)
    // The tipped canoe coasts to a stop while the rail is submerged.
    const coast=(1-exp(-2.41*t))/2.41
    const heading=e.heading+e.spin*coast
    const a=sin(heading),c=cos(heading)
    const across=side*e.width*e.size*(.74+.482*r())*(1-.427*edge)
    const x=e.x+a*(along+coast*e.cruise)+c*across
    const z=e.z+c*(along+coast*e.cruise)-a*across
    const strength=energy*(1-.48*edge)*(other?.72:1)
    const lift=(.715+2.514*r()**1.43)*strength
    const f=(r()-.5)+.31*e.cruise
    const u=side*(.725+1.294*r())*strength
    push(x,z,t,c*u+a*f,lift,c*f-a*u,.69+.353*energy,(i%6)===0)
  }
  recoil(air,first,slots,offset,e,when,state,n)
  return n
}
