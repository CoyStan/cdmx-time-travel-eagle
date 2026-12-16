// The eyes get one look down the current line per frame. Resolve the
// command against that same set of surfaces at each 120 Hz force step.
// Distances are metres and horizons are seconds. No path or waypoints.
import {smooth} from './math.js'
import {intersect,traffic} from './clearance.js'
import {diveInput,pivotInput,turnRate} from './soaring.js'
import {tightRate} from './focus-turn.js'
import {tapExit,prepareExit} from './window-stroke.js'
import {reboundStroke} from './impacts.js'
import {prepareSkip,skipLift,skipReady} from './skipping.js'

const {cos,sin,abs,min,max,hypot,sqrt,atan2}=Math
const clamp=(x,a=0,b=1)=>min(b,max(a,x))
const damp=(a,b,k,t)=>a+(b-a)*(-Math.expm1(-k*t))

// A strike under an overhanging roof can put the tail above the
// lintel it entered through. A climb into the beams keeps the eagle
// between two rafters. Trade some height for a way out below them.
export function lintel(p,terrain,floor=-Infinity){
  let top=Infinity,lip=Infinity
  for(const o of terrain){
    if(o.kind!=='wall'&&o.kind!=='reed'&&o.kind!=='beam'&&o.kind!=='shade'||o.crossing)continue
    if(o.lo>p.y+1.44||o.lo<p.y-1.09||o.lo<floor+1.15)continue
    const x=p.x-o.x,z=p.z-o.z
    const u=abs(x*o.c-z*o.s)-o.w,w=abs(x*o.s+z*o.c)-o.d
    if(max(u,w)<.026&&o.lo>p.y-.036&&min(o.w,o.d)>.48)top=min(top,o.lo)
    if(min(o.w,o.d)<.469&&max(o.w,o.d)>.84&&max(u,w)<2.47)lip=min(lip,o.lo)
  }
  if(!Number.isFinite(top))return Infinity
  return min(top-.658,lip-.574)
}
function lintelRoom(s,terrain,floor){
  if(!s.lastHit||s.elapsed-s.lastHit.at>1.12||s.p.y<floor+.81)return Infinity
  return max(floor+.517,lintel(s.p,terrain,floor)-.117*max(0,s.vy))
}

// On a rising approach the same street opening can be the low line
// into a shop or the start of a climb over it. Don't steer the breast
// under a distant lintel once the loaded wing is carrying it above.
export function underLintel(o,p,vy,eta,fx,fz){
  if(!o.lintel)return false
  if(eta<.094||fx*o.s+fz*o.c>0)return true
  return p.y+max(0,vy)*min(.311,eta)<o.lo-.28
}

export function resetInstinct(s){
  Object.assign(s,{
    pop:0,clearTo:0,ceiling:Infinity,groundLine:0,flareFloor:0,pull:0,compress:0,passage:0,
    gapLeft:9,gapRight:9,vault:null,boatETA:Infinity,boatLine:false,
    rowing:false,autoBeat:0,heldTuck:0,unfurl:0,pace:0,firstDive:false,snap:0,heave:0,timedCraft:null,
    waterDrive:null,skipTap:false,skipUntil:0,skipGuard:0,skipLead:0,
    settleUntil:0,exitHeading:0,exitTrim:0,settleTurn:0,committed:0,powerUntil:0,
    threadTurn:0,entryYaw:0,tailUntil:0,freeTail:0,braceUntil:0,braceYaw:0,braceTurn:0
  })
}

// A checked wing rolls the body and knocks the flight path sideways.
// If the pilot was coasting straight, fan the tail after the initial jolt.
// The bird keeps the displacement and the loss of airspeed. A fresh turn
// or hard contact cancels the response. Check only the impulse. Do not
// steer out the natural yaw due to bank, crosswind or the last turn.
export function settleBrush(s,input){
  s.braceTurn=0
  if(s.elapsed>=s.braceUntil)return
  if(abs(input.steer||0)>.012||input.brake||input.soar||abs(input.vertical||0)>.04||
    s.threadTurn||s.settleTurn||s.speed<9||(s.lastHit?.at??-10)>s.braceUntil-.25){
    s.braceUntil=0
    return
  }
  const left=s.braceUntil-s.elapsed
  const turn=turnRate(s.speed,s.brake,s.tuck)
  const correction=s.braceYaw/(.117*.69*turn)
  s.braceTurn=clamp(correction,-.091,.091)*smooth(.22,.15,left)*smooth(0,.136,left)
}

