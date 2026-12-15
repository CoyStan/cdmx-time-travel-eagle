// Read the *completed* 120 Hz sweep. Targets are earned on the way out
// of a gap, hull or arch. Seeing one up ahead cannot earn a pass.
import {moment} from './encounters.js'
import {clothName} from './washline.js'
const {abs,hypot,max,min,round,sign}=Math

function brushName({kind,net,drapes}){
  if(net)return 'Fishing net'
  if(kind!=='cloth')return kind==='branch'?'Branch clip':'Leaf brush'
  const hem=drapes?.[0]
  return hem?clothName(hem):'Banner brush'
}

export function resetLine(s){
  s.line={
    points:0,total:0,best:0,chain:0,longest:0,unique:0,
    expires:0,label:'',last:-10,id:0,previous:'',gain:0,
    counts:{},moves:new Set(),recent:new Map(),
    hull:null,arch:null,street:null,bend:null,hairpin:null,
    wing:0,water:0,gate:0,brush:0,carve:0,
    hit:0,touch:0,graze:0,dive:0,fastest:0,low:0,
    entered:0,clean:0,broken:-10
  }
}

export function award(s,kind,label,base,key=kind,extra={}){
  const l=s.line,t=s.elapsed
  if(!l||t-l.broken<.42||s.speed<10)return false
  if((l.recent.get(key)||0)>t)return false
  // A completed reversal has its own travel and angle thresholds. A
  // short cooldown lets each alternating bend count at slalom speed.
  l.recent.set(key,t+(kind==='weave'?.57:kind==='skip'?.65:key===kind?1.25:6))
  if(l.recent.size>48)for(const [tag,when] of l.recent)if(when<t)l.recent.delete(tag)
  if(t>l.expires){
    l.chain=l.points=0
    l.moves.clear()
  }
  // Different moves in close succession raise the multiplier. Repeated
  // laps of the same obstacle cannot substitute for a varied route.
  l.moves.add(kind)
  const variety=min(5,l.moves.size)
  const factor=1+min(5,l.chain)*.2+(variety-1)*.25
  const n=round(base*factor/5)*5
  l.points+=n
  l.total+=n
  l.chain++
  l.counts[kind]=(l.counts[kind]||0)+1
  l.longest=max(l.longest,l.chain)
  l.best=max(l.best,l.points)
  l.unique=max(l.unique,l.moves.size)
  l.label=label;l.gain=n;l.last=t;l.expires=t+4.85;l.previous=kind
  const {x,y,z}=s.p
  l.id=moment(s,kind,x,y,z,{label,score:n,chain:l.chain,speed:s.speed,...extra}).id
  return true
}

function snap(s){
  const l=s.line
  if(l.chain&&s.elapsed<l.expires){
    moment(s,'break',s.p.x,s.p.y,s.p.z,{points:l.points})
    l.label='';l.last=s.elapsed
  }
  l.broken=l.expires=s.elapsed
  l.chain=0
  l.moves.clear()
  l.clean=0
}

