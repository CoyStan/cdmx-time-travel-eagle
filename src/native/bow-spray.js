// High-speed contacts produce a narrow jet out of the crushed bow in
// addition to the low plume displaced by the rails. The droplets sampled
// by the camera are the same 12-float particles sent to weather.wgsl.
const {min,max,abs,hypot,cos,sin,expm1,sqrt}=Math
const jets=new WeakMap()
const clamp=(x,l=0,h=1)=>min(h,max(l,x))
export function bowJet(e){
  if(!e||e.kind!=='wreck'||!(e.closing>14)||!Number.isFinite(e.x+e.z+e.at+e.closing+e.vx+e.vz))return null
  if(jets.has(e))return jets.get(e)
  const speed=hypot(e.vx,e.vz)
  if(speed<.5)return null
  const ux=e.vx/speed,uz=e.vz/speed
  let seed=(e.seed??e.id??537)>>>0
  const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  const size=clamp(e.size||1,.57,1.67)
  const kick=clamp(e.closing*.413,5.83,12.3)
  const arms=13
  const count=arms*min(20,Math.round((7+kick*.813)*sqrt(size)))
  const data=new Float32Array(12*count)
  const phase=random()*6.28
  for(let j=0;j<count;j++){
    const k=12*j
    const blade=j%arms
    const angle=blade*2.39996+phase
    const along=cos(angle),lateral=sin(angle)
    const rim=.053+.033*cos(angle*3)+.032*random()
    const forward=ux*along-uz*lateral,side=uz*along+ux*lateral
    const radial=.57+.623*random()+.763*abs(lateral)+.633*sin(3*angle)
    const initial=kick*(.659+.307*random()+.194*cos(2.17*blade))
    const birth=.007+.041*random()+.01*(1+sin(4*angle))
    const launch=.347+1.27*random()
    data[k]=e.x+forward*rim;data[k+1]=.027+.163*random();data[k+2]=e.z+side*rim
    data[k+3]=birth
    data[k+4]=launch*ux+radial*forward+(random()-.5)*1.73
    data[k+5]=initial
    data[k+6]=launch*uz+radial*side+(random()-.5)*1.73
    data[k+7]=.753+.443*random()
    data[k+8]=.0018+.0062*random()**2
    data[k+9]=.521+.453*random()
    data[k+10]=.047+.57*random()
    data[k+11]=0
  }
  jets.set(e,data)
  return data
}
export function injectJet(a,start,slots,head,used,e,stamp){
  if(!(slots>used&&used>0&&Number.isFinite(stamp)))return 0
  const q=bowJet(e)
  if(!q)return 0
  const n=min(q.length/12,slots-used)
  for(let i=0;i<n;i++){
    const k=start+12*((head+used+i)%slots)
    a.set(q.subarray(12*i,12*i+12),k)
    a[k+3]+=stamp
  }
  return n
}
// Closed-form flight from flightPoint in weather.wgsl. Test the relative
// segment to avoid skipping droplets at 30 Hz and curving through the
// plume without touching. The radial envelope is the glass housing.
export function sweepGlass(q,t0,t1,from,to){
  if(!q||t1<=0||t1<t0||t1-t0>.17||t0>1.3)return 0
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z
  let flux=0
  for(let k=0;k<q.length;k+=12){
    const span=q[k+7],start=q[k+3],a=max(0,t0-start),b=min(span,t1-start)
    if(b<a)continue
    const drag=1.21+1.92*q[k+10]
    const ra=-expm1(-drag*a)/drag,rb=-expm1(-drag*b)/drag
    const va=t0===t1?1:clamp((a+start-t0)/(t1-t0))
    const vb=t0===t1?1:clamp((b+start-t0)/(t1-t0))
    const x=q[k]+ra*q[k+4]-from.x-va*dx
    const y=q[k+1]+ra*q[k+5]-9.81*(a-ra)/drag-from.y-va*dy
    const z=q[k+2]+ra*q[k+6]-from.z-va*dz
    const vx=(rb-ra)*q[k+4]-(vb-va)*dx
    const vy=(rb-ra)*q[k+5]-9.81*(b-a-rb+ra)/drag-(vb-va)*dy
    const vz=(rb-ra)*q[k+6]-(vb-va)*dz
    const t=clamp(-(vx*x+vy*y+vz*z)/max(.00000001,vx*vx+vy*vy+vz*vz))
    const d=(x+vx*t)**2+(y+vy*t)**2+(z+vz*t)**2
    const radius=.159+q[k+8]
    if(d<radius*radius)flux+=(1-d/(radius*radius))*(.56+q[k+8]*108)
  }
  return flux
}
export function cameraSpray(info){
  const previous={x:0,y:0,z:0}
  let history,time=-1,begin=-1,amount=0,seed=0
  return (buffer,s,c,on=true)=>{
    const u=s.elapsed
    const dt=u-time
    const continuous=history===s.moments&&dt>=0&&dt<.167&&
      (c.x-previous.x)**2+(c.y-previous.y)**2+(c.z-previous.z)**2<(1.42+94*dt)**2
    if(!on||!continuous||!s.wrecks?.size||c.y<=-.025||!s.manual){
      amount=0
    }else if(dt>0){
      for(const e of s.wrecks.values()){
        const age=u-e.at
        if(age<0||age>1.39||abs(c.y)>5||abs(c.x-e.x)>7||abs(c.z-e.z)>7)continue
        const pass=sweepGlass(bowJet(e),time-e.at,age,previous,c)
        if(pass<=.028)continue
        // Accumulate the first burst, without restarting or reseeding
        // the pinned beads when a later droplet touches the same lens.
        const pin=(e.seed??e.id??11)%263
        if(!amount||u-begin>.416||seed!==pin){
          begin=u;amount=0;seed=pin
        }
        amount=1-(1-amount)*Math.exp(-.618*pass)
      }
      if(u-begin>.597)amount=0
    }
    buffer[301]=amount?u-begin:0
    buffer[302]=info.glassWater=amount
    buffer[303]=seed
    previous.x=c.x;previous.y=c.y;previous.z=c.z
    time=u;history=s.moments
  }
}