// A deliberate, timed flick can lift the feet clear of a higher obstacle.
// Keep the stroke request buffered through the airborne recovery.
export function flick(s){
  if(!s.instinct||!s.manual)return
  if(reboundStroke(s)){
    s.waterDrive=null
    s.skipTap=false
    s.timedCraft=null
    return
  }
  if(s.elapsed+(s.airStart||0)<.1||s.speed<6)return
  if(s.waterDrive||tapExit(s))return
  s.skipTap=skipReady(s)||s.elapsed<s.skipGuard&&!s.floor&&s.p.y<1.38&&s.boatETA>.92
  if(s.altitude<3.6||s.boatLine){
    s.timedCraft=s.boatLine&&s.boatETA>.12&&s.boatETA<.59?s.vault:null
    // The same deliberate flap should feel familiar after a skip
    // and after a tight bank. Spend longer on it at low airspeed.
    const lowTuck=s.timedCraft||s.floor?0:smooth(1.18,.61,s.p.y)*smooth(.13,.58,s.heldTuck)
    const extension=clamp((21.83-s.speed)*.031,-.061,.22)+.103*smooth(18.12,16.23,s.speed)
    s.pop=.38+lowTuck*extension
    s.snap=s.timedCraft?1.55:1
    s.clearTo=s.elapsed+.81
  }
}