function vessel(s,l,t){
  const b=s.vault
  let q=l.hull
  if(q&&(!b||b!==q.boat||s.boatETA>.062)){
    l.hull=null
    // One pass with J has one reward. Leave the actual snatch on
    // screen when the tail crosses the same boat a few frames later.
    // A separate timed flap or quay push is still a second move.
    const deliberate=q.manual||q.launch!=null
    const grab=s.lastSnatch
    const transfer=grab&&grab.craft===q.boat.id&&grab.at>=q.at-.331
    if(q.clean&&q.close&&q.minY<3.84&&q.length>1.07&&q.height>.95&&(deliberate||!transfer)){
      const precise=q.manual&&q.minY>1.25
      const label=precise?'Perfect vault':q.launch!=null?'Quay vault':
        !deliberate?'Over the bow':q.boat.length?'Deck vault':'Boat vault'
      if(award(s,deliberate?'vault':'bow',label,precise?235:q.launch!=null?165:85,'boat'+q.boat.id,
        {craft:q.boat.id,precise,launch:q.launch,pass:q.at,peak:q.height,heading:q.boat.a})){
        // The bow wave leaves the crew reeling even on a clean pass.
        q.boat.alarm=max(q.boat.alarm||0,.74)
        if(q.boat.rider)q.boat.rider.alarm=max(q.boat.rider.alarm,.72)
      }
    }
    q=null
  }
  if(!b||s.boatETA>.009||s.p.y>4.48)return
  if(!q){
    const push=s.lastPush
    const launch=push?.chain>0&&push.bow!=null&&push.bow===b.id&&
      s.elapsed-push.at<.47?push.at:undefined
    q=l.hull={boat:b,at:s.elapsed,clean:s.elapsed-l.broken>.34,close:false,
      minY:9,length:0,height:0,manual:s.timedCraft===b&&s.clearTo>=s.elapsed,launch}
  }
  const d=s.p.x-b.x,e=s.p.z-b.z
  const side=d*Math.cos(b.a)-e*Math.sin(b.a)
  if(abs(side)<b.size*.75)q.close=true
  q.length+=s.speed*t
  q.minY=min(q.minY,s.p.y);q.height=max(q.height,s.p.y)
}

function thread(s,l,t){
  if(s.under){
    if(!l.arch)l.arch={at:s.elapsed,clean:s.elapsed-l.broken>.21,length:0}
    l.arch.length+=s.speed*t
  }else if(l.arch){
    const q=l.arch
    if(q.clean&&q.length>2.1)award(s,'span','Under the bridge',125,'span'+round(s.p.x/14)+'/'+round(s.p.z/14),{pass:q.at})
    l.arch=null
  }
  const gap=s.gapLeft+s.gapRight
  const tight=gap<3.18&&max(s.gapLeft,s.gapRight)<1.95&&s.tuck>.43
  if(tight){
    const q=l.street??={length:0,at:s.elapsed,closest:gap,manual:false,clean:true}
    q.exit=s.elapsed+.194
    q.closest=min(q.closest,gap)
    q.length+=s.speed*t
    if(s.heldTuck>.64)q.manual=true
  }else if(l.street&&s.elapsed>l.street.exit){
    const q=l.street
    if(q.clean&&q.length>2.61)award(s,'thread',q.manual?'Threaded tuck':'Narrow escape',q.manual?190:110,
      'gap'+round(s.p.x/12)+'/'+round(s.p.z/12),{pass:q.at,metres:q.length,manual:q.manual})
    l.street=null
  }
}

// The second half of an S turn earns the move. A twitch of the stick,
// a bank without a change of course, a long circle and the forced roll
// after a collision all leave the counter alone. Track is unwrapped.
function weave(s,l,h,d){
  if(h<14.2||s.altitude>3.46||s.waterRun||s.impact>.15||s.elapsed-l.graze<.22){
    l.bend=null
    return
  }
  let q=l.bend
  if(q&&s.elapsed-q.end>.51)q=l.bend=null
  const side=sign(s.bank)
  if(abs(s.bank)<.33||s.turn*side<.24)return
  if(!q||q.side!==side){
    const prior=q?.set&&s.elapsed-q.set<1.48?q:null
    q=l.bend={side,at:s.elapsed,from:s.track,peak:0,length:0,end:0,set:0,link:prior?.at,
      held:0,folded:0,firstHeld:prior?prior.held/prior.length:0,
      firstFold:prior?.folded||0,firstLength:prior?.length||0}
  }
  q.end=s.elapsed
  if(q.set)return
  q.peak=max(q.peak,abs(s.bank))
  q.length+=d
  if(s.heldTuck>.63){q.held+=d;q.folded+=d*s.tuck}
  const turn=side*(s.track-q.from)
  if(turn<.275||q.peak<.58||q.length<4.34)return
  q.set=s.elapsed
  if(q.link!=null){
    // Measure the whole S. A short clearing stroke over a porter can
    // open the wrists on one side even with the grip held throughout.
    const manual=min(q.firstHeld,q.held/q.length)>.69&&
      q.firstFold+q.folded>.49*(q.firstLength+q.length)
    award(s,'weave',manual?'Tucked weave':'Low weave',manual?195:145,'weave',{pass:q.link,side,turn,bank:q.peak,manual})
  }
}

