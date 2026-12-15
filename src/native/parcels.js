// A moving load has one pose until it slips the ties. Only the exposed
// layer is loose. The yoke, lower parcels and jars stay with the wearer.
import {packs} from './pack-parts.js'
import {burden} from './loads.js'
import {pitchOut,posePiece,writePiece} from './scatter.js'
import {dot} from './pieces.js'
import {random,smooth} from './math.js'
const {min,max,hypot,cos,sin,round}=Math

const description={0:'maize',6:'pottery',7:'cloth'}
const shapes={}
for(const [id,pack] of Object.entries(packs)){
  const goods=pack.goods.map(([kind,x,y,z,w,h,d],i)=>({i,kind,x,y,z,w,h,d,parts:[]}))
  const parts=pack.parts.map(([group,x,y,z,w,h,d,pitch,roll,up],i)=>{
    const part={i,group,x,y,z,w,h,d,pitch,roll,up}
    goods[group].parts.push(part)
    return part
  })
  shapes[id]={goods,parts}
}

function basis(a,w,h){
  return {w,h,d:h,c:cos(a),s:sin(a)}
}
function frame(m,q,pitch,roll){
  return {x:m[3]+dot(m,0,q.x,q.y,q.z),y:m[7]+dot(m,4,q.x,q.y,q.z),
    z:m[11]+dot(m,8,q.x,q.y,q.z),pitch,roll}
}
function shape(p,site){
  return {pitch:p.pitch,roll:p.roll,y:p.up*site.h}
}

// Follow the intact bowl down to its first hard landing. Each fragment
// inherits that point's velocity and starts on its own side of the rim.
function fracture(body,site,item,rng,near){
  const {end,start,pitch0,roll0}=body
  const time=start+end.time
  const pitch=pitch0+body.pitch*end.spin,roll=roll0+body.roll*end.spin
  const angle=Math.atan2(site.s,site.c)+body.yaw*end.spin
  const floor=end.y-body.shape.y
  const scale=basis(angle,site.w,site.h),m=new Float64Array(13)
  writePiece(m,0,scale,item,end.x,end.y,end.z,0,pitch,roll)
  const pieces=[]
  for(const p of item.parts){
    const from=frame(m,p,pitch,roll),land=shape(p,scale)
    const rx=from.x-end.x,rz=from.z-end.z
    const k=1/max(.035,hypot(rx,rz))
    const speed=(.46+1.21*rng())*min(1.6,-end.vy*.19)
    const vx=end.vx*.56+rx*k*speed+rz*body.yaw
    const vz=end.vz*.56+rz*k*speed-rx*body.yaw
    const sherd=pitchOut(p,land,from,{start:time,drag:.477,elastic:.248,vx,vz,
      vy:max(.43,-end.vy*(.092+.231*rng())),clay:true,
      yaw:19*(rng()-.5),pitch:27*(rng()-.5),roll:28*(rng()-.5)},near,rng)
    pieces.push({part:p,site:scale,flight:sherd})
  }
  return {time,pieces,x:end.x,y:floor,z:end.z}
}

function launch(item,point,hit,site,near,rng){
  const clay=item.kind==='bowl',roll=item.kind==='roll'
  const {force,value,s}=hit
  const delay=clay?.013*(3-item.i):roll?.022*(2-item.i):.053*rng()
  // An off-centre blow pushes out on the struck side. Carry some
  // forward momentum and some of the carrier's own walking speed.
  const k=min(1,32/max(2,hypot(s.vx,s.vz)))
  const push=(roll?.071:clay?.098:.137)*value*k
  const side=(item.x-hit.lateral)*1.97+(rng()-.5)*.83
  const angle=Math.atan2(site.s,site.c)+(side>=0?1:-1)*(1.46+1.13*rng())
  const scatter=(.663+1.12*rng()+.27*Math.abs(side))*value
  const vx=hit.walkX*.67+push*s.vx+scatter*sin(angle)
  const vz=hit.walkZ*.67+push*s.vz+scatter*cos(angle)
  const vy=max(.329,(.73+rng()*(roll?.84:clay?1.22:2.16))*(.64+.36*force)+.42*push*s.vy)
  const speed=clay?5.92:roll?13.6:23
  const land=clay?{pitch:0,roll:0,y:item.h*site.h}:shape(item.parts[0],site)
  const q=pitchOut(item,land,point,{start:s.elapsed+delay,drag:roll?.816:clay?.161:.487,elastic:clay?0:roll?.182:.406,
    vx,vy,vz,clay,brittle:clay,yaw:(rng()-.5)*speed,pitch:(rng()-.5)*speed,roll:(rng()-.5)*speed},near,rng)
  if(clay&&!q.water){
    // A tipped rim reaches the ground before the centre. Re-evaluate
    // the support height using the actual attitude at the first pass.
    const p=point.pitch+q.pitch*q.end.spin,r=point.roll+q.roll*q.end.spin
    const up=cos(p)*cos(r)
    land.y=site.h*(item.h*Math.abs(up)+item.w*Math.sqrt(max(0,1-up*up)))
    const settled=pitchOut(item,land,point,{start:q.start,drag:.161,elastic:0,vx,vy,vz,clay,brittle:true,
      yaw:q.yaw,pitch:q.pitch,roll:q.roll},near,rng)
    return {body:settled,split:settled.water?null:fracture(settled,site,item,rng,near)}
  }
  return {body:q}
}

