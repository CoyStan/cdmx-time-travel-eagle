// SI units. Ground velocity carries momentum through changes of wind.
// In the local air frame, a bank rotates the lift vector about the path.
// Only drag, the moving air and the bird's muscles can do work.
import {airAt} from './air.js'
import {exitWork} from './window-stroke.js'
import {skipWork} from './skipping.js'
import {tightRate} from './focus-turn.js'
import {smooth} from './math.js'

const {PI,sin,cos,acos,exp,hypot,atan2,min,max,abs,sqrt,sign}=Math
const clamp=(v,lo=0,hi=1)=>min(hi,max(lo,v))
const decay=(x,to,k,t)=>x+(to-x)*(-Math.expm1(-k*t))
const delta=(a,b)=>atan2(sin(a-b),cos(a-b))
// A powered braking turn opens the tail and checks the low wrist.
// Bound both the angular rate at low speed and the side force at high
// speed. The moving-air solver below pays for the extra drag.
export function turnRate(v,brake,tuck,pivot=0){
  const rate=clamp(23/max(1,v),.53,1.28)*(1.166+.963*brake)*(1-.27*tuck)
  if(!pivot)return rate
  const target=min(4.164,71.3/max(1,v))
  return rate+pivot*(1-.61*tuck)*max(0,target-rate)
}
export function pivotInput(input){
  if(!input.brake||!input.soar||input.plunge||input.tuck)return 0
  return smooth(.43,.97,abs(input.steer||0))
}
// Pulling back on a skim unloads the dive before it asks for a climb.
// Keep the response continuous from the centre to full travel.
export function diveInput(input,first){
  if(!input.stoop&&!first)return 0
  // Spend the first part on unloading the steep descent, leaving a
  // longer throw around level flight for small height corrections.
  const hold=clamp(1-1.67*((input.vertical||0)-.021))
  return hold*hold*hold
}
const G=9.81,TAU=2*PI
// Large golden eagle. The open lifting area includes the body between
// the shoulders and a partly open tail. Coefficients are flight tuning
// parameters, not a set of wind-tunnel measurements on this individual.
export const bird=Object.freeze({
  mass:4.08,span:2.16,area:.61,tail:.053,density:.963,
  profile:.0193,body:.0056,induced:.044,camber:.295,slope:5.28,clMax:1.62
})
const Q=.5*bird.density*bird.area/bird.mass
const steady={east:0,south:0,draft:0,gust:0,shear:0}
export const stillAir=out=>Object.assign(out,steady)

// One request starts one complete stroke. Holding the control keeps the
// oscillator running. A new press during recovery queues the following
// stroke. The impulse peaks as the loaded outer wing passes horizontal.
export function requestStroke(s){
  s.pending=min(2,s.pending+1)
  s.commandAt=s.elapsed
}
function stroke(s,dt,hold,drive){
  if(!s.beating&&(hold||s.pending)){
    s.beating=true
    s.pending=max(0,s.pending-1)
    s.cycle=0;s.firstStroke=true
  }
  if(!s.beating){
    s.flap=decay(s.flap,0,11,dt)
    s.phase=s.pressure=s.strokePower=s.cadence=0
    return 0
  }
  // Broad strokes in cruising flight, quicker recovery near takeoff.
  // Animation and work share one clock, including a single tap.
  const cadence=s.realistic?1.62+.26*smooth(22,12,s.airspeed)+.6*smooth(12,6,s.airspeed):
    2.52+.34*drive+.25*smooth(17,8,s.airspeed)+.16*abs(s.turn)
  const prior=s.cycle
  s.cycle+=dt*cadence
  if(prior<.318&&s.cycle>=.318)s.beats++
  if(s.cycle>=1){
    if(hold||s.pending){
      s.cycle--
      s.pending=max(0,s.pending-1)
      s.firstStroke=false
    }else{
      s.beating=false
      s.cycle=s.phase=s.strokePower=s.pressure=s.cadence=0
      return 0
    }
  }
  const u=s.cycle
  const attack=s.firstStroke?smooth(0,s.realistic?.284:.123,u):1
  const release=hold||s.pending?1:1-smooth(s.realistic?.717:.809,1,u)
  s.cadence=cadence
  s.phase=u*TAU
  s.flap=decay(s.flap,1,27,dt)
  s.strokePower=attack*release*(s.realistic?.66+.23*drive:.86+.14*drive)
  // Raised cosine with unit area per cycle; the wrists and primaries
  // trail the upper arm. No drive is left over on the return to glide.
  const width=s.realistic?.737:.563
  const q=clamp((u-(s.realistic?.183:.287))/width)
  s.pressure=(1-cos(q*TAU))/width
  return s.pressure
}

