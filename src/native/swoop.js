// Hold to mark one visible owner. Pursuit drives the same tail, pitch
// and wrist controls as the stick. A catch needs a swept talon on the
// actual offering after the collision solve, even at the slowest frame.
import {intersect} from './clearance.js'
import {sprig} from './sprigs.js'
import {shedPetals} from './flower-skip.js'
import {smooth} from './math.js'
import {award} from './lines.js'
import {moment,answerSnatch} from './encounters.js'

const {hypot,min,max,abs,sin,cos,atan2}=Math
const clamp=(x,a,b)=>min(b,max(a,x))

function point(q){
  const {owner:p,boat}=q
  if(!sprig(p,boat,q))return false
  const speed=(p.speed||0)*(p.moving??1)*(1-(p.drift||0))
  const a=p.a??q.a,w=p.spin||0
  q.vx=boat?sin(a)*speed+w*(q.z-p.z):p.svx??p.flowX??0
  q.vz=boat?cos(a)*speed-w*(q.x-p.x):p.svz??p.flowZ??0
  return true
}

export function resetSwoop(s){
  s.target=s.lastSnatch=s.lastMiss=s.resumeLock=null
  s.swoopSpent=false
  s.prospect=null;s.nextLook=0;s.swoopView=s.swoopSide=s.swoopArc=s.swoopHold=0
  s.snatches=s.swoopTrim=s.reach=s.grip=s.swoopPitch=0
  s.taken=new Map()
  s.carry=null;s.loose=[];s.petals=[]
}

