// A bounded recording of the actual flight and close contacts. No
// screenshots or GPU readback. The closing frame is kept separately so
// even the input between two samples survives a trip into the replay.
import {V3} from './math.js'
import {clearHulls,updateHulls} from './hulls.js'
import {clearCargo} from './cargo.js'
import {rememberFlight,departure} from './relaunch.js'
import {raceLine} from './race-line.js'

const air=['elapsed','speed','vx','vy','vz','yaw','bank','glide','altitude','slope','dive','skim',
  'strokePower','beats','market','draft','near','tuck','passage','gapLeft','gapRight','wingDip',
  'airspeed','alpha','shear','gust','load','brake','stall','yawRate','phase',
  'impact','brush','brushSide','checkLeft','checkRight','slip','plunge','depth','wet','breach']
const gaze=['turnAway','alarm','attend','gazeRate','nodRate']
const step=['avoidX','avoidZ','awayX','awayZ','flee','reserve','holdUntil','svx','svz','prevX','prevZ']
const crew=['flinch','disturbance','look','pitch',...gaze]
const walker=['drawX','drawZ','drawA','authority','sx','sz','approach','stop','pivot','flowX','flowZ','stoppage','concern','attentionSide','still','watchTurn','audience',...crew,...step]
const pose=['age','down','weight','hold','unseat','heel','answer']
const mix=(a,b,k)=>a+(b-a)*k
const {max,min}=Math
const actorSize=1+walker.length
const stopped=walker.indexOf('stoppage')+1
const samples=576
const point=(p,v,i)=>{v[i]=p.x;v[i+1]=p.y;v[i+2]=p.z}
const place=(p,v,i)=>{p.x=v[i];p.y=v[i+1];p.z=v[i+2]}

function record(row,s,time,eagle,camera,life){
  row.time=time
  row.modern=s.modern;row.sunset=s.sunset;row.pulse=s.pulse
  row.caneScreens=s.caneScreens
  row.raceTime=s.raceTime??s.elapsed
  row.shoals=s.shoals
  row.leaps=s.leaps
  row.fishCatch=s.fishCatch;row.releasedFish=s.releasedFish
  row.downwash=s.downwash
  row.panels=s.panels
  row.taken=s.taken;row.carry=s.carry;row.loose=s.loose;row.petals=s.petals
  for(const key of air)row[key]=s[key]
  rememberFlight(row,s)
  if(row.canFly&&eagle.remember)row.wings=eagle.remember(row.wings)
  row.visible=eagle.root.visible
  const v=row.transforms??=new Float64Array(28)
  point(s.p,v,0)
  point(camera.position,v,3)
  point(camera.rotation,v,6)
  v[9]=camera.fov
  point(eagle.root.position,v,10)
  point(eagle.root.rotation,v,13)
  for(let k=0;k<2;k++){
    point(eagle.talons[k],v,16+3*k)
    point(eagle.vanes?.[k]??eagle.talons[k],v,22+3*k)
  }
  const skin=row.skin??=new Float32Array(eagle.palette.length)
  skin.set(eagle.palette)
  const fleet=row.fleet??=new Float32Array(3*life.boats.length)
  const wrecks=row.wrecks??=[]
  wrecks.length=0
  if(s.wrecks)for(const e of s.wrecks.values())wrecks.push(e)
  const hulls=row.hulls??=[]
  hulls.length=0
  if(s.hulls)for(const b of s.hulls)hulls.push(b.hull)
  const cargo=row.cargo??=[]
  cargo.length=0
  if(s.freight)for(const b of s.freight)cargo.push(b.cargo)
  const parcels=row.parcels??=[]
  parcels.length=0
  if(s.parcels)for(const q of s.parcels.values())parcels.push(q)
  const damage=row.damage??=[]
  damage.length=0
  if(s.damage)for(const impact of s.damage.values())damage.push(impact)
  const close=row.crew??=[]
  close.length=0
  let i=0
  for(const b of life.boats){
    fleet[i++]=b.delay||0
    fleet[i++]=b.moving??1
    fleet[i++]=b.drift||0
    if(absDistance(b,s.p)<26*26||b.response||b.rider?.response){
      if(!b.moored){
        close.push(b.id)
        for(const key of crew)close.push(b[key]||0)
      }
      const p=b.rider
      if(p){
        close.push(p.id)
        for(const key of crew)close.push(p[key]||0)
      }
    }
  }
  // Record only people close enough for the CPU to control the pose.
  // Elsewhere their route is a function of world time.
  const walkers=row.walkers??=new Float32Array(actorSize*20)
  let a=walkers
  i=0
  for(const p of life.near){
    if((p.drawX-s.p.x)**2+(p.drawZ-s.p.z)**2+(p.y-s.p.y)**2>12*12&&!p.response&&!(p.audience>.001))continue
    if(i>=a.length){
      const grow=new Float32Array(a.length*2)
      grow.set(a);row.walkers=a=grow
    }
    a[i++]=p.id
    for(const key of walker)a[i++]=p[key]||0
  }
  row.count=i
  const cast=row.cast??=[]
  cast.length=0
  for(const p of s.responders){
    const q=p.response
    if(q)cast.push({...q,actor:p.id,craft:q.craft?.id,stoppage:p.stoppage||0})
  }
  return row
}
function absDistance(a,b){return (a.x-b.x)**2+(a.z-b.z)**2}

