// Articulate a loaded wing in a frame defined by the real wall. The
// elbow bends back, the carpus returns to the front and the quills trail
// in the airstream. Blend back through the active wing stroke on release.
import {smooth} from './math.js'
import {intersect} from './clearance.js'
const {hypot,min,max,cos,sin}=Math
const clamp=(v,l=0,h=1)=>max(l,min(h,v))
const mix=(a,b,t)=>a+(b-a)*t
// A hand already skimming the quay breaks at the elbow for a cleat
// or a projecting stone. Sweep the length of the bird plus the time
// to fold. This only changes the shape of this wing, never its path.
const block={}
export function guardWrist(s,objects){
  const a=s.wallPalm
  if(!a||s.elapsed-a.at>.15)return
  const {nx,nz,side,skin}=a
  const tx=-side*nz,tz=side*nx,p=s.p
  const reach=min(1.08,skin+(p.x-a.x)*nx+(p.z-a.z)*nz)
  const lead=.42+.098*s.speed,behind=.83
  const y=clamp(p.y-.122,a.lo+.061,a.hi-.06)
  let room=reach
  for(const o of objects){
    if(o===s.wallAim?.solid||o.lo>y+.21||o.hi<y-.21)continue
    if(o.kind!=='post'&&o.kind!=='rail'&&o.kind!=='trunk'&&o.kind!=='wall')continue
    const c=o.x-p.x,b=o.z-p.z
    const u=Math.abs(nx*o.c-nz*o.s),v=Math.abs(nx*o.s+nz*o.c)
    const gap=-c*nx-b*nz-u*o.w-v*o.d,along=c*tx+b*tz
    const half=v*o.w+u*o.d
    if(gap>reach+.053||along+half< -behind||along-half>lead+.112)continue
    // A second slab on this plane already carries the wrist. A
    // receding return has a real leading corner, even if only its
    // first few millimetres touch the trailing row of primaries.
    if(o.kind==='wall'&&!o.round&&max(u,v)>.984&&gap>reach-.039)continue
    for(let i=0;i<4;i++){
      const r=mix(.354,reach-.076,i/3)
      if(r>room+.044)break
      block.at=1
      if(!intersect(block,o,p.x-r*nx-behind*tx,y,p.z-r*nz-behind*tz,
          tx*(lead+behind),0,tz*(lead+behind),.078,.17))continue
      const ahead=block.at*(lead+behind)-behind
      const edge=max(r-.082,gap-.058)
      room=min(room,mix(edge,reach,smooth(.42,lead,ahead)))
    }
  }
  a.room=room
}
export function wristRig(){
  const out=new Float64Array(3),up=new Float64Array(3),aft=new Float64Array(3)
  const pivot=new Float64Array(3)
  let shoulder,elbow,carpus,side,amount,angle
  function begin(frame,palm,strength,sign,span,beat,shock){
    if(!palm||palm.side!==sign||strength<.02)return false
    side=sign
    amount=smooth(.025,.82,strength)
    const {nx,nz}=palm,tx=-nz*side,tz=nx*side
    const tip=span*side
    const x=frame[12]+tip*frame[0]-.092*frame[8]
    const y=frame[13]+tip*frame[1]-.092*frame[9]
    const z=frame[14]+tip*frame[2]-.092*frame[10]
    const target=palm.skin+(x-palm.x)*nx+(z-palm.z)*nz
    const limit=palm.room??Infinity
    if(limit<.304)return false
    const check=smooth(.019,.195,palm.skin-limit)
    amount*=smooth(.304,.554,limit)*(1-.884*check*smooth(.85,.418,limit))
    const distance=max(.22,min(target,limit-.049-.042*check))
    const rise=clamp(-.135+.049*beat-.077*shock,max(.061,palm.lo+.082)-y,palm.hi-.063-y)
    const length=hypot(distance,rise)
    const q=clamp((length-.49)/.761,-.167,1)
    const dy=rise/max(.1,length),run=distance/max(.1,length)
    pivot[0]=tip;pivot[1]=0;pivot[2]=-.092
    // Transform both the wall tangent and the vertical wrist angle
    // back into the turning shoulder's frame before winding the spar.
    for(let i=0;i<3;i++){
      const k=4*i
      const u=-frame[k]*nx-frame[k+2]*nz,v=frame[k+1]
      out[i]=u*run+v*dy
      up[i]=v*run-u*dy
      aft[i]=-frame[k]*tx-frame[k+2]*tz
    }
    shoulder=mix(1.277,.24,q)
    elbow=mix(-1.11,-.14,q)
    carpus=mix(1.68,.44,q)
    angle=.095+.053*beat-.1*shock
    return true
  }
  function bind(m,i,step){
    const front=smooth(2,5,i),hand=smooth(6,10,i)
    const sweep=mix(mix(shoulder,elbow,front),carpus,hand)
    const c=cos(sweep),s=sin(sweep)
    const roll=.22*cos(i*.53)*smooth(13,4,i),r=cos(roll),b=sin(roll)
    const incidence=angle*(.3+.7*hand)
    const p=sin(incidence),a=cos(incidence)
    // Covert feathers slide across the folding elbow. Following the
    // spar tangent here would splay the inner web away from the body.
    const vane=mix(.073+.214*front,carpus,hand)
    const ct=cos(vane),st=sin(vane)
    const width=mix(.975,.752,hand)
    for(let j=0;j<3;j++){
      const line=out[j]*c+aft[j]*s
      const spar=line*r+up[j]*b
      const normal=up[j]*r-line*b
      const chord=aft[j]*ct-out[j]*st
      const yy=normal*a+chord*p,zz=chord*a-normal*p
      m[j]=mix(m[j],side*spar,amount)
      m[j+4]=mix(m[j+4],yy,amount)
      m[j+8]=mix(m[j+8],width*zz,amount)
      m[j+12]=mix(m[j+12],pivot[j],amount)
      pivot[j]+=step*spar
    }
  }
  return {begin,bind}
}
