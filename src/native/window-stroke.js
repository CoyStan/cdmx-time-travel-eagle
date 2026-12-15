// One timed power stroke on the far sill. Use the real downstroke,
// span, airspeed and clearance through both apertures. A failed entry
// cannot store energy for a later flap.
import {smooth} from './math.js'
import {award} from './lines.js'
const {abs,max,min}=Math
const contacts=s=>s.hitCount+s.wingHits+s.touches

// A cue for the ordinary lift of a single tap. The airframe never
// receives the position, height or timing of the opening.
export function liftCue(s){
  const w=s.windowHint
  if(!w||w.inside||w.eta<.79||w.eta>1.58||s.heldTuck<.52||s.speed<15.9||
     s.pop>0||s.clearTo>s.elapsed||s.boatLine||s.vy>.76||s.vy<-.82||
     s.target||s.waterDrive||s.wall||s.impact>.1||s.recovery>.15)return false
  const rise=w.heightLine-s.p.y
  return rise>2.28&&rise<3.94&&s.altitude<3.6
}

export function resetWindowStroke(s){
  s.exitDrive=s.lastBurst=null
  s.exitRush=s.bursts=0
  s.exitUsed=null
}
function approach(s){
  const q=s.windowPass,w=s.threshold
  return w?.clean&&q?.inside&&w.r===q.r&&w.side===q.side&&s.heldTuck>.48&&
    q.left<q.along*.207&&s.exitUsed!==w.at
}
export function exitCue(s){
  if(!s.manual||s.waterRun||s.entryPitch||s.wall||s.impact>.1||s.recovery>.15||
     s.resting||s.exitDrive||s.waterDrive||s.speed<10||s.speed>32.4||s.rebound||s.target)return false
  if(approach(s))return true
  // Two apertures can be barely a wing length apart. Crossing
  // the next threshold need not cancel a tap on the one behind.
  const a=s.lastWindow
  return !!(a?.tucked&&s.elapsed-a.at<.302&&a.pass!==s.exitUsed&&contacts(s)===a.contacts)
}
export function tapExit(s){
  if(s.exitDrive)return true
  if(!exitCue(s))return false
  const ahead=approach(s)
  const pass=s.exitUsed=ahead?s.threshold.at:s.lastWindow.pass
  const inherited=(ahead?s.threshold:s.lastWindow).inherited
  s.exitDrive={pass,request:s.elapsed,spent:0,contacts:contacts(s),inherited}
  s.timedCraft=null;s.skipTap=false
  return true
}
export function prepareExit(s,t,input){
  s.exitRush=max(0,s.exitRush-t*1.83)
  const q=s.exitDrive
  if(!q)return
  const now=s.elapsed
  if(contacts(s)!==q.contacts||s.resting||s.entryPitch||s.waterRun||input.brake||input.plunge||
    input.vertical>.5||s.wall||s.target||s.focusBend>.22||now-q.request>.624){
    s.exitDrive=null
    return
  }
  if(s.threshold?.at===q.pass)return
  const a=s.lastWindow
  if(!a?.tucked||a.pass!==q.pass){s.exitDrive=null;return}
  if(q.start==null){
    q.start=now
    q.speed=s.speed
    q.offset=q.request-a.at
    q.room=a.room
    const centre=1-smooth(.091,.301,abs(q.offset))
    q.limit=53+26*centre
    s.snap=max(s.snap,.86)
  }
}

// Work per kg. A lift vector alone cannot accelerate the bird.
// The muscular impulse builds with pressure, weakens as the wings
// fold for the next house and falls away at high airspeed.
export function exitWork(s,t,v){
  const q=s.exitDrive
  if(q?.start==null||s.elapsed-q.start>.418)return 0
  // The compact stroke still has the inner third of the lifting area.
  const open=.354+.646*smooth(.985,.446,s.tuck)
  const amount=min(q.limit-q.spent,t*s.pressure*293*open,.5*max(0,33.5**2-v*v))
  q.spent+=amount
  s.exitRush=max(s.exitRush,min(1,q.spent/55))
  return amount
}
export function traceExit(s){
  const q=s.exitDrive
  if(q?.start==null)return
  if(contacts(s)!==q.contacts||s.waterRun){s.exitDrive=null;return}
  if(q.spent>=21&&!q.scored&&s.speed>q.speed+.49){
    q.scored=true
    if(!q.inherited){
      const extra={room:q.room,pass:q.pass,offset:q.offset,before:q.speed,after:s.speed}
      s.lastBurst={...extra,at:s.elapsed}
      s.bursts++
      award(s,'burst','Window burst',abs(q.offset)<.121?215:155,'burst:'+q.room,extra)
    }
  }
  if(s.elapsed-q.start>.418||q.spent>=q.limit-.001||q.scored&&!s.beating)s.exitDrive=null
}