// A steersman ducking at the bow may already be 25 cm lower than a
// standing one. Keep the start of that motion at a practice departure.
// Only copy scalars from the chosen sample. Never bring a fall, spill,
// delayed route or reaction to an earlier impact into the fresh city.
function approach(row,life){
  const avoid=new Set(row.cast.map(p=>p.actor))
  for(const e of row.hulls)avoid.add(e.craft)
  for(const b of life.boats)if(b.rider&&avoid.has(b.id))avoid.add(b.rider.id)
  const people=[]
  function add(buffer,start,keys){
    const id=buffer[start]
    if(avoid.has(id))return
    const pose={}
    for(const key of keys)pose[key]=buffer[++start]
    if(pose.stoppage||pose.audience||pose.concern)return
    if(keys===walker)pose.prepared=true
    people.push({id,pose})
  }
  for(let i=0;i<row.crew.length;i+=crew.length+1)add(row.crew,i,crew)
  for(let i=0;i<row.count;i+=actorSize)add(row.walkers,i,walker)
  return people
}

function setPose(a,b,k,s,eagle,camera,v){
  const era=k<.5?a:b
  s.modern=era.modern;s.sunset=era.sunset;s.pulse=era.pulse
  for(const key of air)s[key]=mix(a[key],b[key],k)
  // Bursts in the next sample have their own subframe start times.
  s.shoals=b.shoals
  s.leaps=b.leaps
  const fishFrame=b.fishCatch?.at>s.elapsed||b.releasedFish?.drop>s.elapsed?a:b
  s.fishCatch=fishFrame.fishCatch;s.releasedFish=fishFrame.releasedFish
  s.downwash=b.downwash
  s.panels=b.panels
  const pass=b.carry&&b.carry.at>s.elapsed?a:b
  s.taken=pass.taken
  s.carry=pass.carry??(b.loose?.at(-1)?.at>s.elapsed?a.carry:null)
  s.loose=b.loose
  s.petals=b.petals
  const delta=b.phase-a.phase
  s.phase=a.phase+k*Math.atan2(Math.sin(delta),Math.cos(delta))
  s.beats=a.beats
  if(k===0)v.set(a.transforms)
  else for(let i=0;i<v.length;i++)v[i]=mix(a.transforms[i],b.transforms[i],k)
  place(s.p,v,0)
  place(camera.position,v,3)
  place(camera.rotation,v,6)
  camera.fov=v[9]
  place(eagle.root.position,v,10)
  place(eagle.root.rotation,v,13)
  eagle.root.visible=a.visible
  for(let j=0;j<2;j++){
    place(eagle.talons[j],v,16+j*3)
    if(eagle.vanes)place(eagle.vanes[j],v,22+j*3)
  }
  const skin=eagle.palette
  if(k===0)skin.set(a.skin)
  else for(let i=0;i<skin.length;i++)skin[i]=mix(a.skin[i],b.skin[i],k)
}

function copy(p){
  const q={...p,response:null}
  if(p.motion)q.motion=p.motion.slice()
  if(p.body)q.body=p.body.slice()
  return q
}

