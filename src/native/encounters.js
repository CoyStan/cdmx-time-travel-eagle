// Contact is resolved in the pilot step, before the population is drawn.
// Retain only actors who actually lost their footing. The same envelope
// drives their collision height, route clock and GPU performance.
import {overRail,looseBlade} from './stroke.js'
import {clearHulls,transfer,readHull,updateHulls,hullWaves} from './hulls.js'
import {clearCargo,cargoWaves,jettison} from './cargo.js'
import {clearParcels,unseat,parcelWaves} from './parcels.js'
import {smooth} from './math.js'
const {abs,sin,cos,min,max,hypot,atan2}=Math
const clamp=(x,a=0,b=1)=>min(b,max(a,x))
const angle=(a,b)=>atan2(sin(a-b),cos(a-b))
export const stumble=1,fall=2,sit=3,brace=4,overboard=5,reel=6
const lengths=[0,1.67,3.52,3.24,1.27,4.89,1.82]

export function leave(p){
  p.watchTurn=p.concern=p.attentionSide=p.still=p.audience=0
  p.notice=-1
}

export function clearEncounters(s){
  if(s.lostCraft)for(const b of s.lostCraft)b.wreck=null
  s.wrecks=new Map();s.lostCraft=new Set();s.lastWreck=null
  clearHulls(s)
  clearCargo(s)
  clearParcels(s)
  if(s.involved)for(const person of s.involved){
    leave(person)
    person.response=null
    person.wetAt=undefined
    person.stoppage=0
    person.alarm=0
  }
  s.involved=new Set()
  s.responders=new Set()
  s.moments=[]
  s.sequence=0
  s.touches=0
  s.spills=0
  s.damage=new Map()
  s.broken=s.scattered=s.shards=0
  s.gustBeat=-1;s.shedPetals=0
  s.lastGoods=null
  s.falls=0
  s.lastTouch=null
}

function append(s,kind,x,y,z,extra){
  const event={kind,x,y,z,at:s.elapsed,id:++s.sequence,...extra}
  if(s.moments.length===96)s.moments.shift()
  s.moments.push(event)
  return event
}

// A pitched stack rarely lands in launch order. A plate can reach
// the ground between two pilot steps in a single display frame. Emit
// it before any later contact so replay and particle IDs stay ordered.
function landings(s){
  if(!s.falling?.size)return
  let due
  for(const q of s.falling)if(q.time<=s.elapsed)(due??=[]).push(q)
  if(!due)return
  due.sort((a,b)=>a.time-b.time)
  for(const q of due){
    const {x,y,z,actor,force,shards,time,vx,vy,vz,wet}=q
    s.falling.delete(q)
    if(shards){
      s.packShards+=shards
      s.shards+=shards
      s.broken++
    }
    append(s,wet?'plop':'bowl',x,y,z,{actor,force,shards,at:time,vx,vy,vz,material:q.material})
  }
}

export function moment(s,kind,x,y,z,extra){
  landings(s)
  return append(s,kind,x,y,z,extra)
}

function newResponse(s,person,craft,type,force,side){
  const actor=person
  const x=craft?person.x:person.drawX,z=craft?person.z:person.drawZ
  const a=craft?craft.a:person.drawA
  const rate=type===overboard?1:.89+.22*person.risk
  const response=person.response={type,force,side,rate,at:s.elapsed,age:0,span:lengths[type],
    actor,craft,x,z,a,answer:0,hold:0,down:0,wet:false,heel:0,unseat:0,weight:0}
  if(type===overboard)overRail(response)
  s.involved.add(person)
  s.responders.add(person)
  person.alarm=1
  return response
}

