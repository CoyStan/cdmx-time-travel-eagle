import {saveLine,copyLine,resumeLine} from './saved-line.js'
import {stride} from './skipping.js'

// A replay can become a new free-flight departure. Carry the airframe
// across at an actual force sample. All score, impact, cargo and crowd
// state belongs to the old attempt and is rebuilt by a normal restart.
const flight=[
  'speed','vx','vy','vz','yaw','bank','glide','altitude','slope','dive','skim',
  'strokePower','tuck','airspeed','alpha','shear','gust','load','brake','stall',
  'yawRate','phase','slip','wet','wingDip','draft','gapLeft','gapRight','passage'
]
const motion=[
  'carveBase','eyeTurn','kickSpan','carveLoad','carveDraw','carveRead','carveSpan','carveArc','carveFollow','carveSide','carveBend','carveYaw','carveJolt','carveCant','carveKick','stoneHit','foldView','foldSweep',
  'bankRate','pitch','flap','track','turn','steering','rudder','pivot','fan','tailLoad','armLift','incidence','effort',
  'pressure','cycle','cadence','wingArea','dragG','liftG','flare','floor',
  'pace','autoBeat','snap','heave','heldTuck','unfurl','compress','pull','pop','reflex',
  'groundLine','flareFloor','checkLeft','checkRight',
  'exitHeading','exitTrim','settleTurn','committed','entryYaw','threadTurn',
  'wind','windX','windZ','beating','firstStroke','firstDive','boatETA','boatLine',
  'roomSide','roomLook','roomSpread','lathHit','lathReturn','lathBank',
  'ceiling','windowFold','windowLevel','windowExit','windowView','exitRush',
  'focusAxis','focusTurn','focusBend','focusHand','turnSeat','turnLead','nextBend','focusRate','focusSweep','rowing','wallView','wallRush','unloadSide',
  'braceYaw','braceTurn','swoopView','swoopSide','swoopArc','swoopHold','reach','swoopSpent'
]
const timers=['clearTo','settleUntil','powerUntil','tailUntil','freeTail','skipUntil','skipGuard',
  'focusExit','pushUntil','wallUntil','shearOff','unloadUntil','braceUntil']

// Resume only the remaining work of an in-flight stroke. Do not
// award a move started in an earlier attempt. A row can be reused
// while the player is still practising the same departure.
function stroke(q,elapsed=0){
  if(!q)return null
  const foot=p=>p&&{...p,at:p.at-elapsed}
  return {...q,dirty:true,origin:q.origin.slice(),request:q.request-elapsed,
    start:q.start===null?null:q.start-elapsed,left:foot(q.left),right:foot(q.right)}
}

export function rememberFlight(row,s){
  // A clean launch needs a body in the air. A seek through a collision
  // or a submerged turn will offer the last clear approach instead.
  row.canFly=!!(s.manual&&!s.waterRun&&!s.resting&&s.p.y>.183&&s.speed>6.5&&
    s.impact<.13&&s.breach<.35&&s.elapsed-(s.lastHit?.at??-1)>.38&&
    s.elapsed-(s.lastTouch?.at??-1)>.32&&s.elapsed-(s.lastGoods?.at??-1)>.32)
  if(!row.canFly)return
  row.eye=s.chaseMotion?Object.assign(row.eye||{},s.chaseMotion):null
  row.airStart=(s.airStart||0)+s.elapsed
  row.bow=s.vault?.id
  row.timed=s.clearTo>=s.elapsed?s.timedCraft?.id:undefined
  row.waterDrive=stroke(s.waterDrive,s.elapsed)
  row.lineMotion=saveLine(s)
  row.queued=s.pending||0
  for(const k of motion)row[k]=s[k]
  // Carry the timing of the wet stroke, never the old distance record.
  row.skipLead=stride(s)
  for(const k of timers)row[k]=Math.max(0,s[k]-s.elapsed)
}

export function departure(row){
  const [x,y,z]=row.transforms
  const pose={airStart:row.airStart,skipLead:row.skipLead}
  for(const fields of [flight,motion,timers])for(const k of fields){
    if(typeof row[k]==='boolean'||Number.isFinite(row[k]))pose[k]=row[k]
  }
  if(row.queued)pose.pending=row.queued
  return {start:[x,y,z,row.yaw,row.speed],at:row.time,pose,wings:row.wings?.slice(),bow:row.bow,timed:row.timed,
    eye:row.eye?{...row.eye}:null,waterDrive:stroke(row.waterDrive),lineMotion:copyLine(row.lineMotion)}
}

export function resumeFlight(state,site,eagle,boats){
  const [x,y,z]=site.start
  // Ordinary starts are raised above landing height. Preserve the real
  // velocity and clearance from the recording, including a low skim.
  state.p.set(x,y,z)
  Object.assign(state,site.pose)
  state.resumeEye=site.eye
  state.waterDrive=stroke(site.waterDrive)
  resumeLine(state,site.lineMotion)
  // A stroke on the first frame can already be timed to a visible bow.
  // Resolve an ID in the fresh fleet rather than retaining a damaged boat.
  state.vault=site.bow==null?null:boats.find(b=>b.id===site.bow)??null
  state.timedCraft=site.timed==null?null:boats.find(b=>b.id===site.timed)??null
  if(!state.vault){state.boatLine=false;state.boatETA=Infinity}
  if(site.wings)eagle.restore(site.wings)
  state.manual=true
}

// Called once after the world clock and actor poses have reset.
export function resumeNeighbours(site,life){
  for(const {id,pose} of site.approach){
    const agent=life.people[id]??life.boats[id-life.people.length]??
      life.riders[id-life.people.length-life.boats.length]
    if(agent?.id===id)Object.assign(agent,pose)
  }
}