// A second set of moving actors shares the static city, immutable routes
// and rigs. Only actors in the replay district need mutable records.
function population(life){
  const actors=new Array(life.population)
  const boats=life.boats.map(b=>{
    const next=actors[b.id]=copy(b)
    next.wreck=next.hull=next.tilt=next.cargo=null
    next.sweep=b.sweep.slice()
    if(b.log)next.log=b.log.slice()
    if(b.rider){
      next.rider=actors[b.rider.id]=copy(b.rider)
      next.rider.sweep=next.sweep
    }
    return next
  })
  const get=p=>actors[p.id]??=copy(p)
  let position=0
  const marked=new Uint32Array(life.people.length)
  function stage(s,a,b,k){
    position++
    const f=k<.5?a:b
    // Hulls retain the immutable impact, so every replay time can be
    // sampled directly. No drift after repeated backwards seeks.
    const wrecks=s.wrecks??=new Map()
    for(const id of wrecks.keys())actors[id].wreck=null
    wrecks.clear()
    s.lastWreck=null
    for(const e of b.wrecks)if(e.at<=s.elapsed){
      actors[e.craft].wreck=s.lastWreck=e
      wrecks.set(e.craft,e)
    }
    clearHulls(s)
    for(const events of [a.hulls,b.hulls])for(const e of events){
      if(e.at>s.elapsed)continue
      const boat=actors[e.craft]
      boat.hull=e
      s.hulls.add(boat)
    }
    updateHulls(s)
    clearCargo(s)
    const parcels=s.parcels??=new Map()
    parcels.clear()
    for(const entries of [a.parcels,b.parcels])for(const q of entries){
      if(q.at<=s.elapsed)parcels.set(q.actor,q)
    }
    const damage=s.damage??=new Map()
    damage.clear()
    for(const hits of [a.damage,b.damage])for(const hit of hits){
      const shown=hit.at<=s.elapsed?hit:hit.recent?.find(q=>q.at<=s.elapsed)
      if(shown)damage.set(hit.site.id,shown)
    }
    for(const events of [a.cargo,b.cargo])for(const e of events){
      if(e.at>s.elapsed)continue
      const boat=actors[e.craft]
      boat.cargo=e
      s.freight.add(boat)
    }
    for(const p of s.responders)p.response=null
    s.responders.clear()
    for(const q of f.cast){
      if(s.elapsed<q.at)continue
      const p=actors[q.actor]??get(life.people[q.actor])
      const r=p.response={...q,actor:p,craft:actors[q.craft]}
      p.stoppage=q.stoppage
      const other=(f===a?b:a).cast.find(x=>x.actor===q.actor&&x.at===q.at)
      if(other)for(const key of pose)r[key]=mix(q[key],other[key],f===a?k:1-k)
      s.responders.add(p)
    }
    for(let i=0,j=0;i<boats.length;i++,j+=3){
      const boat=boats[i]
      boat.delay=mix(a.fleet[j],b.fleet[j],k)
      boat.moving=mix(a.fleet[j+1],b.fleet[j+1],k)
      boat.drift=mix(a.fleet[j+2],b.fleet[j+2],k)
    }
    for(let i=0;i<f.crew.length;i+=crew.length+1){
      const p=actors[f.crew[i]]
      p.recordTurn=position;p.crewOffset=i;p.crewData=f.crew
    }
    for(let i=0;i<f.count;i+=actorSize){
      const id=f.walkers[i]
      marked[id]=position
      const p=get(life.people[id])
      p.stoppage=f.walkers[i+stopped]
      p.recordAt=i;p.recorded=f.walkers
    }
  }
  function restore(p){
    if(p.recordTurn===position){
      let i=p.crewOffset
      for(const key of crew)p[key]=p.crewData[++i]
      return
    }
    if(marked[p.id]!==position)return
    let i=p.recordAt
    for(const key of walker)p[key]=p.recorded[++i]
  }
  return {get,actors,boats,stage,restore,physical:[],last:-Infinity}
}