export function resetAirframe(s){
  Object.assign(s,{
    airspeed:s.speed,airStart:0,track:s.yaw,vx:0,vy:0,vz:0,bankRate:0,alpha:0,steering:0,rudder:0,pivot:0,commandAt:-1,
    wingArea:bird.area,dragG:0,liftG:1,fan:0,tailLoad:0,armLift:0,incidence:0,
    stall:0,windX:0,windZ:0,beating:false,cycle:0,firstStroke:false,pending:0,
    cadence:0,manual:false,flare:0,reflex:0,effort:0,work:0,brakingWork:0,
    losses:0,flowWork:0,impact:0,recovery:0,checkLeft:0,checkRight:0,
    brush:0,brushSide:0,hitSide:0,splash:0,rebound:0,reboundFrom:0,reboundCount:0,reboundUntil:0,
    resting:false,perch:0,pushOff:0,footing:0,hitCount:0,brushCount:0
  })
}

function handoff(s){
  // Preserve the velocity and the phase at takeover, even in a turn.
  s.manual=true
  const slope=s.slope
  const dir=s.yaw+s.slip
  s.vx=-sin(dir)*s.speed*cos(slope)
  s.vz=-cos(dir)*s.speed*cos(slope)
  s.vy=sin(slope)*s.speed
  s.yaw=dir;s.track=dir;s.slip=0
  s.alpha=clamp((G/(Q*max(1,s.speed*s.speed))-bird.camber)/bird.slope,-.17,.264)
  if(s.strokePower>.205&&!s.pending){
    s.beating=true
    s.cycle=s.phase/TAU
    s.firstStroke=false
  }
}

function roll(s,t,axis,clearance,va,stow,up){
  const turn=clamp(axis,-1,1)
  if(s.instinct){
    // A fingertip correction uses the tail. A held bank brings in the
    // full turning circle. A reversal unloads the old side immediately.
    if(turn*s.turn<0||abs(turn)<.025)s.steering=0
    else s.steering=min(.29,s.steering+t)
  }
  s.turn=decay(s.turn,turn,s.instinct?(abs(turn)<abs(s.turn)||turn*s.turn<0?48:33):16,t)
  // A short tail lead precedes roll. At high speed the same input banks
  // less and the turn needs much more space. Slow, flared turns tighten.
  // In a slow squeeze, give back pressure a surface to work on even
  // with both wrists tucked. The tail costs drag in the lift solver.
  const raise=s.instinct?s.heldTuck*smooth(.047,.751,up)*smooth(20.7,15.8,va):0
  s.tailLoad=decay(s.tailLoad,raise,raise>s.tailLoad?26:10,t)
  const fan=clamp(raise+.62*abs(s.turn)+s.brake+.5*s.stall+.27*s.impact+.49*(s.focusTurn||0))
  s.fan=decay(s.fan,fan,fan>s.fan?19.1:6.1,t)
  const low=smooth(1.49,.236,clearance)
  const steep=smooth(.176,.95,-s.slope)
  const reserve=.213*s.pivot*smooth(19.1,12.4,va)
  const maxBank=s.instinct?(1.14+.139*s.brake-.167*low-.266*stow-reserve)*(1-.485*steep):(1.157+.126*s.brake-.221*smooth(24,53,va)-.291*low-.318*stow)*(1-.553*steep)
  const braking=va*va*(1-cos(min(0,s.slope)))/max(.47,clearance-.27+.149*s.vy)
  const level=smooth(.71*G,2.92*G,braking)
  s.reflex=decay(s.reflex,level,level>s.reflex?13:3.3,t)
  // Keep vertical lift available for a second bow when rolling into
  // the corner on the way down from a previous vault.
  const descent=s.instinct&&s.timedCraft&&s.elapsed<s.clearTo&&s.boatLine?s.groundLine-s.p.y-.327*min(0,s.vy):-1
  const crossing=descent>-.6?smooth(-.6,.083,descent)*smooth(.64,.34,s.boatETA):0
  const want=(min(maxBank,1.35-1.016*s.reflex,1.35-.625*crossing)*s.turn+.021*s.shear+.092*s.brush*s.brushSide)*(1-.93*s.perch)
  const frequency=s.realistic?10.7+11.4*(s.focusTurn||0):s.instinct?19.2-1.54*stow+11.4*s.focusTurn:12.6-.97*stow
  // A bounded rolling moment with damping, including inertia on a
  // reversal. Keep some differential incidence even at full lock.
  const limit=s.instinct?82+112*s.focusTurn:46
  const accel=clamp((want-s.bank)*frequency*frequency-1.74*frequency*s.bankRate,-limit,limit)
  s.bankRate+=accel*t
  s.bank+=t*s.bankRate
  if(s.instinct){
    const engage=.68+.32*smooth(.06,.236,s.steering)
    s.rudder=(.224*turn+.658*s.turn)*engage+.127*sin(s.bank)
    // Let the bank lead the heading. Retain some tail authority to
    // check a turn before the wings have rolled all the way to level.
    if(s.realistic)s.rudder=.25*s.rudder+.75*sin(s.bank)
  }
  s.incidence=decay(s.incidence,clamp(accel*.015+s.bankRate*.164+.097*s.bank,-1,1),18,t)
}