export function touch(s,o,x,y,z,wing=0,solids=[]){
  const {craft}=o
  const person=o.actor||o.passenger||craft
  if(!person)return false
  const speed=hypot(s.vx,s.vy,s.vz)
  const old=person.response
  const glancing=wing!==0
  if(old&&(old.type===overboard||old.type===fall||old.type===sit||glancing||old.age<.5&&old.force>.63))return false
  if(speed<2.7)return false
  const a=craft?craft.a:person.drawA
  const forward=(sin(a)*s.vx+cos(a)*s.vz)/speed
  const across=(cos(a)*s.vx-sin(a)*s.vz)/speed
  const dx=o.x-x,dz=o.z-z
  const side=cos(a)*dx-sin(a)*dz+across*.21
  const sign=abs(side)>.047?Math.sign(side):person.courage<.5?-1:1
  const force=clamp((speed-2.7)/17.5,.12,1)*(glancing?.45:1)
  let type
  if(craft){
    // A glancing feather and a body strike transfer different impulses.
    // An alert seated passenger has a considerably lower centre of mass.
    const threshold=person.riding?.72+.19*person.courage:.47+.18*person.courage
    type=force>threshold?overboard:reel
    if(type===overboard)s.spills++
  }else{
    const busy=person.preparing||person.deal||person.job>=5||person.procession||person.sample>=0
    const seated=person.job>=5
    const vulnerable=!busy&&!person.onStep&&person.size>.8&&!person.lane?.bridge
    const threshold=.58+.25*person.courage-.16*person.approach
    if(vulnerable&&force>=threshold){
      type=forward<-.36||abs(forward)<.42&&person.risk<.45?sit:fall
      s.falls++
    }else type=seated||busy||glancing&&person.courage>.66?brace:stumble
  }
  // A late change of flight path can convert a wing graze into a
  // body strike. Upgrade the same event instead of awarding two hits.
  const previous=old?.glancing&&s.elapsed-old.at<.086&&s.moments.find(e=>e.id===old.noted)
  const loss=!craft&&unseat(s,o,person,force,wing,type===fall||type===sit,x,y,z,solids)
  const q=newResponse(s,person,craft,type,force,sign)
  const kind=['','stumble','kneel','sit','brace','overboard','reel'][type]
  const info={
    actor:person.id,side:sign,wing,speed,force,craft:craft?.id,heading:a,load:!!o.load,
    anchorX:q.x,anchorZ:q.z,floor:person.y||0
  }
  if(loss){
    info.carry=loss.description
    info.dropped=(previous?.dropped||0)+loss.count
  }
  if(previous){
    s.lastTouch=Object.assign(previous,{kind,x,y,z},info)
  }else{
    s.touches++
    s.lastTouch=moment(s,kind,x,y,z,info)
  }
  q.glancing=glancing
  q.noted=s.lastTouch.id
  return true
}

// A wing can start a wobble just before the breast reaches the rail.
// The stronger hit replaces that motion. Contacts on neighbouring
// sections of the same log cannot eject a second copy of the crew.
export function rock(s,boat,x,y,z,vx,vy,vz,closing,wing=0,broken=false){
  if(!boat||closing<.61)return
  const old=boat.hull
  if(!broken&&old&&!old.wash&&(old.flip||s.elapsed-old.at<.238&&(!old.wing||wing)))return
  const q=transfer(boat,x,y,z,vx,vy,vz,closing,wing)
  if(broken){
    q.split=true;q.flip=true;q.period=.659;q.roll=max(1.19,q.roll);q.kick=1
  }
  if(old?.wash){q.waves=old.waves;q.radius=old.radius}
  if(old&&s.elapsed-old.at<.56&&old.force>=q.force&&!q.flip)return
  const e=boat.hull=s.lastHull=moment(s,q.flip?'capsize':'rock',boat.x,y,boat.z,q)
  boat.tilt=readHull(e,s.elapsed)
  s.hulls.add(boat)
  if(q.flip)s.capsizes++
  else s.rocks++
  const spill=jettison(s,boat,e)
  if(spill){
    const {side,force,craft,heading}=q
    moment(s,'spill',x,y,z,{side,force,craft,heading,vx,vy,vz,count:spill.lost,hull:e.id})
  }
  const answer=p=>{
    if(!p||p.response?.type===overboard)return
    if(q.flip){
      const fall=newResponse(s,p,boat,overboard,max(.76,q.force),q.side)
      fall.noted=e.id
      fall.thrown=true
      s.spills++
    }else if(!p.response&&q.force>.078){
      newResponse(s,p,boat,reel,clamp(.89*q.force,.17,.61),q.side)
    }
  }
  if(!boat.moored)answer(boat)
  answer(boat.rider)
  return e
}

