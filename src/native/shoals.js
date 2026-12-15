// Schools live in fixed patches of open water. The eye can fly past,
// leave and come back without towing a cloud of fish along with it.
// The pilot only records the arrival of a threat. A chase view, a side
// view and a backwards seek can all reconstruct the same escape.
import {random,smooth} from './math.js'
const {abs,max,min,cos,sin,atan2,exp,floor,hypot,PI,imul}=Math
const cell=5.42,span=3.48,tau=2*PI
const pools=new WeakMap()

function clearance(city,x,z){
  let r=3.74
  for(const a of city.islands){
    const u=abs(x-a[0])-.5*a[2]
    if(u>=r)continue
    const w=abs(z-a[1])-.5*a[3]
    if(w>=r)continue
    if(u<=0&&w<=0)return 0
    r=min(r,u>0&&w>0?hypot(u,w):max(u,w))
  }
  return r
}

function seedSchool(city,i,j,id){
  let key=imul(i+1707,73856093)^imul(j-275,19349663)
  key=imul(key^key>>>16,2246822507)
  const rng=random(key^key>>>13)
  if(rng()<.31)return null
  const x=(i+.09+.82*rng())*cell,z=(j+.09+.82*rng())*cell
  const space=clearance(city,x,z)-.351
  if(space<1.67)return null
  const y=-1.06-1.47*rng()
  const phase=tau*rng(),rate=.293+.247*rng(),size=.189+.142*rng()
  const count=5+floor(7*rng())
  const fish=[]
  // A loose arc. Stagger neighbours both across the current and at
  // different depths. Partners share a cruising rate and turn radius.
  for(let n=0;n<count;n++){
    const column=n%3-1,row=floor(n/3)
    const radial=.967+.327*column+.073*(rng()-.5)
    const angle=phase+(row-1.5)*.348+.086*column+.139*(rng()-.5)
    const level=y-.103*column+.28*(rng()-.5)
    fish.push({radial,angle,level,length:size*(.757+.496*rng()),seed:rng(),
      phase:tau*rng(),beat:tau*(2.47+1.17*rng()),delay:.014+.068*rng(),
      reach:min(space-radial,1.24+.52*rng()),splay:rng()-.5})
  }
  // A small advance party feeds closer to the light. Their slow orbit
  // leaves the outer margin of the pool clear for an escape.
  const feeders=fish.slice(0,1+floor(rng()*3)).map((f,i)=>({...f,
    radial:.489+.173*rng(),angle:phase+.87*i,level:-.625-.092*rng(),
    length:.281+.109*rng(),reach:min(.948,space-.709)}))
  return {id,x,y,z,space,phase,rate,fish,feeders}
}

// A bounded cache. Eviction costs a few seeded random values and never
// changes which fish occupies the cell.
export function fishery(city){
  const known=pools.get(city)
  if(known)return known
  const cache=new Map()
  function nearby(x,z,r,visit){
    if(!city.islands)return
    for(let i=floor((x-r)/cell),end=floor((x+r)/cell);i<=end;i++){
      for(let j=floor((z-r)/cell),last=floor((z+r)/cell);j<=last;j++){
        const key=i*65536+j
        let school=cache.get(key)
        if(school===undefined){
          if(cache.size>=576)cache.delete(cache.keys().next().value)
          cache.set(key,school=seedSchool(city,i,j,key))
        }
        if(school&&(x-school.x)**2+(z-school.z)**2<r*r)visit(school)
      }
    }
  }
  const water={nearby}
  pools.set(city,water)
  return water
}

export function wakeFish(s,lake){
  if(!s.waterRun||s.depth<.037||s.speed<7.34||s.elapsed<s.nextShoal)return
  s.nextShoal=s.elapsed+.023
  const h=max(.1,hypot(s.vx,s.vz)),fx=s.vx/h,fz=s.vz/h
  const p=s.p,now=s.elapsed
  const reach=2.74+min(2.76,.109*h)
  lake.nearby(p.x,p.z,reach,school=>{
    const x=school.x-p.x,z=school.z-p.z
    const forward=x*fx+z*fz,side=x*fz-z*fx,dy=school.y-p.y
    if(forward< -1.84||side*side+dy*dy>10.63)return
    if(s.shoals.some(e=>e.id===school.id&&now-e.at<span))return
    const burst=smooth(3.34,1.09,hypot(side,dy))
    const dash=(.53+.47*burst)*smooth(7,16,s.speed)
    if(dash<.105)return
    const startle={id:school.id,at:now,x:p.x,z:p.z,fx,fz,dash}
    s.shoals=[...s.shoals.filter(e=>now-e.at<span+.18),startle]
    s.flushed+=school.fish.length
  })
}

// Twelve floats per fish, sampled once now and once for temporal motion.
// Turn first, then let the tail push. The initial C bend straightens
// into a fast beat, with the little ones peeling away at different times.
export function swimPose(out,i,school,f,event,t){
  const angle=f.angle+school.rate*t
  const drift=.977*t+f.phase
  let x=school.x+f.radial*sin(angle),z=school.z+f.radial*cos(angle)
  let y=f.level+.081*sin(drift)
  let yaw=angle+PI/2,pitch=.113*cos(drift),roll=.106*sin(angle+f.phase)
  let beat=f.beat*t+f.phase,power=0,bend=0
  const age=event?t-event.at-f.delay:-1
  if(age>=0&&age<span){
    const a=angle-school.rate*age
    const dx=school.x+f.radial*sin(a)-event.x,dz=school.z+f.radial*cos(a)-event.z
    const side=dx*event.fz-dz*event.fx+.239*f.splay<0?-1:1
    const goal=atan2(event.fx,event.fz)+side*(1.201+.864*f.splay)
    const turn=atan2(sin(goal-a-PI/2),cos(goal-a-PI/2))
    const k=7.32*age,w=exp(-k)
    const away=(1-w*(1+k))*(1-smooth(.59,span,age))
    const push=f.reach*away*event.dash
    const snap=smooth(0,.101,age)*(1-smooth(.352,1.23,age))
    const start=smooth(0,.067,age)
    power=start*event.dash*(1-smooth(.131,.91,age))
    bend=sin(.5*turn)*start*(1-smooth(.073,.219,age))
    x+=sin(goal)*push;z+=cos(goal)*push
    y-=push*(.107+.272*f.splay)
    yaw+=turn*snap
    pitch-=.169*power
    roll+=.712*bend+.237*side*power
    beat+=tau*4*(1-exp(-age*1.74))*(1-smooth(1.31,span,age))
  }
  out[i]=x;out[i+1]=y;out[i+2]=z;out[i+3]=f.length
  out[i+4]=yaw;out[i+5]=pitch;out[i+6]=roll;out[i+7]=beat
  out[i+8]=power;out[i+9]=bend;out[i+10]=f.seed;out[i+11]=f.phase
}