// The wing closes in a fast stoop. As the clearance falls, set up the
// arc of the pull-out based on kinetic energy and available normal force.
// No change to velocity is made here. The flight controls can only change
// angle of attack, area, roll, tail spread and wingbeat effort.
function trim(s,t,v,gamma,y,clearance,stick,dive,flapping,controls){
  const gSpeed=smooth(8.33,13.4,v)
  const natural=-.067-.46*(1-gSpeed)+.032*smooth(15,31,v)
  const climb=clamp((v-8.2)/6.5)
  // Spend the outer stroke on the turn. Pulling up explicitly still
  // climbs, while a level stick keeps the turn under nearby eaves.
  let command=flapping?.215+.18*max(0,stick)-.193*s.pivot*(1-abs(stick)):natural
  if(s.instinct&&flapping&&!s.rowing&&stick&&abs(stick)<.27){
    command=natural+(command-natural)*smooth(0,.27,abs(stick))
  }
  const rise=s.realistic?.59:.756
  const upward=command+(max(command,rise)-command)*max(0,stick)*climb
  let target=dive===1?-1.29:upward+(.905+upward)*min(0,stick)
  if(dive>0&&dive<1)target+=(-1.29-target)*dive
  // A high angle of attack is expensive. Below flying speed, relax
  // back pressure and trade height to reattach the flow.
  if(!flapping){
    // Let the nose fall through the horizon as usable airspeed runs
    // out. The same lift solver recovers the glide as speed returns.
    const limit=s.realistic?.59-1.09*smooth(17,10,v):.81-1.51*smooth(12.2,8.27,v)
    target=min(target,limit)
  }
  target=min(target,.95-1.07*smooth(232,260,y))
  const c=cos(s.bank)
  const reach=max(0,(s.instinct?min(clearance,y-s.flareFloor):clearance)-.239)
  const recovery=G*clamp(min(4.15,Q*v*v*1.53/G)*c-1,.61,3.08)
  const r=max(2.2,v*v/recovery)
  const preopen=max(0,-sin(gamma)*v)*.187
  const line=-acos(clamp(1-max(0,reach-preopen)/r,.057,1))
  const flare=clamp(1-reach/(.98*r+preopen+1.2))
  s.flare=flare
  target=max(target,line)
  if(s.instinct){
    // One stick controls pitch. A powered stroke used for speed low
    // over a surface need not pitch the eagle out of a passage.
    if(!dive&&stick===0&&!s.rowing&&flapping)target=max(line,natural)
    // The loaded leg drives the bird along the facade. Spend a timed
    // stroke on speed, with level pitch, until the outgoing wing opens.
    // Keep it level in the brief gap between actual jambs, too.
    // A buffered push is not a request to climb through the eaves.
    if(!dive&&stick===0&&(s.wallAim||s.wallTap>=s.elapsed||s.wallRush||s.exitDrive))target=max(line,natural)
    // In a pursuit use the predicted intercept to load the wing.
    // Full stick and the normal terrain limits both take precedence.
    if(s.target)target+=(max(line,s.swoopPitch)-target)*smooth(.52,.048,abs(stick))
    // A successful grab spends the rest of that reach bringing
    // the talons in. Keep the wrist level for the transfer; no scan or
    // lift for any hull ahead. A pitch command interrupts immediately.
    if(s.carry?.boat&&!s.target&&!controls.plunge&&!controls.tuck&&!s.wall&&abs(stick)<.045){
      const set=smooth(.237,.14,s.elapsed-s.carry.at)
      target+=max(0,-target)*set
    }
    const cap=atan2((s.ceiling-y)*5.17,v)
    target=min(cap,max(target,s.pull))
  }
  if(s.entryPitch)target=min(s.entryPitch,target)
  const fold=smooth(.323,1.064,-min(0,gamma*.73+target*.27))
  const opening=1-smooth(.07,.57,flare)
  let stow=clamp(fold*opening+.119*smooth(26,55,v))*(1-.92*s.strokePower)*(1-.74*s.brake)
  if(s.instinct){
    // A squeeze still has two lifting inner arms. Flex at the elbow
    // without uncurling the wrist when the stick asks for lift.
    s.armLift=.156*s.tailLoad*smooth(.59,.95,min(s.gapLeft,s.gapRight))*
      (1-s.windowFold)*(1-smooth(.024,.309,s.unfurl))
    const wrist=max(s.heldTuck*.96,s.compress*.96)*(1-.73*s.unfurl-s.armLift)
    // A downstroke can be in progress when a narrow opening comes
    // into view. Keep a held squeeze through the stroke if necessary.
    const bound=s.heldTuck*smooth(1.35,.66,min(s.gapLeft,s.gapRight))
    // At low airspeed a rising floor can demand a short power stroke.
    // Let the elbow work while the hand is still protected by the walls.
    const inside=smooth(.56,.94,min(s.gapLeft,s.gapRight))
    const climb=smooth(.27,.96,s.groundLine-y)*inside*.74
    const push=max(smooth(20,16,v),climb)*smooth(.16,.42,s.unfurl)
    stow=max(stow,wrist*(1-.78*s.strokePower)*(1-.71*s.brake),bound*(.936-.53*push))
  }
  if(s.windowFold)stow=max(stow,s.windowFold*.971)
  if(s.entryPitch)stow=max(stow,.956)
  s.tuck=decay(s.tuck,stow,stow>s.tuck?(s.instinct?19:6.51):14,t)
  const fan=s.fan
  // A checked wrist on an already folded wing costs no extra area.
  // Charging both independently could stall the bird in a narrow alley.
  const reflex=s.instinct?max(0,s.checkLeft-s.tuck)+max(0,s.checkRight-s.tuck):s.checkLeft+s.checkRight
  const cut=.627*s.tuck+.091*reflex+.047*s.pivot*(1-s.tuck)
  const fraction=1-cut+.087*fan+.031*s.brake-.061*smooth(15,36,v)
  s.wingArea=fraction*bird.area
  const q=Q*v*v*fraction
  const gap=target-gamma
  // A change in pitch takes time, especially over the top of an arc.
  // Keep the normal fast pull-out when the ground is coming up.
  const free=s.realistic&&!(s.pop||s.waterDrive||s.entryPitch||s.target)&&!(gap>0&&gamma<0&&flare>.01)
  const rate=free?2.45:s.instinct?(gap>0?6.2+2.48*flare:5.27):gap>0?3.29+2.73*flare:3.17
  // With partial bank compensation a hard turn costs both speed and
  // altitude. Opposing gravity is harder as the wings approach vertical.
  const compensation=c+(s.instinct?.031:.115)*(1-c)*(1-.74*s.brake)
  const keep=G*cos(gamma)
  let lift=(keep+v*gap*rate)/max(.292,compensation)
  const stalled=smooth(.035,.49,s.stall)
  // During the initial pitch-over, unreversed lift on the inner wing
  // keeps steering in the requested direction as the head drops.
  const unload=-.491+.766*smooth(.08,.56,abs(s.bank))+.14*s.tuck
  const bankLoad=stick>=0&&gamma>-.18?(1-dive)*.9*(1-s.stall)*smooth(.18,.735,abs(s.bank))/max(.43,c):0
  // A held skim after a raised push tips the hand back over once the
  // shoulders are clear of the next deck. The tail can command reverse
  // camber briefly. Available lift still depends on the actual airflow.
  const shove=s.lastPush
  // A high plant clears its first short obstacle almost immediately.
  // Leave the roll open for a standing paddler beyond it. From the
  // water the much steeper launch already gives us that clearance.
  const cap=1.651+smooth(.866,1.28,shove?.y||0)*clamp(s.groundLine-1.774,0,.566)
  const tip=dive>.71&&shove?.lifted&&s.elapsed-shove.at<.62&&s.impact<.08&&
    !s.focusTurn&&!s.target&&s.brake<.1&&y>.9&&!s.windowPass?
    smooth(cap,cap+.377,y+s.vy*.154)*smooth(-3.612,-.982,s.vy)*smooth(.62,.429,s.elapsed-shove.at):0
  const normal=clamp(lift/G,max(unload,bankLoad>0?bankLoad:unload),4.71-.5*stalled)
  const pull=normal+tip*(-2.78-normal)
  const clWanted=pull*G/max(1.25,q)
  const desired=(clWanted-bird.camber)/bird.slope
  // Give the feathers a soft break in lift near stall, increasing drag
  // even before flow separation. The tail and alula delay the break.
  const stop=bird.clMax+.133*fan+.069*s.brake
  const limit=(stop-bird.camber)/bird.slope
  // Hold the inner secondaries just shy of breaking away. Below
  // flying speed the wing still stalls and loses height.
  const attached=s.tailLoad*smooth(9.33,12.8,v)
  const alpha=clamp(desired,-.199,limit+.097-.108*attached)
  s.alpha=decay(s.alpha,alpha,desired<s.alpha?24:19,t)
  const excess=smooth(limit-.012,limit+.108,s.alpha)
  s.stall=decay(s.stall,excess,excess>s.stall?10:6,t)
  const coefficient=min(stop,bird.camber+bird.slope*s.alpha)*(1-.263*s.stall)
  const recoveryStroke=.328*s.strokePower*smooth(4.43,10.57,v)
  const liftPulse=G*recoveryStroke*(s.pressure-1)
  // A fresh, timed vault loads the shoulders immediately. Turn some
  // of the dive into lift before the next full downstroke arrives.
  // The same airspeed pays for the pitch. A held dive, the bow cue,
  // a collision or an ordinary flap cannot start this pull.
  const rail=s.timedCraft&&s.pop>0&&s.timedCraft===s.vault&&!s.timedCraft.wreck&&s.impact<.12&&
    !s.entryPitch&&!s.waterRun&&!s.skipTap&&stick>=-.18?
    smooth(.128,.305,s.pop)*smooth(2.06,.58,y)*smooth(.047,.48,gap)*
    smooth(10.8,16.7,v)*smooth(25.8,19.7,v)*smooth(.5,.375,s.boatETA+.38-s.pop):0
  const launchLift=G*rail*(1.37+.61*smooth(.72,-3.65,s.vy))
  const liftForce=clamp(q*coefficient+liftPulse+launchLift,-G*(.678+2.104*tip),(5.21+.98*rail)*G)
  const groundEffect=.318*smooth(2.03,.15,clearance)
  const induced=bird.induced*(1-groundEffect)*(1+.74*s.tuck)
  // In a deliberate full tuck the trailing legs are screened by
  // the closed hands. A flare or a brake exposes them again.
  const streamlined=s.instinct?s.heldTuck*s.tuck*(1-s.brake)*(1-s.skim):0
  const body=bird.body*(1-.238*streamlined)
  const spread=.244*s.pivot*smooth(12.42,21.2,v)+.192*(s.focusTurn||0)*smooth(11.4,19.8,v)
  const netDrag=spread+(s.instinct?.025*s.brake+.005*abs(s.turn):0)+body+fraction*(bird.profile*(1-.49*s.tuck)+induced*coefficient*coefficient+
    .016*s.stall+.027*s.brake+.0048*fan+.026*s.impact+.024*s.brush)
  // Mean waterline resistance from wet primaries. The higher-frequency
  // cutting of individual crests is resolved on the GPU for the wakes.
  const skimDrag=(.00179*s.skim+.00116*(s.wingDip||0))*v*v
  s.dragG=(Q*v*v*netDrag+skimDrag)/G
  s.liftG=liftForce/G
  s.pitch=gamma+s.alpha
  s.dive=decay(s.dive,smooth(.12,1.179,-gamma),9.1,t)
}

