// Beyond a skim. The last air step, the passage under the surface and
// the first spreading stroke all use the same swept body and velocity.
// The bird spends speed to steer. The exit kick does finite muscle work.
import {smooth} from './math.js'
import {intersect} from './clearance.js'
import {moment} from './encounters.js'
import {reboundStroke} from './impacts.js'

const {abs,min,max,hypot,cos,sin,atan2,sqrt}=Math
const clamp=(x,a=0,b=1)=>min(b,max(a,x))
const decay=(a,b,k,t)=>a+(b-a)*(-Math.expm1(-k*t))
const gravity=9.81
const entry=.236
export const bed=-3.27

// One timing window for the flight guide, the small in-flight prompt
// and the downstroke. Force is still resolved on the next physics step.
export const levelStroke=s=>s.depth>.78&&s.vy>=-4.8
export function breachCue(s){
  const q=s.waterRun
  return !!(q&&s.depth>.31&&!q.boost&&(!q.release||s.elapsed-q.release<.233))
}

export function resetPlunge(s){
  Object.assign(s,{plunge:0,depth:0,wet:0,breach:0,entryPitch:0,
    waterRun:null,diveHeld:false,diveLock:false,diveReady:0,strokeAt:-10,waitCraft:null,
    lastPlunge:null,lastBreach:null,underLength:0,deepest:0,skipped:0})
}

// Beat is an edge, independent of repeat and of held power. A tap
// just before release is buffered through the bottom of the arc.
export function kick(s){
  if(!s.waterRun)return false
  s.strokeAt=s.elapsed
  if(reboundStroke(s))s.waterRun.recover=true
  return true
}

const hit={}
// Can the breast enter cleanly? The inside faces of the canal and
// foundations reach the bed. Decks and passing loads leave water below.
function shore(s,list,lead){
  const {p,vx,vz}=s
  let left=lead
  for(const o of list){
    if(o.craft||o.actor||o.lo>-.72||o.hi<-.14||o.kind==='cloth'||o.kind==='leaves')continue
    hit.at=1.001
    if(intersect(hit,o,p.x,-.57,p.z,vx*left,0,vz*left,.475,.21))left*=max(0,hit.at)
  }
  return left
}

// The water directly ahead may end at a wall while the pilot is
// already wrapping around a bow. Sweep short chords of the committed
// turn. Pad each one by the arc's departure from the chord, and keep
// all ordinary body and wing collisions active through the whole bend.
export function wetArc(s,list,rate,lead=.674){
  if(abs(rate)<.74)return shore(s,list,lead)
  const steps=max(3,Math.ceil(abs(rate)*lead/.478))
  const dt=lead/steps,angle=rate*dt,c=cos(angle),b=sin(angle)
  let x=s.p.x,z=s.p.z,u=s.vx,v=s.vz
  const spread=.491+hypot(u,v)/abs(rate)*(1-cos(angle*.5))
  for(let i=0;i<steps;i++){
    const dx=(u*b+v*(1-c))/rate,dz=(v*b-u*(1-c))/rate
    hit.at=1.001
    for(const o of list){
      if(o.craft||o.actor||o.lo>-.72||o.hi<-.14||o.kind==='cloth'||o.kind==='leaves')continue
      intersect(hit,o,x,-.57,z,dx,0,dz,spread,.21)
    }
    if(hit.at<=1)return (i+hit.at)*dt
    x+=dx;z+=dz
    const vx=u*c+v*b
    v=v*c-u*b;u=vx
  }
  return lead
}

function above(s,list,dt){
  const {p,vx,vz}=s
  let time=.443
  const q=s.waterRun
  for(const o of list){
    if(o.kind!=='boat'||o.yielding)continue
    hit.at=1.001
    // Reserve the opening wrist, not just the breast. A crossing bow
    // can clear the head but still occupy the first spreading stroke.
    if(!intersect(hit,o,p.x,0,p.z,vx*time,0,vz*time,.894,.24,time/max(.001,dt)))continue
    time*=max(0,hit.at)
    if(hit.at<.001&&p.y<o.lo-.226){
      // Keep the line until the tail clears the stern. A pass counts
      // only directly beneath the occupied keel, away from its edge.
      const x=p.x-o.x,z=p.z-o.z
      if(abs(x*o.c-z*o.s)<o.w+.05&&abs(x*o.s+z*o.c)<o.d+.05){
        q.keel=o.craft.id
        if(!q.keels.includes(q.keel))q.keels.push(q.keel)
        q.lastKeel=s.elapsed
        if(!q.crossed)q.crossed=o.craft
      }
    }
  }
  return time
}

