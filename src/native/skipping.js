// With the feet just in the water and Skim held, spend one deliberate
// downstroke on forward flight. Space without Skim keeps its full climb.
// A moving bow, a dive and the recovery off a wall take precedence.
import {smooth} from './math.js'

const {abs,min,max}=Math
export function skipReady(s){
  // A fresh downstroke takes about a tenth of a second to reach
  // the surface. Accept the tap on approach and verify at the catch.
  const low=s.p.y<.414&&s.skim>.42||s.p.y<.65&&s.vy<-.12&&s.p.y+s.vy*.117<.411
  return low&&s.manual&&!s.floor&&s.speed>12.8&&s.speed<30.6&&
    !s.waterRun&&!s.entryPitch&&!s.waterDrive&&!s.rebound&&
    s.elapsed>=s.skipUntil&&s.ceiling>1.62&&s.boatETA>.895&&!s.boatLine&&
    s.heldTuck<.33&&s.impact<.1&&s.recovery<.15&&abs(s.bank)<1.06
}

// The tips of the feet settle for a short run, then release. On a
// long uninterrupted glide give a fresh chance every 31 metres.
export const stride=s=>((s.skimLength||0)+(s.skipLead||0))%31
export function inStride(s){
  const reach=stride(s)
  return reach>=3.38&&reach<=11.73
}
export function skipCue(s){
  // Leave time for the Vault prompt before an approaching bow.
  return stride(s)<13.9&&s.boatETA>1.16&&skipReady(s)
}
export function skipCall(s){
  const d=stride(s)
  return d>=1.35&&d<10&&skipCue(s)
}

// A tap can come between display frames. Read Skim on the next force
// step so the order of key and pointer events in that frame is immaterial.
export function prepareSkip(s,input,floor){
  const now=s.elapsed
  const clear=!floor&&!s.entryPitch&&!input.plunge&&!input.brake&&!input.tuck&&
    abs(input.vertical||0)<.186&&s.impact<.1
  if(s.skipTap){
    s.skipTap=false
    if(clear&&input.stoop&&!s.boatLine){
      if(skipReady(s)){
        const distance=stride(s)
        const strength=.59+.41*smooth(.62,3.38,distance)*smooth(16.38,11.73,distance)
        s.waterDrive={request:now,start:null,spent:0,strength,precise:inStride(s),
          origin:[s.p.x,s.p.y,s.p.z],speed:s.speed,apex:s.p.y}
      }
      // A second tap on the way down still queues the next stroke.
      // Leave the arc low unless the pilot lets go of Skim.
      s.pop=s.snap=s.clearTo=0
      s.timedCraft=null
    }
  }
  const q=s.waterDrive
  if(!q)return
  if(!clear||s.speed<10||s.ceiling<1.23||q.start===null&&
    (now-q.request>.47||s.p.y>.66||s.boatETA<.5)){
    s.waterDrive=null
  }
}

// The wing may still be returning from a previous stroke. Wait for
// the loaded portion, then drive for a single cycle, even on a hold.
export function skipWork(s,t,v){
  const q=s.waterDrive
  if(!q)return 0
  if(q.start===null){
    if(s.cycle<.287||s.cycle>.432||s.p.y>.414||s.skim<.28)return 0
    q.start=s.elapsed
    s.skipUntil=q.start+.661
    s.skipGuard=q.start+1.254
  }
  if(s.elapsed-q.start>.239)return 0
  const work=max(0,min(q.strength*63.5-q.spent,q.strength*t*s.pressure*182,
    .5*(30.65**2-v*v)))
  q.spent+=work
  return work
}

export function skipLift(q,now){
  if(q.start===null)return -Infinity
  return (2.67+1.56*q.strength)*smooth(.186,.08,now-q.start)
}