function push(s,t,va,fx,fy,fz,rx,rz){
  // Kick at the midpoint. Rotate the relative velocity on a sphere,
  // including negative lift at the start of a dive. Lift does exactly
  // zero work in still air at all solver frequencies.
  const h=hypot(fx,fz)
  const cb=cos(s.bank),sb=sin(s.bank)
  const lx=-rz*fy*cb-rx*sb,ly=h*cb,lz=rx*fy*cb-rz*sb
  const arc=s.liftG*G*t/max(.27,va)
  const c=cos(arc),w=sin(arc)
  const drag=min(va,s.dragG*G*t)
  const after=va-drag
  let nx=c*fx+w*lx,ny=c*fy+w*ly,nz=c*fz+w*lz
  if(s.instinct&&h>.16){
    // Coordinate tail and bank. Reorient the lift step in the air
    // frame, preserving speed, including on a hard reversal. Releasing
    // the stick checks the turn before the wings are fully level.
    const limit=turnRate(va,s.brake,s.tuck,s.pivot*(1+.071*(s.pressure-1)))
    // A hard plant leaves both feet loaded for an instant. Commit a
    // bank before that drive is spent to move the tail sideways.
    // Keep the full loss of the collision. Steering alone sets the side.
    const hit=s.lastHit
    const plant=s.manual&&hit?.kind==='wall'&&hit.grade==='hard'&&hit.reserve>0&&hit.plant&&!hit.submerged&&
      !s.waterRun&&!s.entryPitch&&!s.wall&&!s.target&&hit.at>(s.lastTouch?.at??-1)?
      hit.plant*smooth(.443,.163,s.elapsed-hit.at)*smooth(.685,.95,hit.closing/hit.speed)*smooth(19,11.2,va):0
    const drive=plant*s.turn*3.2
    const freeTurn=s.rudder*limit+drive
    const want=((1-s.focusTurn)*freeTurn+s.focusAxis*tightRate(s,va))*smooth(.17,.79,h)
    const free=atan2(nx*fz-nz*fx,nx*fx+nz*fz)
    const swing=(2.77+1.72*s.pivot+5.4*s.focusTurn+abs(drive))*t
    const yaw=clamp(want*t-free,-swing,swing)*.91*smooth(2.2,8.2,va)
    const cs=cos(yaw),sn=sin(yaw),x=nx
    nx=x*cs+nz*sn;nz=nz*cs-x*sn
  }
  let x=nx*after,y=ny*after,z=nz*after
  if(s.pressure){
    // Bound both mechanical power and available thrust. At launch the
    // stroke drives air back AND down, even at zero translational speed.
    const launch=smooth(11.5,6.8,va)
    const burst=s.instinct?max(s.heave*smooth(21,13,va),.432*s.pivot*smooth(16.7,11.3,va)):0
    const catchAir=s.recovery*smooth(14,8,va)
    // A fresh press on the turn out of a collision can spend part of
    // the loss on one muscular drive. It works only while the wing is
    // loaded. Never bank a second press, a later dive or excess speed.
    const recoil=s.rebound>0?min(s.rebound,t*s.pressure*176,.5*max(0,22.7**2-after**2)):0
    s.rebound-=recoil
    const drive=recoil||(s.waterDrive?skipWork(s,t,after):s.exitDrive?exitWork(s,t,after):0)
    const power=(42+17*s.effort+launch*18+(s.instinct?19*s.pace+13*s.snap+57*burst+61*catchAir:0))*s.pressure+drive/t
    const boost=min((7.22+3.18*burst+5.92*catchAir)*s.pressure*t+drive/12,sqrt(after*after+2*t*power)-after)
    const impulse=s.pressure*t
    // Large downwash speeds through the first few strokes. Cap work
    // as well as force, especially when leaving a ledge vertically.
    const forward=(6.59+7.83*catchAir)*impulse+drive/11
    const vertical=12.39*impulse
    // When a foot checks the turn, the chest is still rotating toward
    // the outgoing air. Row into that flow instead of back at the wall.
    const direction=s.yaw+.87*s.recovery*delta(s.track,s.yaw)
    const u=(1-launch)*nx*boost-launch*sin(direction)*forward
    const v=(1-launch)*ny*boost+launch*vertical
    const a=(1-launch)*nz*boost-launch*cos(direction)*forward
    const length=u*u+v*v+a*a,along=u*x+v*y+a*z
    const scale=length<1e-8?1:min(1,(sqrt(along*along+2*length*t*power)-along)/length)
    x+=u*scale;y+=v*scale;z+=a*scale
    s.work+=.5*(x*x+y*y+z*z-after*after)
  }
  s.losses+=.5*(va*va-after*after)
  s.flowWork+=(x-fx*va)*s.windX+(y-fy*va)*s.wind+(z-fz*va)*s.windZ
  s.vx=x+s.windX;s.vy=y+s.wind;s.vz=z+s.windZ
}