// A plucked spray makes the carrier recoil and follow the bird, or a
// paddle miss a stroke and heel the boat. This is a tug, with no body
// strike, dropped passengers, cargo damage or false contact counts.
export function answerSnatch(s,owner,e){
  const {boat,side,force,x,y,z}=e
  const flinch=(p,k)=>{
    if(!p||p.response)return
    p.alarm=1
    if(!Number.isFinite(p.risk))return
    const q=newResponse(s,p,boat?owner:null,boat?reel:brace,force*k,side)
    q.glancing=true;q.noted=e.id;q.snatch=true
  }
  flinch(owner,1)
  if(!boat)return
  flinch(owner.rider,.79)
  if(!owner.hull||owner.hull.wash){
    const kick=transfer(owner,x,y,z,s.vx,3.97,s.vz,2.8,side)
    if(owner.hull?.wash){kick.waves=owner.hull.waves;kick.radius=owner.hull.radius}
    kick.kick=max(.19,kick.kick)
    kick.pitch=clamp(kick.pitch-.065,-.223,.223)
    kick.snatch=true
    owner.hull=moment(s,'tug',owner.x,.23,owner.z,kick)
    owner.tilt=readHull(owner.hull,s.elapsed)
    s.hulls.add(owner)
  }
}

export function advanceResponses(s,dt){
  updateHulls(s)
  landings(s)
  if(!s.responders?.size)return
  for(const p of s.responders){
    const q=p.response
    if(!q){s.responders.delete(p);continue}
    const {type,rate,craft,force,side,span}=q
    if(q.answer)q.answer*=Math.exp(-dt*1.51)
    const old=q.age,a=q.age=(s.elapsed-q.at)*rate
    if(a>=span||a<0){
      p.response=null
      s.responders.delete(p)
      continue
    }
    if(craft){
      const wet=type===overboard
      const inWater=wet?smooth(.06,.56,a)*(1-smooth(3.36,4.49,a)):0
      q.unseat=inWater
      q.heel=side*force*(.19*sin(a*10.7)*Math.exp(-a*2.85)+
        (wet?-.122*smooth(2.9,3.38,a)*(1-smooth(3.59,4.47,a)):0))
      q.down=wet?smooth(.025,.44,a)*(1-smooth(3.87,4.68,a)):.37*force*smooth(0,.25,a)*(1-smooth(.4,1.61,a))
      q.hold=wet?smooth(0,.44,a)*(1-smooth(3.57,4.64,a)):q.snatch?.41*smooth(0,.15,a)*smooth(1.54,.46,a):0
      if(wet&&a>=.422&&!q.wet){
        q.wet=true
        p.wetAt=q.at+.422
        const u=(p.riding?p.along:-1.611)*craft.size
        const v=side*1.17*craft.size
        const x=craft.x+u*sin(craft.a)+v*cos(craft.a)
        const z=craft.z+u*cos(craft.a)-v*sin(craft.a)
        moment(s,'splash',x,.04,z,{side,force,actor:p.id,craft:craft.id,heading:craft.a,size:craft.size})
      }
      if(wet&&old<3.52&&a>=3.52){
        const u=(p.riding?p.along:-1.611)*craft.size,v=side*.65*craft.size
        moment(s,'clamber',craft.x+sin(craft.a)*u+cos(craft.a)*v,.18,craft.z+cos(craft.a)*u-sin(craft.a)*v,
          {actor:p.id,side,force,heading:craft.a})
      }
    }else{
      const fallen=type===fall||type===sit
      q.hold=smooth(0,.18,a)*(1-smooth(span-.79,span-.06,a))*(fallen?1:type===stumble?.66:.33)
      q.down=fallen?smooth(.03,.53,a)*(1-smooth(span-1.46,span-.14,a)):
        force*smooth(0,.21,a)*(1-smooth(.27,span-.12,a))*.38
      if(p.lane)p.stoppage=(p.stoppage||0)+max(0,min(dt,(a-old)/rate))*q.hold
      q.weight=fallen?smooth(0,.071,a)*(1-smooth(span-1.14,span,a)):0
    }
  }
}

