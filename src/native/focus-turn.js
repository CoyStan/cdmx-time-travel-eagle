// Use the real stick while time is stretched. A loaded outer wing can
// spend speed to cut a much shorter arc. The pilot chooses the direction,
// depth and exit heading. Scoring reads the completed track, not keys.
import {smooth} from './math.js'
import {award} from './lines.js'

const {min,max,abs,hypot,sign,atan2,sin,cos,PI}=Math

export function resetTurn(s){
  s.focusTurn=s.focusAxis=s.focusSweep=s.focusBend=s.focusCount=s.focusHand=0
  s.focusExit=-1
  s.corner=s.lastCorner=null
}
export function tightRate(s,v){
  return min(5.83,139/max(1,v))*(1-.123*s.tuck)
}
export function focusInput(s,input,dt,floor){
  const steer=input.steer||0
  // The shoulder can stay under load when the free turn is spent.
  // Keep the actual slow-time bank available to the chase.
  s.focusHand=input.focus&&!input.plunge&&!input.brake?-steer:0
  // Focus can be held a moment before the wrist meets a quay. Let
  // the bank take the pressure first, tight turn as the stone ends.
  // Changing side still peels away immediately.
  const face=s.wallAim
  const pressing=input.stoop&&face?.wet&&steer*face.side>.234&&
    face.eta<.267&&(face.closing>1.2||face.first<.16&&face.clear<.935&&face.end>=0)&&
    abs(input.vertical||0)<.51&&!s.corner
  const load=input.focus&&!s.waterRun&&!input.plunge&&!input.brake&&!s.resting&&!s.entryPitch&&!s.wall&&!pressing&&
    s.impact<.164&&abs(s.slope)<.94?
    smooth(.218,.867,abs(steer))*smooth(8.9,14.1,s.speed)*smooth(33,12,s.p.y-floor):0
  const k=-Math.expm1(-(load>s.focusTurn?49:65)*dt)
  s.focusTurn+=k*(load-s.focusTurn)
  s.focusAxis+=k*(-load*sign(steer)-s.focusAxis)
  if(s.focusTurn<.0001)s.focusTurn=s.focusAxis=0
  if(load>.152)s.focusExit=s.elapsed+.145
  s.focusBend=load
}
export function judgeTurn(s,dt){
  const speed=hypot(s.vx,s.vz),active=s.focusBend>.252,now=s.elapsed
  let q=s.corner
  const dir=sign(s.focusAxis)
  if(s.waterRun||s.entryPitch||s.impact>.1||s.resting||s.wall||speed<10||
    q&&q.touches!==s.hitCount+s.wingHits+s.touches){
    s.corner=null;s.focusSweep=0
    return
  }
  if(q&&active&&dir!==q.dir){
    s.corner=q=null
    s.focusSweep=0
  }
  if(active&&dir&&!q){
    q=s.corner={at:now,dir,x:s.p.x,y:s.p.y,z:s.p.z,angle:s.track,track:s.track,
      v:speed,bank:0,length:0,peak:0,min:speed,low:s.altitude,swing:0,
      touches:s.hitCount+s.wingHits+s.touches}
  }
  if(!q)return
  q.swing+=q.dir*atan2(sin(s.track-q.track),cos(s.track-q.track))
  q.track=s.track
  q.low=min(q.low,s.altitude)
  q.min=min(q.min,speed)
  q.bank=max(q.bank,abs(s.bank))
  q.peak=max(q.peak,s.focusTurn)
  if(!q.apex&&q.swing>PI*.25)q.apex=[s.p.x,s.p.y,s.p.z]
  s.focusSweep=q.swing
  if(active){
    q.release=0
    q.length+=speed*dt
    return
  }
  if(!q.release)q.release=now
  if(now-q.release<.066)return
  s.corner=null;s.focusSweep=0
  if(q.inherited)return
  const turn=q.swing
  const quarter=abs(turn-PI*.5)<.394,half=abs(turn-PI)<.478
  if(q.peak<.71||q.bank<.59||q.low>11.3||q.min<10.84||
    !(quarter||half)||q.length<3.3||q.length>turn*9.02)return
  const extra={start:q.at,entry:[q.x,q.y,q.z],apex:q.apex,heading:q.angle,side:q.dir,
    turn,metres:q.length,incoming:q.v,outgoing:speed,bank:q.bank,reverse:half}
  s.lastCorner={...extra,at:now}
  s.focusCount++
  award(s,'corner',half?'Focus reversal':'Focus turn',half?305:235,'corner',extra)
}