export function sight(ground,spans,city){
  const terrain=[],crossings=[],boats=[],probe={}
  const arc=Array.from({length:5},()=>({}))
  let span=0
  // Approximate the committed bank by short chords. Taking the tangent
  // alone sees the wrong canoe in a turn. Each segment starts with the
  // craft advanced to the same instant as the eagle.
  function bend(s,input,v,horizon){
    const turn=clamp(-(input.steer||0),-1,1)
    if(v<6.5)return 0
    // At neutral the head can already be facing down the quay while
    // the breast is still moving diagonally towards it. Read the boat
    // on that crossing, then read the next stretch along the bank.
    const face=s.wallAim,push=s.lastPush
    if(abs(turn)<.03){
      if(!face||!push?.bracing||s.elapsed>push.braceUntil||face.closing<1.1)return 0
      const dt=clamp((face.gap-.59)/face.closing,0,horizon)
      const a=arc[0],b=arc[1]
      a.x=s.p.x;a.z=s.p.z;a.dx=s.vx*dt;a.dz=s.vz*dt;a.time=0;a.span=dt
      if(dt>=horizon)return 1
      b.x=a.x+a.dx;b.z=a.z+a.dz;b.time=dt;b.span=horizon-dt
      b.dx=face.tx*v*b.span;b.dz=face.tz*v*b.span
      return 2
    }
    const brake=.82*Number(!!input.brake)+.18*s.brake
    const top=(1-s.focusBend)*turnRate(v,brake,s.tuck,pivotInput(input))*turn*.953+
      s.focusBend*Math.sign(turn)*tightRate(s,v)*.91
    let x=s.p.x,z=s.p.z,a=s.yaw,age=0
    const rate=s.yawRate*.41+s.rudder*.59*turnRate(v,s.brake,s.tuck,s.pivot)
    for(let j=0;j<arc.length;j++){
      const q=arc[j]
      const next=min(horizon,s.focusBend>.2?.085:.186+.022*j)
      const w=top+(rate-top)*(j===0?.459:j===1?.116:.036)
      const yaw=a+.5*next*w
      const length=v*next*(1-(w*next)**2/24)
      q.x=x;q.z=z;q.dx=-sin(yaw)*length;q.dz=-cos(yaw)*length
      q.time=age;q.span=next
      x+=q.dx;z+=q.dz;a+=w*next
      horizon-=next;age+=next
      if(horizon<=0)return j+1
    }
    return arc.length
  }
  function crossingTime(o,count,dt,margin=.535){
    for(let i=0;i<count;i++){
      const q=arc[i],age=q.time/dt
      probe.at=1
      if(intersect(probe,o,q.x-o.dx*age,o.lo+.01,q.z-o.dz*age,q.dx,0,q.dz,margin,0,q.span/dt))
        return q.time+probe.at*q.span
    }
    return Infinity
  }
  function gather(s,dt){
    if(!s.instinct)return
    const {p}=s
    const len=clamp(s.speed*1.18,15,52)
    const x=p.x-sin(s.yaw)*len*.42,z=p.z-cos(s.yaw)*len*.42
    span=len*.65+2.6
    // Query only near the flight corridor. The wider contact list used
    // by the camera and feathers is kept independent of this horizon.
    ground.cover.query(terrain,x,p.y,z,span,span,span)
    spans.query(crossings,x,p.y,z,span,span,span)
    terrain.push(...crossings)
    boats.length=0
    traffic(boats,p,city,dt,max(16,s.speed*.91+5),false)
  }
  function command(s,t,dt,input,floor){
    // No course, street edge, post or vessel is ever a steering
    // command. A fresh launch glides until the pilot actually dives.
    s.firstDive=false
    s.threadTurn=s.settleTurn=0
    prepareExit(s,t,input)
    if(s.skipTap||s.waterDrive)prepareSkip(s,input,floor)
    // Pushing the nose down spends the remainder of the arc. Keep
    // the actual vertical momentum and give pitch back immediately.
    if(input.vertical<-.316&&(s.pop>0||s.timedCraft&&s.elapsed<s.clearTo)){
      s.pop=s.clearTo=0
      s.timedCraft=null
    }else s.pop=max(0,s.pop-t)
    s.snap=damp(s.snap,0,5,t)
    s.autoBeat=max(0,s.autoBeat-t)
    s.recovery=max(0,s.recovery-t*1.32)
    const {p}=s
    const v=max(7,s.manual?hypot(s.vx,s.vz):s.speed)
    const window=s.windowPass
    const wall=s.wallAim
    const angle=s.yaw
    const fx=-sin(angle),fz=-cos(angle)
    const horizon=min(1.26,(span*1.68)/v,s.focusBend>.2?.334:1.26)
    const length=v*horizon
    const dx=fx*length,dz=fz*length
    // A surface can support a skim only when directly beneath the
    // breast. The survey ahead can cue a vault or check a wingtip.
    // It cannot command a climb, duck under a bridge or level a bank.
    const diving=diveInput(input,s.firstDive)>.26
    const drop=input.vertical<-.56
    const tuck=!!input.tuck
    let goal=floor>0?floor+(drop?.32:diving?.787:.52):.247
    const surface=goal
    // A hit with a roof already overhead can trap the extended
    // wing in its beams. Spend the recoil beneath that same roof.
    // lintelRoom samples only the current position after an impact.
    let ceiling=lintelRoom(s,terrain,floor),left=9,right=9,arch=0
    const pinned=smooth(.36,.96,max(s.heldTuck,s.compress))
    let vault=null,boatETA=Infinity
    for(const o of terrain){
      if(o.kind==='leaves'||o.kind==='cloth')continue
      const x=o.x-p.x,z=o.z-p.z
      const d=x*fx+z*fz,r=o.w+o.d
      if(d+r<-.72||d-r>length||abs(x*fz-z*fx)>r+3.5)continue
      // Estimate the available half-span at the shoulder and a short
      // distance in front of it. Opposite sides can close independently.
      if(d-r<v*.28+1&&o.hi>p.y-.5&&o.lo<p.y+.61){
        const at=clamp(d,0,min(v*.24,5.2))
        const ax=x-fx*at,az=z-fz*at
        const u=ax*o.c-az*o.s,w=ax*o.s+az*o.c
        const ex=u-clamp(u,-o.w,o.w),ez=w-clamp(w,-o.d,o.d)
        const gap=hypot(ex,ez)
        const side=(ez*o.c-ex*o.s)*fx-(ex*o.c+ez*o.s)*fz
        if(side<0)left=min(left,gap)
        else if(side>0)right=min(right,gap)
      }
      if(o.crossing&&p.y<o.lo-.15){
        probe.at=1
        if(intersect(probe,o,p.x,o.lo+.01,p.z,dx,0,dz,.44,0))
          arch=max(arch,1-smooth(.04,.6,probe.at*horizon))
      }
    }
    const segments=boats.length?bend(s,input,v,horizon):0
    for(const o of boats){
      if(o.adrift||o.craft?.wreck)continue
      let time
      if(segments)time=crossingTime(o,segments,max(.0001,dt))
      else{
        probe.at=1
        if(!intersect(probe,o,p.x,o.lo+.01,p.z,dx,0,dz,.486,0,horizon/max(.0001,dt)))continue
        time=probe.at*horizon
      }
      if(time<boatETA){boatETA=time;vault=o.craft}
    }
    // Only pressing Flap buys a vault. Its stroke can miss a tall
    // load if the pilot waits too long. The hull never lifts the bird.
    const loaded=s.timedCraft&&s.elapsed<s.clearTo&&(input.vertical||0)>=-.18
    if(loaded)goal=max(goal,2.62*max(.95,s.timedCraft.size||1))
    // A neutral tuck holds the flight angle level. This is independent
    // of the next facade, person or overhead beam. Pitch always wins.
    if(input.tuck&&!input.stoop&&!input.brake&&!input.plunge&&abs(input.vertical||0)<.12){
      goal=max(goal,p.y)
    }
    s.gapLeft=left;s.gapRight=right
    s.vault=vault;s.boatETA=boatETA
    s.boatLine=!!vault&&boatETA<.89&&p.y+min(0,s.vy)*min(boatETA,.425)<3.9
    s.passage=arch
    const narrow=min(1-smooth(1.15,1.87,max(left,right)),1-smooth(2.24,3.22,left+right))
    const dodge=1-smooth(.59,1.28,min(left,right))
    const squeeze=max(narrow,dodge*.28,arch*.14)
    s.compress=damp(s.compress,squeeze,squeeze>s.compress?24:6.9,t)
    s.heldTuck=damp(s.heldTuck,tuck?1:0,tuck?24:12,t)
    s.ceiling=ceiling
    s.flareFloor=floor
    s.groundLine=min(goal,ceiling)
    // Back pressure makes a short high arc. A low bridge is solid.
    const pop=s.pop>0?.77+.23*smooth(0,.16,s.pop):0
    const room=ceiling-p.y
    const foot=s.groundLine-p.y
    const lift=smooth(2.6,8.7,foot)
    const descend=min(0,s.vy)*max(loaded?.117:0,.123*pinned*smooth(.1,.6,goal-.247))
    const rise=clamp((foot-descend)*5.7,-v*4.2,v*(.89+(.39+.97*lift)*s.heave))
    // Keeping Dive held means a short arc over the load. Ease the
    // shoulders as soon as the upward momentum can finish the climb.
    const release=loaded&&diving?smooth(-.28,1.22,foot-.138*max(0,s.vy)):1
    const takeoff=pop*release*min(loaded?10.47:7.19,v*(loaded?.598:.44))*(s.timedCraft?1:1-.89*pivotInput(input))
    const climbSpeed=s.waterDrive?max(rise,skipLift(s.waterDrive,s.elapsed)):pop?max(rise,takeoff):rise
    s.pull=atan2(min(climbSpeed,room*5.4),v)
    const climb=smooth(.28,.68,s.pull)
    s.heave=damp(s.heave,climb,climb>s.heave?3.24:4.72,t)
    // A short power stroke at the end of a squeeze trades the last
    // part of a tuck for lift. Only release the wrist for an actual
    // obstacle. Leave the normal low, fast tuck under player control.
    const shelf=min(foot-min(0,s.vy)*.24,s.groundLine-surface)
    const lifting=smooth(.12,.59,shelf)*smooth(.48,1.27,room)
    // If the player is squeezing between posts, the clearing stroke
    // must wait for the trailing primaries too. A step straight ahead
    // can still require the upper part of a stroke in a narrow lane.
    const spare=smooth(.72,1.43,min(left,right))
    const urgent=smooth(.33,.98,foot)
    // In the bay between two real openings, release just the elbows to
    // carry the glide. An alcove without a shoulder of room stays closed.
    let bay=0
    if(window?.inside){
      const {r,entry,error,side}=window
      const half=r.width*.5-abs(entry.u+side*error)-(r.wall||.3)
      bay=.68*smooth(1.35,2.07,min(half,left,right))*smooth(.67,1.11,r.y+r.height-p.y)
    }
    // Let the outside arm take the load of a long facade turn. The
    // near wrist is still checked individually against the actual wall.
    const spread=wall&&!wall.wet&&wall.gap<1.17?smooth(.24,.054,wall.eta)*
      smooth(1.26,1.91,wall.side>0?left:right)*smooth(.62,1.31,room):0
    const opening=(1-s.windowFold)*max(tuck?1:s.heldTuck,s.compress)*max(bay,spread,lifting*max(spare,.56*urgent))
    s.unfurl=damp(s.unfurl,opening,opening>s.unfurl?31:5.7,t)
    // Replace lost energy with occasional powered strokes close to
    // surfaces. A glide, a brake or a deliberate tuck stays unpowered.
    const low=(floor>0?p.y-floor<3.65:p.y<3.28)
    const openingBeat=tuck&&diving&&!drop&&s.unfurl>.12&&s.speed<22.4
    const recover=s.recovery>0&&s.speed<11.6
    const active=(diving||low||foot>.21||input.vertical>.04||s.speed<10.4)&&!input.brake&&(!tuck||s.speed<9||s.unfurl>.24||openingBeat||recover)&&(!drop||s.speed<16.2||foot>.47)
    const pace=diving?20.2:15.4
    const want=active&&(openingBeat||s.speed<pace||foot>.81&&s.speed<23||s.unfurl>.36&&s.speed<23)
    // The wrist can still be under the low edge of a sloping shade
    // after the breast has cleared it. Coast the last part of that
    // squeeze. A player stroke, or one needed to stay airborne, wins.
    const underEdge=room<.212&&s.compress>.4&&min(left,right)<1.19&&s.speed>14.6
    // In Realistic, pulling back spends the energy of the glide. Only
    // the pilot can ask for another stroke, even close to the surface.
    if(!s.realistic&&!s.beating&&!s.pending&&s.autoBeat<=0&&want&&!underEdge&&(!s.windowFold||s.speed<11)){
      s.pending=1
      s.autoBeat=.445-.122*s.heave
    }
    s.pace=damp(s.pace,active?1:0,5,t)
  }
  return {gather,command,terrain}
}
