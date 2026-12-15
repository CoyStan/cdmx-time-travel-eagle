// A stall contains independently placed lots. A moving tip can strip a
// bloom or nudge a bowl without removing the pot beneath it. A direct
// blow releases the remaining pieces together. Store new records for
// each impact so a later strike cannot change an earlier replay frame.
import {random,smooth} from './math.js'
import {moment} from './encounters.js'
import {bird} from './soaring.js'
import {posePiece,source,toss,writePiece} from './scatter.js'
import {suspend,strandPose,drapePair,tension} from './hanging.js'
const {max,min,hypot,sin,exp,atan2,abs}=Math
const light=k=>k==='flower'||k==='herb'||k==='cob'||k==='fruit'||k==='chile'||k==='gourd'
const clamp=x=>min(1,max(0,x))

// Effective free masses in kg. Scale within a species. A long stem can
// have a wider bounding box than the bowl it sits in. The impulse at a
// feather is limited by what actually comes loose. The wrist still
// checks even when a few torn petals carry almost no momentum away.
const massScale={
  flower:[.0037,.0155],herb:[.0041,.0044],chile:[.008,.00024],fruit:[.096,.00019],
  cob:[.133,.0024],gourd:[.38,.0057],mat:[.266,.0601],cloth:[.332,.045],
  basket:[.467,.096],coil:[.622,.0072]
}
function freeMass(site,released){
  let kg=0
  for(const {part:p} of released){
    const scale=massScale[p.kind]
    if(!scale)continue
    const fraction=4.18879*p.w*p.h*p.d*site.w*site.h*site.d/scale[1]
    kg+=scale[0]*min(2.13,max(.334,Math.sqrt(fraction)))
  }
  return kg
}

// More than one response can start within a single displayed frame.
// Keep a short, immutable history for subframe samples in the replay.
export function replaceGoods(s,site,groups,mask,empty){
  const at=s.elapsed,prior=s.damage.get(site.id)
  const next={site,groups,at,mask,empty}
  if(prior&&at>prior.at&&at-prior.at<.136){
    const {recent,...before}=prior
    next.recent=[before,...(recent||[]).filter(p=>at-p.at<.136)]
  }else if(prior?.at===at)next.recent=prior.recent
  s.damage.set(site.id,next)
}

export function affectGoods(s,hit,solids){
  const {site,index,group,piece,side,material,x,y,z,nx,ny,nz,vx,vy,vz,closing}=hit
  const prior=s.damage.get(site.id)
  const old=prior?.groups[index]
  const at=s.elapsed
  if(old&&(old.gone||old.items[piece]))return
  const speed=hypot(vx,vy,vz),incidence=clamp(closing/max(.001,speed))
  const impulse=min(36,speed)*(.083+.917*incidence)*(side?.658:1)
  if(impulse<.662||speed<1.17)return
  const force=clamp(.14+impulse/19)
  const tender=light(material)
  const ceramic=group.kind==='clay'
  const hanging=!!group.pivot
  if(hanging&&old&&!old.relay&&at-old.at<.588)return
  const pending=impulse<(ceramic?4.03:3.12)
  // A bloom is not a ceramic handle. Even a high-speed pass through
  // the petal tips needs a second, real clay contact to break the jar.
  const pluck=hanging?tender&&impulse>5.8:tender&&(ceramic||side||impulse<8.33)
  const shake=pending&&!pluck&&!hanging
  if(old&&!old.relay&&!old.gust&&(shake&&at-old.at<.46||pluck&&at-old.at<.063))return
  const gone=!shake&&!pluck&&!hanging
  const kind=hanging?(group.kind==='curtain'?'cloth':'garland'):shake?'rattle':pluck?'pluck':ceramic?'shatter':'scatter'
  const rng=random(142838+site.id*131+index*7+s.sequence*137)
  const pivot=group.pivot||{x:group.x,y:group.y-group.h,z:group.z}
  const base=source(site,pivot)
  const items=old?old.items.slice():[]
  const released=[]
  let shards=0
  if(gone||pluck){
    const near=solids.filter(o=>!o.craft&&!o.actor&&!o.grove&&!o.net&&o.kind!=='leaves'&&o.kind!=='cloth'&&
      o.x0<x+9&&o.x1>x-9&&o.z0<z+9&&o.z1>z-9)
    const d=site.form.parts[piece]
    for(const q of group.parts){
      if(items[q.id])continue
      if(pluck&&q.id!==piece){
        if(!light(q.kind)||hypot((q.x-d.x)*site.w,(q.y-d.y)*site.h,(q.z-d.z)*site.d)>.136*force+.042||rng()<.47)continue
      }
      const p=items[q.id]=toss(site,q,{at,x,y,z,vx,vy,vz,force},rng,near)
      released.push(p)
      if(q.kind==='clay')shards++
    }
  }
  const roll=max(-.53,min(.53,-.044*(site.c*vx-site.s*vz)))
  const pitch=max(-.53,min(.53,.044*(site.c*vz+site.s*vx)))
  const groups=prior?prior.groups.slice():[]
  const swing=hanging?suspend(site,group,{...hit,force}):null
  groups[index]={at,until:at+(hanging?2.68:1.041),items,pivot,base,gone,roll,pitch,force,swing,line:old?.line}
  let mask=(prior?.mask||0)|(1<<index)
  if(hanging&&group.kind!=='curtain')mask|=tension(site,groups,index,{...hit,force},at)
  const empty=(prior?.empty||0)|(gone?1<<index:0)
  replaceGoods(s,site,groups,mask,empty)
  if(gone)s.broken++
  s.shards+=shards
  s.scattered+=released.length-shards
  const e=s.lastGoods=moment(s,kind,x,y,z,{site:site.id,label:site.label,index,side,material,shards,
    count:released.length,force,speed,closing,heading:atan2(site.s,site.c),vx,vy,vz,nx,ny,nz,
    probe:hit.probe,piece,triangle:hit.triangle})
  if(hit.mx!==undefined){e.mx=hit.mx;e.my=hit.my;e.mz=hit.mz}
  if(hanging){
    s.brushCount++
    s.lastBrush=e
    s.clothTime=s.elapsed+.126
  }
  // A light object takes a fraction of the normal momentum. A hard
  // strike checks one wing and drags the breast toward that side.
  const mass=e.mass=freeMass(site,released)
  const loose=min(1,4.8*mass/(mass+bird.mass))
  const pull=hanging?(kind==='cloth'?.634-.427*swing.fraction:.169+.146*loose):0
  const load=(hanging?pull:shake?.137:pluck?loose:ceramic?.76:loose)*force
  const v2=s.vx*s.vx+s.vy*s.vy+s.vz*s.vz
  const loss=load*(side?.032:.078)
  const push=load*min(3.34,.164*closing)
  s.vx+=push*nx;s.vy+=push*ny;s.vz+=push*nz
  const trim=(1-loss)*min(1,Math.sqrt(v2/max(.001,s.vx*s.vx+s.vy*s.vy+s.vz*s.vz)))
  s.vx*=trim;s.vy*=trim;s.vz*=trim
  e.energy=.5*max(0,v2-s.vx*s.vx-s.vy*s.vy-s.vz*s.vz)
  s.brakingWork+=e.energy
  const dir=side||Math.sign(nx*vz-nz*vx)||1
  s.bankRate+=dir*load*(side?.771:.417)
  const check=max(.743*load,force*(pluck?.161:hanging?.312:.264))
  if(dir<0)s.checkLeft=max(s.checkLeft,check)
  else s.checkRight=max(s.checkRight,check)
  if(.469*load>=s.impact)s.hitSide=dir
  if(.581*load>=s.brush)s.brushSide=side
  s.impact=max(s.impact,.469*load)
  s.brush=max(s.brush,.581*load)
  return e
}