// Reward the release, after the outgoing line is visible. A tight bank
// by itself, an impact which bounced the bird back, or circling on the
// same thumb hold cannot earn another reversal.
function hairpin(s,l,h,d){
  const now=s.elapsed
  if(h<11.8||s.waterRun||s.entryPitch||s.impact>.12||l.graze>0&&now-l.graze<.23){
    l.hairpin=null
    return
  }
  const side=sign(s.turn)
  // The tail can briefly swing the other way to level with a bank.
  // It is the end of this move, even while the wing is still loaded.
  const pull=s.pivot>.083&&abs(s.turn)>.217&&!s.settleTurn
  let q=l.hairpin
  if(pull&&(!q||q.side!==side)){
    q=l.hairpin={side,at:now,x:s.p.x,y:s.p.y,z:s.p.z,angle:s.track,
      v:h,width:0,swing:0,length:0,peak:0,level:0,release:0}
  }
  if(!q)return
  const angle=q.side*(s.track-q.angle),duration=now-q.at
  if(pull){
    q.release=0
    q.level=max(q.level,s.pivot)
    q.peak=max(q.peak,abs(s.bank))
    q.length+=d
    q.swing=max(q.swing,angle)
    if(!q.apex&&angle>=Math.PI/2)q.apex=[s.p.x,s.p.y,s.p.z]
    const x=s.p.x-q.x,z=s.p.z-q.z
    q.width=max(q.width,abs(x*Math.cos(q.angle)-z*Math.sin(q.angle)))
    return
  }
  if(!q.release)q.release=now
  if(now-q.release<.078)return
  l.hairpin=null
  if(duration>1.63||q.level<.78||q.length<9||q.peak<.865||q.swing<2.57||
    q.swing>3.67||q.width>15.6||abs(Math.PI-angle)>.382)return
  award(s,'hairpin','Power turn',265,'hairpin',{
    start:q.at,entry:[q.x,q.y,q.z],apex:q.apex,heading:q.angle,side:q.side,
    turn:angle,width:q.width,bank:q.peak,incoming:q.v,outgoing:h
  })
}

function skip(s,l){
  const q=s.waterDrive,now=s.elapsed
  if(!q||q.start===null)return
  q.apex=max(q.apex,s.p.y)
  if(l.graze>q.request||s.impact>.1)q.dirty=true
  if(now-q.start<.342)return
  s.waterDrive=null
  if(q.dirty||q.spent<8||q.apex<.47||s.speed<q.speed+.48)return
  const bloom=q.blossom!=null
  const label=bloom?'Flower skip':q.precise?'Perfect skip':'Water skip'
  award(s,'skip',label,(q.precise?155:90)+(bloom?190:0),'skip',{
    entry:q.origin,incoming:q.speed,outgoing:s.speed,peak:q.apex,
    start:q.start,work:q.spent,precise:q.precise,blossom:q.blossom,torn:q.torn
  })
}

