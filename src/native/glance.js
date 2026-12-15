// A held look uses another lens on the same live instant. The chase
// keeps following the bird while the player looks away. Keep its origin
// for traffic and contacts and restore it exactly before the next input.
import {V3,smooth} from './math.js'
import {followPack} from './parcels.js'
import {gustAim} from './gust-view.js'
import {addCrossings,cover,intersect,traffic} from './clearance.js'

const {sin,cos,hypot,atan2,min,max,abs,PI}=Math
const clamp=(v,lo,hi)=>min(hi,max(lo,v))
const blend=(a,b,k,dt)=>a+(b-a)*-Math.expm1(-k*dt)
const arc=(a,b)=>atan2(sin(b-a),cos(b-a))
const sideAngles=[1.11,1.43,.82,1.78,.53,2.09,2.49]
const steps=[.77,1.08,.4,1.43,.12,-.3,-.77,-1.22,-1.62,1.94,-2.07,2.43,-2.74,PI]
const shoulder=[[0,.34],[0,.51],[0,.72],[.32,.42],[-.32,.42],[.62,.41],[-.62,.41],[0,.99],[0,1.21]]

// Hold a subject once. In a busy lane a second passer-by can react
// just a few frames later and should not pull the camera across town.
function recent(s){
  const e=(s.lastSnatch?.at??-1)>(s.lastTouch?.at??-1)?s.lastSnatch:s.lastTouch
  if(!e||s.elapsed-e.at>1.68)return
  for(const p of s.responders){
    if(p.id===e.actor&&p.response?.noted===e.id)return p
  }
}

// Let a glance linger on what just moved. A second bunch of flowers
// falling from the broken pot belongs to the same short action.
function impact(s){
  const last=max(s.lastTouch?.at??-Infinity,s.lastSnatch?.at??-Infinity),q=s.lastHull
  if(q&&q.at>=last&&s.elapsed-q.at<(q.flip?2.74:1.45)){
    for(const b of s.hulls)if(b.hull===q)return {event:q,boat:b}
  }
  let best
  if(s.lastGoods&&s.elapsed-s.lastGoods.at<1.34&&s.lastGoods.at>=last){
    const latest=s.lastGoods
    for(let i=s.moments.length-1;i>=0;i--){
      const e=s.moments[i]
      if(e.at<latest.at-.238)break
      if(e.site!==latest.site)continue
      if(!best||(e.shards||0)>(best.shards||0)||e.kind===best.kind&&e.force>best.force)best=e
    }
  }
  if(best)return {event:best}
}