function pose(values,j,site,g,part,time){
  const p=g.items[part.id]
  if(p){posePiece(values,j,site,p,time);return}
  const t=time-g.at
  if(t<0&&!(g.line&&time>=g.line.at)||time>=g.until){values[j+12]=0;return}
  if(g.swing){strandPose(values,j,site,g,time);return}
  if(g.gust){
    const start=g.stems?.[part.id]
    if(!start||time<start.at){values[j+12]=0;return}
    const age=time-start.at
    const bend=sin(age*(18.71+start.load*5.19))*exp(-5.73*age)*(1-smooth(.571,.941,age))*start.load
    const {px,py,pz}=start.base
    writePiece(values,j,site,start.root,px,py,pz,0,bend*g.pitch,bend*g.roll)
    return
  }
  const wobble=1.19*sin(t*16.17)*exp(-3.91*t)*(.234+.766*g.force)*(1-smooth(.786,1.04,t))
  const {px,py,pz}=g.base
  const rise=.141*abs(wobble)*hypot(g.pitch,g.roll)
  writePiece(values,j,site,g.pivot,px,py+rise,pz,0,g.pitch*wobble,g.roll*wobble)
}

// A settled pot is still absent on a return flight. Only nearby lots
// receive pose entries. More distant ones keep just the missing mask.
export function drawDamage(s,eye,dt,allocate,set){
  const time=s.elapsed
  for(const entry of s.damage?.values()||[]){
    const {site,groups,empty}=entry
    const {x,y,z,form}=site
    if((eye.x-x)**2+(eye.y-y)**2+(eye.z-z)**2>52**2){
      set(site,empty,0)
      continue
    }
    let mask=empty
    for(let i=0;i<groups.length;i++){
      const g=groups[i]
      if(g&&(time<g.until||g.items.length))mask|=1<<i
    }
    if(!mask){set(site,0,0);continue}
    const span=allocate(form.parts.length*2)
    if(!span){set(site,empty,0);continue}
    const {values,start}=span
    set(site,mask,start)
    for(const q of form.parts){
      if(!(mask&(1<<q.group)))continue
      const g=groups[q.group]
      const j=20*(start+q.id*2)
      if(g.swing&&g.swing.kind!=='strand'){
        drapePair(values,j,site,g,time,max(0,min(.086,dt)),allocate)
        continue
      }
      pose(values,j,site,g,q,time)
      pose(values,j+20,site,g,q,time-max(0,min(.086,dt)))
    }
  }
}