// Advance free velocity and return a trapezoidal position step. Contacts
// sweep this segment and return the velocity after any impulses.
export function integrate(s,t,controls,height,sample=airAt){
  if(!s.manual)handoff(s)
  s.elapsed+=t
  const {p}=s
  if(s.rebound>0&&(s.elapsed>s.reboundUntil||s.entryPitch||controls.brake||s.resting||
    (s.lastTouch?.at??-1)>=s.lastHit.at))s.rebound=0
  s.pushOff=max(0,s.pushOff-t)
  if(s.resting&&!s.pushOff&&s.beating&&s.cycle>.078){
    // The leg push belongs to a requested launch stroke. A launch off
    // water has to rely on wings alone.
    if(height>0){
      const prior=.5*(s.vx**2+s.vy**2+s.vz**2)
      s.vx-=1.36*sin(s.yaw);s.vy+=4.37;s.vz-=1.36*cos(s.yaw)
      s.work+=.5*(s.vx**2+s.vy**2+s.vz**2)-prior
    }
    s.pushOff=.766
  }
  const drift=t*.5
  const u=s.vx,v=s.vy,w=s.vz
  sample(s,p.x+u*drift,p.y+v*drift,p.z+w*drift,s.airStart+s.elapsed)
  s.wind=s.draft+s.gust;s.windX=s.south;s.windZ=-s.east
  const ax=u-s.windX,ay=v-s.wind-G*drift,az=w-s.windZ
  const va=hypot(ax,ay,az)
  const horizontal=hypot(ax,az)
  s.airspeed=va
  const gamma=atan2(ay,horizontal)
  const rx=horizontal>.02?-az/horizontal:cos(s.yaw)
  const rz=horizontal>.02?ax/horizontal:-sin(s.yaw)
  const stick=controls.vertical||0
  const dive=s.instinct?diveInput(controls,s.firstDive):Number(!!(controls.stoop||s.firstDive)&&stick<=0)
  const clearance=p.y-height
  const hold=!!controls.soar&&(!dive||s.resting||s.pushOff>0||s.instinct)
  s.rowing=hold
  s.effort=decay(s.effort,clamp(.53+.39*stick+.23*smooth(18,9,va)),10,t)
  s.brake=decay(s.brake,controls.brake?1:0,9.4,t)
  stroke(s,t,hold,s.effort)
  let axis=-(controls.steer||0)
  // A launch, a held tuck and a room cue supply no steering. A
  // checked wing can damp its own recoil and J can lead a pursuit.
  if(s.instinct)axis+=(s.braceTurn||0)+(s.swoopTrim||0)
  if(s.shearOff>s.elapsed&&s.lastPush&&axis*s.lastPush.side<0)axis=0
  // On the last contact the wrist checks a residual inward roll.
  // Crossing centre or pressing a new direction releases it immediately.
  if(s.unloadUntil>s.elapsed&&axis*s.unloadSide<0)axis*=smooth(.223,.063,s.unloadUntil-s.elapsed)
  const distance=hypot(p.x,p.z)
  const radius=s.flightRadius??797
  if(distance>radius&&!s.instinct){
    const turn=delta(atan2(p.x,p.z),s.yaw)
    axis+=smooth(radius,radius+57,distance)*(clamp(turn*2.6,-1,1)-axis)
  }
  const wish=s.instinct&&axis*s.turn>=0&&!s.entryPitch?pivotInput(controls):0
  const drive=wish?wish*smooth(6.5,14,va)*(1-s.heldTuck)*(1-clamp(s.recovery)):0
  s.pivot=decay(s.pivot,drive,drive>s.pivot?13.6:27,t)
  if(s.pivot<.0001)s.pivot=0
  roll(s,t,axis,clearance,va,s.tuck,stick)
  trim(s,t,va,gamma,p.y,clearance,stick,dive,s.beating,controls)
  const inv=1/max(1e-6,va)
  push(s,t,va,ax*inv,ay*inv,az*inv,rx,rz)
  s.vy-=G*drift
  s.dx=(u+s.vx)*drift;s.dy=(v+s.vy)*drift;s.dz=(w+s.vz)*drift
}