export function recording(eagle,camera,life){
  const frames=Array.from({length:samples},()=>({}))
  const saved={},v=new Float64Array(28)
  let source=null,count=0,index=0,until=-Infinity
  const at=i=>frames[(index+samples-count+i)%samples]
  // The active effect queue can turn over well before the flight
  // recorder, especially on a long wall. Retain each event once for
  // the duration of the available flight, including the last frame.
  let sequence=0
  const archive=[]
  function retain(){
    if(!source?.length)return
    let j=source.length
    while(j>0&&source[j-1].id>sequence)j--
    while(j<source.length){
      const e=source[j++]
      archive.push(e)
      sequence=e.id
    }
    if(count){
      const first=at(0).elapsed
      while(archive.length&&archive[0].at<first)archive.shift()
    }
  }
  function capture(s,time){
    if(s.moments!==source){source=s.moments;count=index=sequence=archive.length=0;until=-Infinity}
    if(s.elapsed<until||!s.manual)return
    record(frames[index],s,time,eagle,camera,life)
    until=s.elapsed+1/65
    index=(index+1)%samples
    count=min(samples,count+1)
    retain()
  }
  function open(state,time){
    if(state.moments!==source||count<2||state.elapsed-at(0).elapsed<.25)return null
    record(saved,state,time,eagle,camera,life)
    const first=at(0).elapsed,end=state.elapsed
    const replay=population(life)
    const s={p:new V3(),manual:true,responders:new Set(),moments:[],sequence:0,replay}
    retain()
    const events=archive.slice()
    let last=-Infinity
    function below(t){
      let i=0,h=count
      while(i+1<h){
        const mid=(i+h)>>1
        if(at(mid).elapsed<=t)i=mid
        else h=mid
      }
      return i
    }
    function ready(t){
      if(t>=end&&saved.canFly)return saved
      for(let i=below(t+1e-8);i>=0;i--){
        const row=at(i)
        if(row.canFly)return row
      }
      return null
    }
    function launch(t){
      const row=ready(t)
      if(!row)return null
      const site=departure(row)
      site.approach=approach(row,life)
      return site
    }
    // Read the recorded centre for a prospective replay angle. Looking
    // along a flight must never stage a pose, a spill or a later moment.
    function point(t){
      t=min(end,max(first,t))
      const i=below(t),a=at(i),b=i+1===count?saved:at(i+1)
      const k=(t-a.elapsed)/max(1e-8,b.elapsed-a.elapsed)
      const axis=j=>mix(a.transforms[j],b.transforms[j],k)
      return {x:axis(0),y:axis(1),z:axis(2)}
    }
    // The editor can look at nearby hats and shoulders before choosing
    // a camera. Doing so never stages that frame in the live population.
    function crowd(t){
      const f=t>=end?saved:at(below(t)),seen=[]
      for(let i=0;i<f.count;i+=actorSize){
        const id=f.walkers[i],p=life.people[id]
        if(!p)continue
        const tall=p.kind===0||p.kind===6||p.kind===7
        seen.push({id,x:f.walkers[i+1],z:f.walkers[i+2],
          y:p.y+(p.job>=5?1.18:tall?1.984:1.76)*p.size,r:tall?.47:.361})
      }
      return seen
    }
    function read(t){
      t=min(end,max(first,t))
      const i=below(t),a=at(i),b=i+1===count?saved:at(i+1)
      const k=(t-a.elapsed)/max(1e-8,b.elapsed-a.elapsed)
      setPose(a,b,k,s,eagle,camera,v)
      replay.stage(s,a,b,k)
      s.caneScreens=a.caneScreens
      if(t<last||t-last>.175){
        s.moments=[];s.sequence=0
        replay.last=-Infinity
      }
      for(const e of events)if(e.at<=t&&e.id>s.sequence){
        s.sequence=e.id
        s.moments.push(e)
      }
      last=t
      return mix(a.time,b.time,k)
    }
    function close(){
      // Restore only display fields. The live integrator, input history,
      // population, line, pressure cycle and course clock never moved.
      setPose(saved,saved,0,s,eagle,camera,v)
    }
    function line(){
      const rows=Array.from({length:count},(_,i)=>at(i))
      rows.push(saved)
      return raceLine(rows)
    }
    return {s,first,end,events,read,close,ready,launch,point,line,crowd}
  }
  return {capture,open}
}