// After catching a submerged lip, feel for the surface again.
// Multiple overlapping treads can share the same underside. While
// still below them the lifting stroke should travel along the stone.
function belowSteps(s,list){
  const {p}=s
  for(const o of list){
    if(o.craft||o.actor||o.yielding||o.kind==='cloth'||o.kind==='leaves'||
       o.lo>entry+.219||o.lo<p.y+.139||o.lo<-.91)continue
    const x=p.x-o.x,z=p.z-o.z
    if(abs(x*o.c-z*o.s)<o.w+.417&&abs(x*o.s+z*o.c)<o.d+.417)return true
  }
  return false
}

function pulse(s,kind,force,extra={}){
  const {vx,vy,vz,p}=s
  return moment(s,kind,p.x,0,p.z,{force,vx,vy,vz,side:Math.sign(s.bank),speed:hypot(vx,vy,vz),...extra})
}

// Called before lift is computed. Holding F over dry land follows the
// ordinary low line. It never disables the actual masonry or boat sweeps.
export function prepare(s,t,input,floor,list,boats=[]){
  const active=!!input.plunge
  if(!active)s.diveLock=false
  else if(!s.diveHeld)s.diveReady=s.elapsed+.303
  s.diveHeld=active
  s.entryPitch=0
  s.wet=max(0,s.wet-t*(.064+.042*smooth(13,34,s.speed)))
  s.breach=max(0,s.breach-t*1.62)
  if(s.waterRun)return
  const press=(active||s.elapsed<s.diveReady)&&!s.diveLock&&s.breach<.36
  const {p}=s
  // A late plunge can meet the hull. F is the pilot's decision.
  s.waitCraft=null
  if(press&&floor===0&&p.y<10.8&&s.speed>8.4&&s.vy<3.1&&!(input.vertical>.19)&&!input.brake){
    const eta=clamp((p.y+.5)/max(7.1,-s.vy+2.1),0,.47)
    if(shore(s,list,.85)>.286+eta){
      s.entryPitch=-(.49+.46*smooth(.5,8.1,p.y))
      s.firstDive=false
    }
  }
  s.plunge=decay(s.plunge,s.entryPitch?1:0,s.entryPitch?12.4:5.51,t)
  if(s.plunge<.0002)s.plunge=0
}

// Called on the air side of the ordinary skim stop. The short transition
// through the first wave preserves the incoming angle and kinetic energy.
export function immerse(s){
  if(s.waterRun||!s.entryPitch||s.vy>=0)return
  const speed=hypot(s.vx,s.vy,s.vz)
  const depth=clamp(.88+.043*speed+.068*abs(s.vy),1.39,2.92)
  s.waterRun={at:s.elapsed,depth,speed,release:0,boost:0,emerge:0,rollUntil:-1,carve:0,turn:0,pathAngle:0,
    inbound:atan2(-s.vx,-s.vz),
    lastKeel:-10,keel:null,keels:[],crossed:null,deepest:0,length:0,hit:s.hitCount,wing:s.wingHits}
  s.pop=s.clearTo=s.snap=s.pivot=0
  s.autoBeat=0;s.pending=0;s.beating=false;s.rowing=false;s.rebound=0
  s.pressure=s.strokePower=s.cycle=s.phase=s.cadence=0
  s.skim=s.skimLength=s.wingDip=0
  s.waterDrive=null;s.skipTap=false;s.skipUntil=s.skipGuard=s.skipLead=0
  s.vault=s.timedCraft=null
  s.boatLine=false;s.boatETA=Infinity
  s.gapLeft=s.gapRight=9
  s.braceUntil=s.settleUntil=s.tailUntil=s.powerUntil=s.committed=0
  s.diveReady=0
  s.lastPlunge=null
}

