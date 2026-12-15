// The core of a downstroke can shake petals loose or carry a few herbs
// out of a basket. No clay, no fruit, no impulse to the breast. A real
// follow-up hit still meets the remaining goods on their own triangles.
import {intersect} from './clearance.js'
import {award} from './lines.js'
import {moment} from './encounters.js'
import {replaceGoods} from './breakage.js'
import {source,restingShape,pitchOut} from './scatter.js'
import {random,smooth} from './math.js'
const {hypot,atan2,sin,cos,round}=Math

export function windLoad(spot,jet,solids,target){
  const {x,y,z,dx,dz,u,v}=jet
  const height=y-spot.py
  if(height<.094||height>2.26)return 0
  const a=spot.px-x,b=spot.pz-z
  const mx=a-dx*height,mz=b-dz*height
  // The rolling edge of the jet is enough to turn a large sheet.
  // Loose goods need the faster core of the same flow.
  const across=(mx*u+mz*v)/(target?.762+.327*height:.473+.291*height)
  const along=(mx*v-mz*u)/(target?.638+.244*height:.512+.178*height)
  const radius=hypot(across,along)
  if(radius>=1.31)return 0
  const force=jet.load*(1-smooth(.612,2.56,height))*(1-smooth(.281,1.31,radius))
  if(force<.11)return 0
  const hit={at:1}
  for(const o of solids){
    if(o===target)continue
    if(intersect(hit,o,x,y,z,a,-height,b,.007))return 0
  }
  return force
}

export function ruffle(s,jet,sites,solids){
  const now=s.elapsed
  if(!sites.length||jet.load<.185||s.speed<7||s.gustBeat===s.beats||
    !(s.rowing||now-s.commandAt<.648))return
  // A single stroke might reach the same bowl at six different points.
  // Release one cluster on the loaded wing, with the strongest part
  // of the local jet dictating how many pieces actually come away.
  const exposed=[]
  for(const {site} of sites){
    if(!site.form.light?.length)continue
    const prior=s.damage.get(site.id)
    for(const part of site.form.light){
      const row=prior?.groups[part.group]
      if(row&&(row.gone||row.items[part.id]||now<row.until+.12))continue
      const spot=source(site,part.bloom??part)
      const load=windLoad(spot,jet,solids)
      if(load>=.11)exposed.push({site,part,spot,load})
    }
  }
  if(!exposed.length)return
  exposed.sort((a,b)=>b.load-a.load)
  const {site,part,spot,load}=exposed[0]
  const flower=!!part.bloom
  if(load<(flower?.185:.236))return
  const {px:x,py:y,pz:z}=spot
  const index=part.group,prior=s.damage.get(site.id)
  const groups=prior?prior.groups.slice():[]
  const items=groups[index]?.items.slice()||[],stems=[],heads=[]
  const seed=site.id*167+index*933+jet.stamp*7081,r=random(seed)
  const {side,u,v}=jet
  const ax=.227*s.vx+side*u*2.19,az=.227*s.vz+side*v*2.19
  const roll=-.071*(site.c*ax-site.s*az),pitch=.071*(site.c*az+site.s*ax)
  const nearby=flower?null:solids.filter(o=>!o.actor&&!o.craft&&!o.grove&&!o.net&&o.kind!=='cloth'&&o.kind!=='leaves')
  let count=0
  for(const q of exposed){
    const p=q.part
    if(q.site!==site||p.group!==index||p.kind!==part.kind)continue
    const f=q.load,{px,py,pz}=q.spot
    const at=now+(jet.y-py)/(9+6*f)+.018*r()
    if(flower){
      stems[p.id]={at,root:p.root,base:source(site,p.root),load:.39+.72*f}
      if(heads.length===8)continue
      const shed=1+round(4.7*f*r())
      heads.push({at,x:px,y:py,z:pz,hue:p.bloom.hue,force:f,count:shed})
      count+=shed
    }else{
      if(count>=round(1+load*4)||f<load*.39)break
      const scale=.48+.57*f,angle=r()*6.2831853
      const shape=restingShape(site,p,true)
      const launch={start:at,drag:2.447,elastic:.134,
        vx:scale*(ax+1.63*cos(angle)),vz:scale*(az+1.63*sin(angle)),vy:scale*(1.71+2.68*r()),
        yaw:(r()-.5)*24,pitch:(r()-.5)*14,roll:(r()-.5)*16}
      items[p.id]=pitchOut(p,shape,{x:px,y:py,z:pz,pitch:0,roll:0},launch,nearby,r)
      count++
    }
  }
  groups[index]={at:now,until:now+1.19,items,gust:true,stems,roll,pitch,force:load}
  replaceGoods(s,site,groups,(prior?.mask||0)|(1<<index),prior?.empty||0)
  s.gustBeat=s.beats
  s.shedPetals+=flower?count:0
  s.scattered+=flower?0:count
  const kind=flower?'petals':'herbs',label=flower?'Petal sweep':'Herbs aloft'
  const fields={x,y,z,site:site.id,index,side,material:part.kind,count,heads,seed,
    vx:s.vx,vy:s.vy,vz:s.vz,speed:s.speed,heading:atan2(site.s,site.c),force:load,shards:0}
  // Keep the marker available to the live look and the replay, even
  // during the brief cooldown after a broken line.
  if(!award(s,kind,label,125,kind+site.id,fields))moment(s,kind,x,y,z,{...fields,label})
  s.lastGoods=s.moments.at(-1)
}