export function attitude(s,t,height){
  const {p,vx,vy,vz}=s
  const h=hypot(vx,vz)
  s.speed=hypot(h,vy)
  const yaw=s.yaw
  if(h>.46)s.track=yaw+delta(atan2(-vx,-vz),yaw)
  s.slope=atan2(vy,max(1.7,h))
  const turn=delta(s.track,yaw)
  // On a hard check fold the wings and turn the chest to catch the
  // outgoing air before the next drive. Smooth the last few degrees.
  const pivot=t*(3.94+4.5*(s.focusTurn||0)+5.63*(s.wallRush||0)+1.04*s.pivot+5.88*s.recovery*smooth(.25,1.44,abs(turn)))
  s.yaw+=clamp(turn,-pivot,pivot)
  const rate=3.2+1.44*s.pivot+4.38*(s.focusTurn||0)
  s.yawRate=decay(s.yawRate,clamp(turn/t,-rate,rate),13,t)
  const crab=delta(atan2(s.windX-vx,s.windZ-vz),s.track)
  s.slip=decay(s.slip,clamp(crab,-.367,.367)*smooth(4,10,h),5.17,t)
  s.altitude=p.y-height
  const strain=.368*(s.liftG-1)+.1*s.brake+.13*abs(s.turn)
  s.load=decay(s.load,clamp(strain,-.72,1.116),8.8,t)
  const settle=s.resting&&!s.beating?smooth(6.4,1.57,s.speed):0
  s.perch=decay(s.perch,settle,settle>s.perch?7.32:16,t)
  const nose=clamp(s.slope* (1-.52*smooth(8,1,h))+.46*s.alpha+.047*s.stall,-1.34,1.13)
  s.glide=decay(s.glide,nose+(.64-nose)*s.perch,13.6,t)
  s.near=decay(s.near,clamp((9-s.altitude)/8),4.9,t)
  s.skim=decay(s.skim,!s.waterRun&&height===0?clamp((.48-s.altitude)/.21)*smooth(.75,5,h):0,21,t)
  if(s.skim>.43&&h>2){
    s.skimLength+=h*t;s.bestSkim=max(s.bestSkim,s.skimLength)
  }else if(s.altitude>.71||h<2)s.skimLength=s.skipLead=0
  s.distance+=h*t
}