// Rotate the path around the bank and pitch axes with finite rates. A
// time-centred gravity kick preserves the same energy accounting as air.
// The lift of water against the chest turns the bird up when released.
// A moving keel delays the turn, without moving the eagle out of its way.
export function swim(s,t,input,list,dt){
  const q=s.waterRun,{p}=s
  s.elapsed+=t
  const age=s.elapsed-q.at
  const x=s.vx,y=s.vy,z=s.vz
  const h=hypot(x,z),half=.5*t
  const v=hypot(h,y-gravity*half)
  const held=input.plunge&&!(input.vertical>.19)&&!input.brake
  const steer=clamp(-(input.steer||0),-1,1)
  // At full bank the spread upper hand can take the load. With the
  // wrists tucked a dive runs straighter and sheds less momentum.
  let lean=held&&!q.release&&!input.tuck?smooth(.681,.983,abs(steer))*
    smooth(.19,.873,-p.y)*smooth(.04,.176,age):0
  const normal=clamp(32/max(5,v),1.01,2.68)
  const loaded=max(normal,min(4.52,h/5.43))
  // A request for full bank isn't a committed arc. First check whether
  // the extended hand can load through the first part of that turn.
  // Against a close foundation stay tucked and use the actual approach
  // to time the rise. Predicting the full bend here used to eject the
  // bird even when the chest was still parallel to the stone.
  if(lean&&q.carve<.105){
    const room=wetArc(s,list,steer*loaded,.494)
    lean*=smooth(.375,.494,room)
  }
  q.carve=decay(q.carve??0,lean,lean?17.2:23.2,t)
  s.turn=decay(s.turn,steer,25,t)
  const rate=s.turn*(normal+q.carve*(loaded-normal))
  const bank=lean>.12&&q.carve>.105?wetArc(s,list,rate):shore(s,list,.88)
  const roof=above(s,list,dt)
  q.keelETA=roof
  const hold=roof<.432&&p.y<-.64&&age<3.46
  const stroke=s.elapsed-s.strokeAt<.41
  if(!q.release&&(!held||stroke||age>1.87||bank<.633||v<8.1)){
    q.release=s.elapsed
    q.automatic=held&&!stroke
  }
  if(q.release&&!q.boost&&stroke){
    q.boost=1
    q.precise=levelStroke(s)&&s.elapsed-q.release<.233
  }
  const rise=q.release&&age>.182&&!hold
  if(rise&&!q.emerge)q.emerge=s.elapsed
  const rolling=s.elapsed<q.rollUntil||age<2.75&&s.elapsed<q.rollUntil+.229&&belowSteps(s,list)
  const lift=rolling?clamp((-.694-p.y)*.39,-.129,.21):clamp(.494+.136*q.boost+.31*(input.vertical||0),.34,.915)
  const target=rise?lift:
    clamp((-q.depth-p.y-min(0,y)*.067)*clamp(4.49/max(8,v),.105,.352),-.519,.34)
  const path=atan2(y-gravity*half,max(.02,h))
  // The restoring turn increases with depth, well before the bed.
  const limit=2.87+5.47*smooth(.52,2.78,-p.y)+2.37*smooth(15,29,v)
  // Reserve a quarter-turn for a steep stoop. The downward reach of
  // a circular pull-out is radius * (1 - cos(angle)).
  const radius=max(.086,p.y+q.depth+.069)
  const pull=path<0?v*(1-cos(path))/radius:0
  const torque=max(pull>limit*.66?pull:-4.91,(target-path)*10.2+gravity*cos(path)/max(4,v))
  const pitch=clamp(path+clamp(torque,-4.91,max(limit,pull))*t,-1.46,1.33)
  s.rudder=s.turn
  s.bankRate=decay(s.bankRate,clamp((s.turn*(.876+.319*q.carve)-s.bank)*12,-5,5),29,t)
  s.bank+=s.bankRate*t
  const heading=h>.56?atan2(-x,-z):s.yaw
  // A centred kick just before the end of a full reversal opens
  // the tail into the return flow. Arrest the remaining yaw over
  // several strokes of the simulation. Any new steering wins at once.
  let trim=0
  if(q.precise&&s.hitCount===q.hit&&s.wingHits===q.wing&&!q.freeExit){
    const left=q.inbound+Math.PI-heading
    const error=atan2(sin(left),cos(left))
    if(abs(steer)>.07||input.tuck||input.brake)q.freeExit=true
    else if(q.returning||abs(q.turn)>2.54&&q.pathAngle<abs(q.turn)+.279&&abs(error)<.581){
      // Once committed, don't mistake the tail's own counter-rotation
      // for a change of direction by the pilot.
      q.returning=true
      trim=clamp(error*13.6-.97*rate,-2.53,2.53)*smooth(.667,.457,abs(error))
    }
  }
  const yaw=heading+(rate+trim)*t
  if(p.y<-.31){
    q.turn=(q.turn||0)+(rate+trim)*t
    q.pathAngle=(q.pathAngle||0)+abs(rate+trim)*t
  }
  const drag=.00343+.0032*abs(s.turn)+.0021*(1-s.tuck)+.011*(input.brake?1:0)+.00493*(s.turn*q.carve)**2+.0011*abs(trim)
  const coast=v/(1+v*drag*t)
  // Full load near the end of the kick. The energy comes from a single
  // pulse. Pressing repeatedly cannot stack it or reset the dive timer.
  const pulse=rise?1-smooth(.111,.319,s.elapsed-q.emerge):0
  // On a bank recovery a single press spends the same reserve in
  // water and air. It replaces the ordinary bonus on the exit kick.
  if(q.recover&&(s.elapsed>s.reboundUntil||input.brake))s.rebound=0
  const drive=rise&&q.recover?min(s.rebound,t*174,.5*max(0,22.7**2-coast**2)):0
  const power=(q.recover?138:q.precise?356:q.boost?245:138)*pulse+152*smooth(10,4,v)
  const out=min(coast+t*(22+8*q.boost),sqrt(coast*coast+2*(t*power+drive)))
  if(drive>0)s.rebound-=min(drive,max(0,.5*(out*out-coast*coast)-t*power))
  s.work+=.5*(out*out-coast*coast)
  s.losses+=.5*(v*v-coast*coast)
  s.vx=-sin(yaw)*cos(pitch)*out
  s.vz=-cos(yaw)*cos(pitch)*out
  s.vy=sin(pitch)*out-gravity*half
  s.dx=(x+s.vx)*half;s.dy=(y+s.vy)*half;s.dz=(z+s.vz)*half
  s.wind=s.windX=s.windZ=s.draft=s.gust=s.shear=0
  s.stall=s.flare=s.perch=s.heave=s.compress=s.unfurl=0
  s.load=decay(s.load,clamp((pitch-path)*6,-.57,1),9,t)
  s.airspeed=out;s.liftG=(pitch-path)*out/(gravity*t)
  s.dragG=(v-coast)/(gravity*t);s.pitch=pitch
  s.steering=0;s.alpha=decay(s.alpha,0,12,t)
  s.brake=decay(s.brake,input.brake?1:0,10,t)
  s.fan=decay(s.fan,(.171+.23*q.carve)*abs(s.turn)+.146*pulse,11,t)
  // Open the wrists for control after the initial spear. The hands
  // still trail the leading edge. E lets a pilot stay folded between
  // pilings. On ascent the first extension begins under the surface.
  const spread=smooth(.09,.421,age)*smooth(.16,1.32,s.depth)
  const fan=input.tuck?0:max(.383*spread,rise?.489+.073*pulse:0)
  s.tuck=decay(s.tuck,.994-fan,fan>.1?13.46:22,t)
  s.heldTuck=decay(s.heldTuck,input.tuck?1:0,15,t)
  s.dive=decay(s.dive,smooth(.02,.47,-pitch),16,t)
  s.flap=decay(s.flap,0,18,t)
  s.plunge=decay(s.plunge,1,14,t)
  s.resting=false
}