// Blend the planted root back to the moving street simulation only
// once the lead foot is under the recovering centre of mass.
export function anchor(p){
  const q=p.response
  if(!q||q.craft)return
  const w=q.weight
  p.drawX+=(q.x-p.drawX)*w;p.drawZ+=(q.z-p.drawZ)*w
  p.drawA+=angle(q.a,p.drawA)*w
  p.flowX*=1-q.hold;p.flowZ*=1-q.hold
  p.authority=max(p.authority,w)
}

// A dropped paddle and the point of entry are shared by the hull and
// both crew members. Buoyancy still integrates the ambient chop.
export function rollDeck(b){
  const a=b.response,r=b.rider?.response
  const p=b.tilt
  if(!a&&!r&&!p)return
  if(b.moored)b.sweep.fill(0,8,11)
  const heel=((a?.heel||0)+(r?.heel||0))*(p?.turn>.1?.16:1)
  b.sweep[8]+=heel+(p?.heel||0)
  b.sweep[9]+=(p?.pitch||0)-heel*.17
  b.sweep[10]+=abs(heel)*.25+(p?.heave||0)
  if(a?.type===overboard)looseBlade(b,a)
}

// Couple the loss of footing, the swimmer's pull and the last shove
// against the gunwale back into the same wave solver used by the claws.
// These sources precede ordinary bow wakes in the bounded contact list.
export function displacedWater(s,sources,dt){
  hullWaves(s,sources,dt)
  cargoWaves(s,sources,dt)
  parcelWaves(s,sources,dt)
  if(!s.responders?.size||dt<=0)return
  for(const p of s.responders){
    const q=p.response
    if(q.type!==overboard)continue
    const {age:a,craft:b,side,force}=q
    if(a<.402||a>4.13)continue
    const k=b.size
    const dx=sin(b.a),dz=cos(b.a)
    const along=(p.riding?p.along:-1.611)*k
    const x=b.x+along*dx,z=b.z+along*dz
    const stroke=a*6.742
    const swim=smooth(.56,1.06,a)*(1-smooth(2.14,3.06,a))
    const radius=side*k*(1.11+.153*swim-.493*smooth(1.86,2.96,a))
    const contact=(u,v,w,amplitude,foam)=>{
      const u0=u-dt*(b.speed||0)*(1-(b.drift||0))
      sources.push({kind:'swimmer',x:x+dx*u+dz*v,z:z+dz*u-dx*v,side:0,
        fromX:x+dx*u0+dz*v,fromZ:z+dz*u0-dx*v,width:w,amplitude,foam})
    }
    const depth=smooth(.397,.468,a)*(1-smooth(.514,.726,a))
    const part=smooth(3.09,3.44,a)*(1-smooth(3.46,3.85,a))
    contact(.01,radius,k*(.257+.142*depth),force*(5.15*depth+part*2.26+.59),depth*.54+.082+.19*part)
    if(swim>.01)for(const hand of [-1,1]){
      const phase=stroke+hand*1.571
      const push=swim*(.5+.5*sin(phase))
      contact(k*(hand*.36+.151*sin(phase)),radius+side*k*(.21*cos(phase)-.107),.179,2.4*push,push*.48)
    }
  }
}