export function clearParcels(s){
  s.parcels=new Map()
  s.dropped=s.packShards=0
  s.falling=new Set()
}

export function parcelWaves(s,sources,dt){
  if(!(dt>0)||!s.moments?.length||!s.parcels?.size)return
  let count=0
  for(let i=s.moments.length-1;i>=0;i--){
    const e=s.moments[i],age=s.elapsed-e.at
    if(age>.221)break
    if(e.kind!=='plop'||age<0)continue
    const cob=e.material==='cob'
    const amplitude=(cob?.89:1.76)*min(1.2,-e.vy*.156)*(1-smooth(.029,.221,age))
    sources.push({kind:'parcel',x:e.x,z:e.z,side:0,
      width:(cob?.093:.196)+.521*age,amplitude,foam:.122*amplitude})
    if(++count===5)break
  }
}

export function unseat(s,o,actor,force,wing,fell,x,y,z,solids){
  if(!actor?.walker||!actor.lane||!shapes[actor.kind]||!actor.motion)return
  if(wing&&!o.load||!o.load&&!fell||force<(o.load?.192:.648))return
  const cap=burden(actor)
  if(!cap||!Number.isFinite(cap.x+cap.hip+cap.pitch+cap.angle))return
  const old=s.parcels?.get(actor.id)
  const {goods,parts}=shapes[actor.kind]
  const site=basis(cap.angle,actor.width,actor.size)
  const pivot={x:0,y:1.29,z:cap.reach}
  const anchor=new Float64Array(13)
  const level=cap.hip+actor.size*(.394*cos(cap.roll)*cos(cap.pitch)-cap.reach*sin(cap.pitch))
  writePiece(anchor,0,site,pivot,cap.x,level,cap.z,0,cap.pitch,cap.roll)
  const candidates=[]
  for(const g of goods){
    if(g.kind==='ties'||old?.mask&(1<<g.i))continue
    const p=frame(anchor,g,cap.pitch,cap.roll)
    // The uppermost dish has to clear the stack first. A tip of
    // the wing only catches the ears of maize nearest that tip.
    const distance=g.kind==='cob'?hypot(p.x-x,p.y-y,p.z-z):-g.i
    candidates.push({g,p,distance})
  }
  if(!candidates.length)return
  candidates.sort((a,b)=>a.distance-b.distance)
  const direct=!!o.load
  const value=(direct?1:.663)*(.33+.67*force)
  const count=min(candidates.length,max(1,round((wing?.245:direct?force:.521*force)*candidates.length)))
  const near=solids.filter(b=>!b.craft&&!b.actor&&!b.grove&&!b.net&&b.kind!=='leaves'&&b.kind!=='cloth'&&
    b.x0<x+9&&b.x1>x-9&&b.z0<z+9&&b.z1>z-9)
  const rng=random(5963+actor.id*257+17*(old?.mask||0))
  const hit={force,value,s,lateral:(x-cap.x)*site.c-(z-cap.z)*site.s,
    walkX:actor.svx??actor.flowX??0,walkZ:actor.svz??actor.flowZ??0}
  const items=old?old.items.slice():Array(parts.length).fill(null)
  const result={at:s.elapsed,actor:actor.id,kind:actor.kind,mask:old?.mask||0,x:cap.x,z:cap.z,
    items,count,description:description[actor.kind],last:old?.last||0}
  for(const {g,p} of candidates.slice(0,count)){
    const {body,split}=launch(g,p,hit,site,near,rng)
    result.mask|=1<<g.i
    result.last=max(result.last,body.start)
    for(let i=0;i<g.parts.length;i++){
      const fragment=split?.pieces[i]
      items[g.parts[i].i]={body,site,fragment}
    }
    if(split||body.water){
      const {x,z,vx,vy,vz,time}=body.end
      s.falling.add({time:body.start+time,x,y:split?.y??0,z,vx,vy,vz,shards:split?g.parts.length:0,
        actor:actor.id,force,wet:body.water,material:g.kind})
    }
  }
  s.dropped+=count
  s.parcels.set(actor.id,result)
  return result
}