export function surface(s,t){
  const q=s.waterRun
  if(!q)return
  const {p}=s
  s.depth=max(0,-p.y)
  if(s.depth>0){
    s.wet=1
    if(!s.lastPlunge){
      const force=clamp(.136+.012*s.speed+.024*abs(s.vy))
      s.splash=force
      s.lastPlunge=pulse(s,'plunge',force,{target:q.depth})
    }
    const metres=hypot(s.vx,s.vz)*t
    s.underLength+=metres
    s.deepest=max(s.deepest,s.depth)
    q.length+=metres
    q.deepest=max(q.deepest,s.depth)
  }
  if(p.y<entry||s.vy<=0)return
  s.waterRun=null
  s.diveLock=s.diveHeld
  s.entryPitch=0
  s.heldTuck=0
  s.pending=1
  s.pop=.302+.087*q.boost
  s.clearTo=s.elapsed+.54
  s.snap=q.precise?1.814:q.boost?1.53:.87
  s.autoBeat=.395
  if(!s.lastPlunge)return
  s.breach=1
  s.splash=clamp(.351+.017*s.speed+.218*q.boost)
  const direct=q.returning&&!q.freeExit||q.pathAngle<abs(q.turn)+.33
  const reverse=abs(abs(q.turn)-Math.PI)<.42&&direct&&q.deepest>1.24
  s.lastBreach=pulse(s,'breach',s.splash,{metres:q.length,deepest:q.deepest,start:q.at,
    incoming:q.speed,precise:!!q.precise,boost:!!q.boost,craft:q.keel,keels:q.keels,
    ...(abs(q.turn)>1.2?{turn:q.turn,pathAngle:q.pathAngle,reverse}:{}),
    clean:s.hitCount===q.hit&&s.wingHits===q.wing})
  if(q.crossed)q.crossed.alarm=max(.59,q.crossed.alarm||0)
}