export function glance({camera,eagle,city,pilot,ground,life,view}){
  const {world}=pilot
  const position=new V3(),rotation=new V3(),aim=new V3()
  const walls=[],spans=[],hit={}
  let crossings
  let visible,fov,mode='',held=false,person,incident,when,hand,theta,phi,arm
  function set(next){
    if(next!==mode)view.resetHistory()
    mode=next
  }
  function release(){
    held=false
    person=incident=null
    set('')
  }
  function restore(){
    if(!mode)return
    camera.position.copy(position)
    camera.rotation.copy(rotation)
    camera.fov=fov
    eagle.root.visible=visible
  }

  // A short forward boom lets the wings and the wake share the shot.
  // Use the same clearance volume as the chase, even under a span.
  function rear(s,dt,enter){
    const {p,yaw,glide}=s
    const length=4.06*max(1,1.48/camera.aspect)
    const pitch=clamp(.22+.71*glide,asinFloor(p.y,length),1.05)
    const want=yaw+PI
    let best=-Infinity,turn=want,tilt=pitch
    function room(h,a){
      const d=length*cos(a)
      return world.ray(p,sin(h)*d,sin(a)*length,cos(h)*d,.16)
    }
    for(const [h,v] of shoulder){
      const a=clamp(pitch+v-.34,-.88,1.272)
      const f=room(want+h,a),value=f-hypot(h,v-.34)*.266
      if(value>best){best=value;turn=want+h;tilt=a}
      if(best>.998)break
    }
    if(enter){theta=turn;phi=tilt;arm=1}
    else{
      theta+=arc(theta,turn)*-Math.expm1(-18*dt)
      phi=blend(phi,tilt,16,dt)
    }
    const cap=room(theta,phi)
    arm=min(cap,blend(arm,cap,6,dt))
    const d=arm*length
    const x=d*sin(theta)*cos(phi),y=d*sin(phi),z=d*cos(theta)*cos(phi)
    camera.position.set(p.x+x,p.y+y,p.z+z)
    camera.rotation.set(.098-phi,theta,-.11*s.bank)
    camera.fov=54+min(12,max(0,(s.speed-18)*.48))+max(0,1.35-camera.aspect)*14
    eagle.root.visible=d>1.02
  }
  function asinFloor(y,d){
    return Math.asin(clamp((.39-y)/d,-.935,.986))
  }

  function gather(p){
    ground.cover.query(walls,p.x,p.y,p.z,7)
    if(!crossings){crossings=cover();addCrossings(crossings,city)}
    crossings.query(spans,p.x,p.y,p.z,7)
    walls.push(...spans)
    if(p.y<3.5)traffic(walls,p,city,0,7,false)
  }
  function space(angle,rise,radius,b){
    const x=sin(angle)*radius,z=cos(angle)*radius
    let clear=1
    for(const o of walls){
      if(b&&o.craft===b||o.kind==='leaves')continue
      hit.at=clear
      if(intersect(hit,o,aim.x,aim.y,aim.z,x,rise,z,.178,.178)&&!hit.interior)clear=hit.at
    }
    return clear
  }
  // Look down the lane through the entire fall. A passing porter can
  // have more than half a metre of clearance at the first instant, yet
  // step right through the lens before the subject's hands touch ground.
  function crowd(angle,rise,radius){
    const x=sin(angle),z=cos(angle)
    let cost=0
    for(const a of life.near){
      if(a===person)continue
      const u=a.drawX-aim.x,v=a.drawZ-aim.z
      if(abs(u)>8.1||abs(v)>8.1)continue
      const load=a.kind===0||a.kind===6||a.kind===7
      const high=a.y+(a.job>=5?1.14:load?1.91:1.73)*a.size
      const size=load?.57:.472
      const along=u*x+v*z,lateral=u*z-v*x
      const dx=a.flowX||0,dz=a.flowZ||0
      const march=dx*x+dz*z,pass=dx*z-dz*x
      let risk=0
      for(const future of [0,.28,.61,.96,1.38,1.86,2.37,2.86]){
        const d=along+march*future,side=abs(lateral+pass*future)
        if(d<.133||d>radius+.56||side>size+.42)continue
        const h=aim.y+min(1,d/radius)*rise
        const close=smooth(size+.41,size-.054,side)
        const hit=close*smooth(-.29,.12,high-h)
        risk=max(risk,hit*(1+smooth(radius-1.25,radius-.28,d))*(1.-.167*future))
      }
      cost+=risk
    }
    return cost
  }
  function watch(s,dt,enter){
    const p=person,q=p.response,b=q.craft
    const age=(s.elapsed-q.at)*q.rate
    const parcel=!b&&s.parcels?.get(p.id)
    const falling=parcel&&parcel.at>=q.at-.096
    const low=q.down
    if(b){
      const a=b.angle??b.a
      const u=(p.riding?p.along:-1.611)*b.size
      const v=(p.riding?p.across:0)*b.size+hand*b.size*(.165+.64*q.unseat)
      const y=((p.riding?.88:1.05)*(1-low)+.414*low)*b.size
      aim.set(b.x+sin(a)*u+cos(a)*v,y,b.z+cos(a)*u-sin(a)*v)
    }else{
      const y=(p.job>=5?.776:1.058)-low*.48
      aim.set(p.drawX,p.y+p.size*y,p.drawZ)
      if(falling)followPack(aim,parcel,s.elapsed)
    }
    const lift=b?.474+.412*low:(falling?.958:.46)+.555*low
    const radius=(b?3.78:falling?3.76:3.33)*max(1,1.197/camera.aspect)
    gather(aim)
    if(enter){
      let high=-Infinity
      for(const a of b?sideAngles:steps)for(const up of [0,.91,1.63]){
        const angle=q.a+a*hand
        const free=space(angle,lift+up,radius,b)
        const value=free-.104*abs(a-(b?1.11:falling?2.07:.77))-.12*up-.65*crowd(angle,lift+up,radius)
        if(value>high){theta=angle;phi=up;arm=free;high=value}
      }
    }
    const angle=theta+hand*.161*smooth(.124,3.51,age)
    const up=lift+phi
    const free=space(angle,up,radius,b)
    arm=min(free,blend(arm,free,5.7,dt))
    if(arm*radius<1.34)return false
    const reach=radius*arm
    camera.position.set(aim.x+sin(angle)*reach,aim.y+up*arm,aim.z+cos(angle)*reach)
    camera.lookAt(aim)
    camera.fov=(b?38.5:39)+max(0,1.38-camera.aspect)*12+clamp(1-arm,0,.6)*38
    eagle.root.visible=true
    return true
  }
  function aftermath(s,dt,enter){
    const {event:e,boat:b}=incident
    const age=s.elapsed-e.at
    const flip=b&&e.flip
    const loose=gustAim(e,incident,s)
    if(b){
      aim.set(b.x,.563+.16*smooth(2.9,3.84,age),b.z)
    }else if(loose){
      aim.set(e.x,e.y+.089,e.z)
    }else{
      const drop=e.count?smooth(.127,.736,age):0
      aim.set(e.x+.023*e.vx*drop,e.y+.063-.251*drop,e.z+.023*e.vz*drop)
    }
    const radius=(b?flip?5.96:5.21:loose?2.431:3.55)*max(1,1.27/camera.aspect)
    const above=flip?1.338+1.19*smooth(.081,.49,age)*(1-smooth(.58,1.69,age)):b?1.347:.568
    gather(aim)
    if(enter){
      const base=b?b.a:atan2(-e.vx,-e.vz)
      let best=-Infinity
      for(const sign of [1,-1])for(const offset of sideAngles)for(const up of [0,.495,1.07,-.277]){
        const h=base+sign*offset
        const reach=space(h,above+up,radius,b)
        const score=reach-.137*abs(offset-1.43)-.17*abs(up)-.52*crowd(h,above+up,radius)
        if(score>best){best=score;hand=sign;theta=h;phi=up;arm=reach}
      }
    }
    const h=theta+hand*(b?.427:.22)*smooth(.097,b?3.2:2.3,age)
    const cap=space(h,above+phi,radius,b)
    arm=min(cap,blend(arm,cap,6.47,dt))
    if(arm*radius<(b?2.1:1.39))return false
    camera.position.set(aim.x+sin(h)*arm*radius,aim.y+(above+phi)*arm,aim.z+cos(h)*arm*radius)
    camera.lookAt(loose||aim)
    camera.fov=(b?47.81:loose?42.7:49.44)+max(0,1.38-camera.aspect)*11+clamp(1-arm,0,.58)*32
    eagle.root.visible=true
    return true
  }
  function apply(s,dt,key,steering){
    if(!key){release();return}
    const first=!held
    held=true
    if(!first&&!mode)return
    if(!person&&!incident&&!steering){
      incident=impact(s)
      if(incident)when=incident.event.at
      else person=recent(s)
      if(person){when=person.response.at;hand=person.response.side||1}
    }
    if(person||incident){
      // Give the pilot the view back on a correction or a looming wall.
      // Re-engagement takes another press, even if more people react.
      const reach=.396
      const danger=world.ray(s.p,s.vx*reach,max(0,s.vy)*reach,s.vz*reach,.202)
      const ended=person?!person.response||person.response.at!==when:
        incident.boat?incident.boat.hull!==incident.event:s.elapsed-when>2.63
      if(ended||steering||s.lastHit?.at>when||s.waterRun||
          danger<.89||s.p.distanceTo(aim)>148&&mode==='watch'){
        person=incident=null;set('');return
      }
    }
    position.copy(camera.position);rotation.copy(camera.rotation)
    fov=camera.fov;visible=eagle.root.visible
    if(person||incident){
      const clear=person?watch(s,dt,mode!=='watch'):aftermath(s,dt,mode!=='watch')
      if(!clear){incident=person=null;set('');return}
      set('watch')
    }else{
      rear(s,dt,mode!=='rear')
      set('rear')
    }
    return position
  }
  return {apply,restore,release,get mode(){return mode}}
}