// Two poses per piece share the tail used by loose boat cargo and
// market goods. A bowl uses the very same matrix for all six regions
// until it lands. The GPU blends from the actual walking pose during
// the first few centimetres of travel.
export function sampleParcel(out,j,q,i,time){
  const {parts,goods}=shapes[q.kind]
  const p=parts[i],item=q.items[i]
  out[j+12]=0
  if(!item){
    if(goods[p.group].kind==='ties'&&time>=q.at){
      const bowl=q.kind===6
      const drop=bowl?.063+.031*bits(q.mask):q.mask===7?.266:.117
      out[j+12]=2
      out[j+13]=bowl?1.198:1.216
      out[j+14]=drop*smooth(0,.141,time-q.at)*3.066
    }
    return
  }
  const {body,site,fragment}=item
  if(time<body.start)return
  if(time>body.start+16){out[j+12]=-1;return}
  if(fragment&&time>=fragment.flight.start)posePiece(out,j,fragment.site,fragment.flight,time)
  else posePiece(out,j,site,body,time)
  if(out[j+12]<=0)return
  out[j+13]=smooth(0,.061,time-body.start)
  // Retire settled goods gradually, around their own centre. An empty
  // rack remains empty even after its owner leaves the district.
  const shrink=smooth(14.5,16,time-body.start)
  if(shrink>0)for(let k=j;k<j+12;k+=4){
    out[k+3]+=shrink*dot(out,k,p.x,p.y,p.z)
    out[k]*=1-shrink;out[k+1]*=1-shrink;out[k+2]*=1-shrink
  }
}

function bits(mask){
  let n=0
  while(mask){mask&=mask-1;n++}
  return n
}

export function placeParcels(scene,owner,a,q,time,dt){
  const moving=time-q.last<16
  const reach=moving?hypot(q.x-a.drawX,q.z-a.drawZ)+8.6:0
  const block=scene.fragments(owner,2*q.items.length,reach,a.motion[3])
  if(!block)return
  const {start,values}=block
  for(let i=0;i<q.items.length;i++){
    const j=(start+i*2)*20
    sampleParcel(values,j,q,i,time)
    sampleParcel(values,j+20,q,i,time-dt)
  }
  values[start*20+19]=a.motion[3]
}

// Share a slow gaze between the carrier and the contents while they
// fall. Use the actual item centres so that scrubbing either way lands
// on the same framing, even when the fragments bounce over a step.
const preview=new Float64Array(20)
export function looseCentre(q,time){
  const parts=shapes[q.kind].parts
  let x=0,y=0,z=0,n=0
  for(let i=0;i<parts.length;i++){
    const slot=q.items[i]
    if(!slot||slot.body.start<q.at-.1)continue
    sampleParcel(preview,0,q,i,time)
    if(preview[12]!==1)continue
    const p=parts[i]
    x+=preview[3]+dot(preview,0,p.x,p.y,p.z)
    y+=preview[7]+dot(preview,4,p.x,p.y,p.z)
    z+=preview[11]+dot(preview,8,p.x,p.y,p.z)
    n++
  }
  if(n)return {x:x/n,y:y/n,z:z/n}
}
export function followPack(aim,q,time){
  const age=time-q.at
  const interest=smooth(0,.24,age)*(1-smooth(1.19,2.28,age))
  if(!interest)return
  const centre=looseCentre(q,time)
  if(!centre)return
  const dx=centre.x-aim.x,dz=centre.z-aim.z
  const gain=interest*min(.544,1.217/max(.04,hypot(dx,dz)))
  aim.x+=gain*dx;aim.z+=gain*dz
  aim.y+=max(-.476,min(.342,(centre.y-aim.y)*.476))*interest
}
