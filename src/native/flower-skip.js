// The stems and the hand of flowers hinge on the gripping toe. At the
// lake the heads trail on the surface while the claws can dip below it.
// Use the same pose for the contact line and for the drawn arrangement.
import {smooth} from './math.js'
const {cos,sin,min,max,hypot}=Math

export function trailing(s,e,f){
  const age=s.elapsed-e.at,t=smooth(.014,.173,age)
  const bank=.211*sin(age*12.36)+.234*s.bank
  const pitch=1.968+.17*sin(age*14.78)
  const water=smooth(.24,-.033,f.y)*smooth(.08,.53,s.skim||0)*t
  // As the toes sink, the buoyant heads tip back towards the surface.
  const tilt=(pitch-water*(pitch-1.21))*t
  const l=.167*e.size
  const u=-sin(bank)*l,v=cos(bank)*sin(tilt)*l
  return {bank,tilt,water,t,x:f.x+u*cos(s.yaw)+v*sin(s.yaw),
    y:f.y-.014+l*cos(tilt)*cos(bank),z:f.z-u*sin(s.yaw)+v*cos(s.yaw)}
}

export function shedPetals(s,e,f){
  if(s.floor>0||s.waterRun||s.impact>.1||s.skim<.16||s.speed<10||f.y>.25||s.elapsed-e.at<.2)return
  const {x,y,z}=trailing(s,e,f)
  if(y>.091*e.size+.011)return
  const q=s.waterDrive
  const release=!!(q&&q.start!=null&&q.spent>=5&&!q.dirty&&q.request>=e.at)
  const prev=s.petals?.at(-1)
  if(!release&&prev&&s.elapsed-prev.at<.156&&hypot(prev.x-x,prev.z-z)<1.53)return
  const side=e.foot?1:-1
  const seed=e.id+Math.round(s.elapsed*120)*3
  const power=release?.62+.367*q.strength:.13+.183*smooth(.104,-.012,y)
  const row={seed,at:s.elapsed,x,y:max(.018,y),z,vx:s.vx,vy:s.vy,vz:s.vz,
    size:e.size,side,power,release}
  // The recorder retains immutable samples. The normal foam, wave and
  // spray solver can consume these small pressure sources on any city.
  s.petals=[...(s.petals||[]).filter(p=>row.at-p.at<1.86),row]
  s.downwash=[...(s.downwash||[]).filter(p=>row.at-p.at<1.18),{
    at:row.at,stamp:228351+seed,x,y:0,z,side,power,wet:true,trail:true,width:release?.171:.101,
    vx:s.vx*.24+side*cos(s.yaw)*.891,vz:s.vz*.24-side*sin(s.yaw)*.891,lift:release?3.8:1.2
  }]
  if(release){
    q.blossom=e.id
    q.torn=row.at
    s.carry=null
    s.loose=[...s.loose.filter(p=>p.at>row.at-1.83),row]
  }
}

// The downstroke fans petals either side of the tail. Horizontal drag
// slows them much faster once they settle. Evaluate directly from time
// so seeking back across the stroke never emits a second cloud.
export function petal(e,i,t,at){
  const p=e.seed*.441+i*2.399963
  const r=sin(1.472*p),c=cos(p),a=sin(p)
  const age=t-e.at-.011*(1+r)
  if(age<0||age>=1.81)return false
  const open=e.release
  const speed=max(.1,hypot(e.vx,e.vz))
  const u=e.vx/speed,v=e.vz/speed
  const launch=(open?2.92:1.38)*(1+.65*c)*(.88+.32*r)
  const drag=(open?2.71:4.68)+.876*a
  const h=e.y+.036+.044*a
  const up=launch+e.vy*.089
  const land=(up+Math.sqrt(max(.004,up*up+19.62*h)))/9.81
  const air=min(land,age),wet=max(0,age-land)
  const k=-Math.expm1(-drag*air)/drag
  const drift=k-.103*Math.expm1(-wet*7.1)*Math.exp(-drag*air)
  const along=speed*(open?.731+.264*r:.224+.118*r)*drift
  const across=(open?4.96:2.71)*(a+.143*e.side)*drift
  const spread=across+.079*c
  const y=h+up*air-4.905*air*air
  at.x=e.x+u*along-v*spread
  at.y=.022+y+.013*sin(8*age+2*p)
  at.z=e.z+v*along+u*spread
  const spin=smooth(.004,.117,y)
  at.yaw=p+5.1*k+wet*.643
  at.pitch=spin*(4.2*p%6.28+8*age)+.183*c
  at.roll=spin*(11.6*k-2.8*a)+.036*sin(9*wet+p)
  at.size=e.size*(1.24+.394*c)*(open?1.31:1)*smooth(1.79,1.03,age)
  return at.size>.061
}