export function swoop(city,ground,spans){
  const cover=[],bridges=[],probe={}
  let first=true,age=0
  function clear(s,q){
    const {x,y,z}=s.p
    const dx=q.x-x,dy=q.y-y,dz=q.z-z
    const radius=.5*max(abs(dx),abs(dz))+.41,vertical=.5*abs(dy)+.186
    ground.cover.query(cover,x+dx*.5,y+dy*.5,z+dz*.5,radius,vertical,vertical)
    spans.query(bridges,x+dx*.5,y+dy*.5,z+dz*.5,radius,vertical,vertical)
    cover.push(...bridges)
    for(const o of cover){
      if(o.kind==='cloth'||o.kind==='leaves')continue
      probe.at=1
      if(intersect(probe,o,x,y,z,dx,dy,dz,.078)&&!probe.interior&&probe.at<.994)return false
    }
    return true
  }
  function select(s){
    const {p}=s,speed=max(8,s.speed),fx=-sin(s.yaw),fz=-cos(s.yaw)
    const range=min(44,speed*1.77+7)
    let best=Infinity,choice
    for(const boat of [true,false]){
      const group=boat?city.boats:city.sighted??city.nearby
      if(!group)continue
      for(const owner of group){
        if(owner.wreck)continue
        if(abs(owner.x-p.x)>range+3||abs(owner.z-p.z)>range+3||owner.id==null||
          owner.response||!boat&&s.parcels?.has(owner.id)||s.taken.has(owner.id))continue
        const q={owner,boat,id:owner.id}
        if(!point(q))continue
        const dx=q.x-p.x,dz=q.z-p.z,h=q.y+.339-p.y
        const f=dx*fx+dz*fz,lateral=dz*fx-dx*fz
        if(f<2.3||f>range||abs(lateral)>min(10,f*.34+.72)||abs(h)>min(15,1.26+f*.45))continue
        const eta=f/max(4,speed-q.vx*fx-q.vz*fz)
        // Avoid marking a bow directly below the chest on a high
        // approach. Leave time for the dive and a loaded recovery.
        if(-h>.76+max(0,-s.vy)*min(eta,.773)+4.5*eta*eta)continue
        const miss=lateral+eta*(q.vz*fx-q.vx*fz)
        // The marked owner must be within a bank of the current line.
        // Choosing a new target needs a fresh hold after the first pass.
        if(abs(miss)>.72+min(.38*f,9*eta*eta))continue
        const score=(abs(lateral)*.61+abs(miss)*.39+.128*abs(h))/(f+1)+.0047*f+.2*max(0,.43-eta)
        if(score>=best||!clear(s,q))continue
        choice=q;best=score
        q.at=s.elapsed;q.start=f;q.height=p.y;q.foot=miss>0?1:0
        q.contacts=s.hitCount+s.wingHits+s.touches
      }
    }
    return choice
  }
  // The player may still be holding Snatch when resuming a frame
  // inside the last talon length. Only the same offering, still
  // attached to a visible owner in the fresh city, may continue it.
  function reacquire(s,prior){
    const group=prior.boat?city.boats:city.sighted??city.nearby
    const owner=group?.find(p=>p.id===prior.id)
    if(!owner||owner.response||s.taken.has(prior.id))return null
    const q={...prior,owner}
    if(!point(q)||hypot(q.x-prior.x,q.y-prior.y,q.z-prior.z)>1.24)return null
    return q
  }
  function gather(){first=true;age=0}
  function miss(s,why){
    const q=s.target
    if(q){
      s.lastMiss={at:s.elapsed,why,boat:q.boat,id:q.id,near:q.near,height:q.high,side:q.side}
      s.swoopSpent=true
    }
    s.target=null
    s.swoopTrim=0
  }
  function aim(s,input,dt){
    const t=s.elapsed
    s.swoopTrim=s.swoopPitch=0
    const held=input.snatch,prior=s.resumeLock
    s.resumeLock=null
    if(!held||s.waterRun||s.entryPitch||input.plunge||input.brake||s.impact>.15||s.windowPass||s.resting||s.speed<7.4){
      miss(s,held?'interrupted':'released')
      if(!held)s.swoopSpent=false
    }else if(first&&!s.swoopSpent){
      if(!s.target)s.target=(prior&&reacquire(s,prior))||select(s)||null
      const q=s.target
      if(q){
        if(!point(q)||!q.boat&&s.parcels?.has(q.id)||q.owner.response||s.hitCount+s.wingHits+s.touches!==q.contacts)miss(s,'contact')
        else if(!clear(s,q))miss(s,'hidden')
      }
    }
    // A passing boat can flicker over the tuck cue for the only moment
    // the player has to react. A deliberate snatch above still takes it.
    if(held||s.carry||!s.manual||s.waterRun||s.windowHint||s.windowPass||s.wall||s.impact>.21||s.speed<10||
      s.p.y>12||input.brake||input.plunge||input.tuck||s.focusTurn>.2){
      s.prospect=null
    }else if(first&&t>=s.nextLook){
      s.nextLook=t+.107
      const p=select(s)
      s.prospect=p&&p.start>5&&p.start<32&&p.start/s.speed>.41?p:null
    }
    first=false
    const q=s.target
    const since=s.lastSnatch?t-s.lastSnatch.at:9
    s.grip=s.carry?smooth(0,.095,since)*smooth(2.4,2.19,since):0
    // Move sideways on the existing collision-tested boom. The mark
    // should stay visible beside the approaching wing. Hold that side
    // across the transfer while the owner recoils, then ease back.
    // The hold ends at the same force sample on both absolute and
    // rebased replay clocks (24 ticks at 120 Hz).
    const watch=q?smooth(1.64,.382,q.eta??1.61):since<.2-1e-8?1:0
    if(q&&s.swoopView<.04)s.swoopSide=q.foot?1:-1
    s.swoopView+=-Math.expm1(-(watch>s.swoopView?6.2:4.68)*dt)*(watch-s.swoopView)
    if(s.swoopView<.0001)s.swoopView=0
    let reach=s.carry?1-.46*s.grip:0
    if(q){
      const fx=-sin(s.track),fz=-cos(s.track)
      const v=max(4,s.manual?hypot(s.vx,s.vz):s.speed)
      const x=q.x+age*q.vx-s.p.x,z=q.z+age*q.vz-s.p.z
      const closing=max(3,v-q.vx*fx-q.vz*fz)
      const eta=q.eta=(x*fx+z*fz+.074)/closing
      const error=q.error=(x+q.vx*eta)*-fz+(z+q.vz*eta)*fx
      q.range=hypot(x,z)
      if(eta<-.052||abs(error)>1.3+.53*q.range||t-q.at>3.87)miss(s,'passed')
      else{
        const authority=smooth(.48,.042,abs(input.steer||0))
        const foot=q.foot?.109:-.109
        const nav=clamp((error-foot)*.153/max(.015,eta*eta),-.788,.788)
        s.swoopTrim=-nav*authority*smooth(.067,.21,eta)
        // Drive the near foot through the top of the cluster on a
        // boat. Aiming at the binding itself leaves the breast low
        // when the rower passes underneath after the grab.
        const y=q.y+(q.boat?.36:.275)
        const slope=(y-s.p.y)/max(.121,.50*eta)
        s.swoopPitch=atan2(clamp(slope-.39*s.vy,-v*.79,v*.66),v)
        q.aim=y
        reach=max(reach,smooth(.52,.173,eta))
      }
    }
    s.reach+=-Math.expm1(-(reach>s.reach?26:13)*dt)*(reach-s.reach)
    if(s.reach<.0001)s.reach=0
    // Keep the owner in the trailing part of the chase shot while
    // the foot crosses the tie. Going the same way as a boat can put
    // the rower behind us before contact, so lag the camera farther.
    // Steering, a miss and a tight passage all release the view.
    if(s.swoopView||s.swoopHold||s.swoopArc){
      const crossing=q?.eta??-since
      const course=q?.a??s.lastSnatch?.heading??s.track
      const following=(q||s.lastSnatch)?.boat?-cos(course-s.track):.32
      const free=smooth(.79,.128,abs(input.steer||0))*smooth(.28,.06,s.impact||0)
      const arc=free*smooth(.723,.128,crossing)*smooth(-.536,-.036,crossing)
      const hang=free*smooth(.262,-.243,crossing)*smooth(-.639,-.266,crossing)
        *(.612+.388*following)*smooth(7.4,18,s.speed)
      s.swoopArc+=-Math.expm1(-23*dt)*(arc-s.swoopArc)
      s.swoopHold+=-Math.expm1(-21*dt)*(hang-s.swoopHold)
      if(s.swoopArc<.0001)s.swoopArc=0
      if(s.swoopHold<.0001)s.swoopHold=0
    }
    age+=dt
  }
  function seize(s,q,index,d,x,y,z){
    const {boat,owner,id}=q
    const side=(s.vx*cos(q.a)-s.vz*sin(q.a))>0?1:-1
    const extra={actor:id,craft:boat?id:undefined,boat,x,y,z,from:q.at,foot:index,size:q.size,side,heading:q.a,course:s.yaw,
      vx:s.vx,vy:s.vy,vz:s.vz,anchorX:boat?owner.x:owner.drawX??owner.x,anchorZ:boat?owner.z:owner.drawZ??owner.z,
      floor:owner.y||0,flowX:q.vx,flowZ:q.vz,
      force:clamp(s.speed/34,.27,.83),distance:q.start,drop:q.height-y,gap:d}
    const scored=award(s,'snatch',boat?'Boat snatch':'Market snatch',boat?325:370,'snatch'+id,extra)
    const e=scored?s.moments.at(-1):moment(s,'snatch',x,y,z,extra)
    s.lastSnatch=s.carry=e;s.snatches++
    // Persistent map. Recording frames can share this until the next
    // transfer, including a backwards seek across the instant of release.
    s.taken=new Map(s.taken).set(id,e)
    if(city.onSnatch)city.onSnatch(owner,e,s)
    else answerSnatch(s,owner,e)
    s.target=null;s.swoopSpent=true;s.swoopTrim=0
  }
  function feet(s,eagle,dt){
    const q=s.target
    if(!dt)return
    if(s.carry){
      const e=s.carry,age=s.elapsed-e.at
      if(age>=2.32||s.waterRun||s.impact>.14||q&&q.eta<.376){
        const {x,y,z}=eagle.talons[e.foot]
        const drop={x,y,z,at:s.elapsed,size:e.size,vx:s.vx,vy:s.vy,vz:s.vz,seed:e.id}
        s.loose=[...s.loose.filter(a=>a.at>s.elapsed-1.83),drop]
        s.carry=null
      }else shedPetals(s,e,eagle.talons[e.foot])
    }
    if(!q)return
    if(s.hitCount+s.wingHits+s.touches!==q.contacts)return miss(s,'contact')
    const x=q.x+age*q.vx,y=q.y,z=q.z+age*q.vz
    for(let k=0;k<2;k++){
      const foot=eagle.talons[k]
      // The tie is below the heads. Sweep through the solid centre of
      // the rosette (.23 m wide radius) with a toe pad on either side.
      // The empty air alongside the narrower binding is not a catch.
      const u=foot.x-x,v=foot.y-y-.105*q.size,w=foot.z-z
      const key=k?'right':'left'
      const prior=q[key]??={u,v,w}
      const du=u-prior.u,dv=v-prior.v,dw=w-prior.w
      const a=clamp((u*du+v*dv+w*dw)/max(1e-10,du*du+dv*dv+dw*dw),0,1)
      const dx=u-a*du,dy=v-a*dv,dz=w-a*dw
      const d=hypot(dx,dy,dz)
      if(d<(q.near??Infinity)){q.near=d;q.high=dy;q.side=hypot(dx,dz)}
      prior.u=u;prior.v=v;prior.w=w
      if(d<.208*q.size+.032&&abs(dy)<.172*q.size+.031&&s.reach>.52&&s.p.y>y+.08&&s.speed>9.6){
        return seize(s,q,k,d,x-q.vx*a*dt,y,z-q.vz*a*dt)
      }
    }
  }
  return {gather,aim,feet}
}