export function traceStep(s,t){
  const l=s.line,now=s.elapsed,h=hypot(s.vx,s.vz),d=h*t
  const damaged=l.hit!==s.hitCount||l.touch!==s.touches
  const grazed=l.wing!==s.wingHits
  if(damaged||grazed){
    for(const q of [l.hull,l.arch,l.street])if(q)q.clean=false
    const split=s.lastWreck
    // Splitting a hull costs momentum immediately, but a fast, committed
    // break can link into the next skim. A person or masonry still ends it.
    if(damaged&&split&&split.at===now&&s.lastHit?.grade==='wreck'&&l.touch===s.touches){
      l.clean=0
      award(s,'split','Hull split',135,'wreck'+split.craft,{craft:split.craft,closing:split.closing})
    }else if(damaged)snap(s)
    l.hit=s.hitCount;l.touch=s.touches;l.wing=s.wingHits
    l.graze=now
  }
  if(now>l.expires)l.chain=0
  if(s.waterDrive)skip(s,l)
  hairpin(s,l,h,d)
  weave(s,l,h,d)
  if(s.waterRun){
    l.street=l.hull=l.arch=null
    l.gate=l.water=l.carve=l.dive=l.clean=0
    return
  }
  const flight=s.lastBreach
  if(flight&&flight.id!==l.breach){
    l.breach=flight.id
    if(flight.clean&&flight.deepest>.46&&flight.metres>3.4){
      if(flight.craft!=null){
        const n=flight.keels?.length||1
        const title=n===1?'Under the keel':n===2?'Double passage':n+' keels'
        award(s,'keel',title,215+160*(n-1),'boat'+flight.craft,
          {craft:flight.craft,pass:flight.start,count:n})
      }
      if(flight.reverse)award(s,'reversal',flight.craft!=null?'Keel turn':'Deep turn',flight.precise?295:210,
        'reversal',{turn:flight.turn,depth:flight.deepest,craft:flight.craft})
      const name=flight.reverse?(flight.precise?'Perfect return':'Deep turn'):
        flight.keels?.length>1?flight.keels.length+' keels · '+(flight.precise?'perfect':'breach'):
        flight.precise?'Perfect breach':flight.boost?'Rising stroke':'Clean breach'
      award(s,'rise',name,flight.precise?200:flight.boost?145:95,'rise',{metres:flight.metres})
    }
  }
  if(h>12&&s.altitude<2.15){
    l.low+=d;l.clean+=d
    l.fastest=max(l.fastest,h)
  }else l.clean=0
  vessel(s,l,t)
  thread(s,l,t)
  if(s.skim>.52&&h>12){
    const old=l.water
    l.water+=d
    const gate=l.gate?l.gate+40:12
    if(old<gate&&l.water>=gate){
      l.gate=gate
      award(s,'skim','Water skim',gate===12?60:90)
    }
    if(abs(s.bank)>.39&&s.wingDip>.04){
      l.carve+=d
      if(l.carve>2.41){
        award(s,'carve','Wingtip carve',150,'carve'+sign(s.bank),{side:sign(s.bank)})
        l.carve=-14
      }
    }else if(l.carve>0)l.carve=0
  }else if(s.altitude>.64||h<7){
    l.gate=l.water=l.carve=0
  }
  if(s.lastBrush&&s.lastBrush.at>l.brush&&now-s.lastBrush.at>.25){
    l.brush=s.lastBrush.at
    if(now-l.graze>.42&&s.lastBrush.side&&h>14){
      const kind=s.lastBrush.kind
      const name=brushName(s.lastBrush)
      // One spray cannot be farmed by hovering in it. Flying fast
      // enough to reach a different material must still count it.
      const family=kind==='cloth'?(s.lastBrush.net?'net':'cloth'):'canopy'
      const {x,z}=s.lastBrush
      award(s,'graze',name,75,family+round(x/10)+'/'+round(z/10),{medium:family,side:s.lastBrush.side})
    }
  }
  if(s.vy< -7.5){
    l.dive=max(l.dive,-s.vy)
    l.entered=now
  }else if(l.dive>0&&now-l.entered>2.4)l.dive=0
  if(l.dive>15&&s.altitude<2.3&&abs(s.vy)<2.4&&s.speed>24){
    if(now-l.graze>.56)award(s,'swoop','Low pull-out',175)
    l.dive=0
  }
}
