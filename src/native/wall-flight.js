// One physical wall, seen from the bird. Read in the local coordinates
// of the collision boxes, so this also works on a curved or oblique quay.
import {smooth} from './math.js'
import {award} from './lines.js'
import {moment} from './encounters.js'
import {intersect,railFace} from './clearance.js'
const {sin,cos,abs,min,max,sqrt,hypot}=Math
const clamp=(x,a=0,b=1)=>min(b,max(a,x))
const reach=.592
const impulseSpeed=5.14,boostLimit=33.8
// Real chord of the folded wing, including the trailing primary that
// can still meet an edge just behind the breast on a steep crossing.
const trailing=.39,leading=.43
const breast=.219
// While gliding on the wrist the weight comes off well before the
// outermost finger. A deliberate beat can still spend the longer chord.
const loadChord=.115

// One continuous bank can load a steep corner once. In a recess
// the tangent may immediately meet a second face head-on. A fresh
// bank or an actual launch can commit to that turn. The first
// button press cannot turn two square hits into an instant U-turn.
export function secondCorner(s,nx,nz){
  const q=s.lastPress
  return q?.turnHand!==undefined&&q.turnHand===s.handAt&&s.elapsed-q.at<.219&&
    q.nx*nx+q.nz*nz<.669&&!(s.lastPush?.at>=q.at)&&q.hits===s.hitCount+s.wingHits+s.touches
}
export function resetWalls(s){
  s.wall=s.wallAim=s.sidePush=s.lastPush=s.lastPress=s.wallPalm=s.lastPalm=s.wallLeave=null
  s.wallMetres=s.wallDistance=s.wallView=s.wallRush=s.pushCount=s.rebounds=s.mostRebounds=0
  s.wallTap=s.pushUntil=s.wallUntil=s.shearOff=s.fleckAt=s.unloadUntil=-1
  s.handSide=0;s.handAt=-1;s.flickSide=0;s.flickUntil=-1
  s.unloadSide=0
  s.inheritedTap=false
}

function recentFace(s){
  const a=s.wallPalm
  if(!a||s.elapsed-a.at>.174||s.lastPush&&s.lastPush.at>=a.at)return null
  const gap=a.skin+(s.p.x-a.x)*a.nx+(s.p.z-a.z)*a.nz
  return gap<a.reach?a:null
}

// The glide solver already paid for this contact. The detailed skin
// sweep still bends the feathers on it. Only a tip on this very plane
// can share the load. A projecting jamb, a rail or the other hand gets
// its own collision, as does the breast even during a successful ride.
export function plantedTip(s,o,side,tip){
  const palm=s.wallPalm
  if(!palm||palm.side!==side||s.elapsed-palm.at>.118||!railFace(o)||o.round||o.crossing)return false
  if(loaded(s,palm,o,tip))return true
  // The last primary may still carry the outgoing face when the
  // leading edge has reached a recessed course. Only that one
  // sample of real contact can support the trailing finger.
  const prior=s.lastPalm
  if(!prior||s.wall?.side!==side||prior.side!==side||
    !(prior.at<palm.at&&palm.at<=s.elapsed&&s.elapsed-prior.at<=.014)||
    prior.nx*palm.nx+prior.nz*palm.nz<.995||palm.skin<prior.skin+.042||
    abs((tip.x-prior.x)*prior.nz-(tip.z-prior.z)*prior.nx)>.85)return false
  return loaded(s,prior,o,tip)
}

function loaded(s,palm,o,tip){
  const {nx,nz,skin,x,z}=palm
  if(!s.wall&&(s.vx*nx+s.vz*nz< -1.56||abs(s.carveSide)<.046))return false
  const u=abs(nx*o.c-nz*o.s),v=abs(nx*o.s+nz*o.c)
  if(max(u,v)<.984)return false
  const depth=(x-o.x)*nx+(z-o.z)*nz-u*o.w-v*o.d
  if(abs(depth-skin)>.039)return false
  const toFace=(tip.x-x)*nx+(tip.z-z)*nz+skin
  // An unskinned spar uses the full 91 mm probe. A packed primary
  // normally returns the closer 42 mm support instead.
  if(abs(toFace)>.09101)return false
  if(tip.y>=palm.lo-.069&&tip.y<=palm.hi+.069)return true
  // A stacked course with the same normal can be joined to a tall
  // upper panel at a sill. Keep the sweep on the same measured plane.
  return !!s.wall&&o.hi-o.lo>.64&&min(palm.hi,o.hi)>=max(palm.lo,o.lo)-.01&&
    tip.y>=o.lo-.069&&tip.y<=o.hi+.069&&max(o.w,o.d)>1.14
}

export function wallCue(s){
  if(s.slide)return true
  const a=s.wallAim||s.sidePush
  if(s.hitTime>s.elapsed||s.waterRun||s.impact>.21||
    s.elapsed<s.pushUntil&&(!a||a.side===s.lastPush?.side||s.elapsed-s.lastPush.at<.073))return false
  return !!s.wall||!!s.sidePush||!!(a&&a.eta<.273&&a.closing>1.3)
}

// Consume an edge, never a hold. A tap on the approach is buffered until
// the banking wrist actually reaches the face. An ordinary flap, vault
// or water skip is unchanged away from that face.
export function wallTap(s){
  if(s.wallChoice||s.rushFace&&!s.slide&&!(s.lastSlide?.edgeUntil>=s.elapsed)&&
     !s.slidePeek&&!wallCue(s)){
    const grip=s.wallChoice||s.rushFace
    grip.tap=true
    return true
  }
  if(s.knock){
    s.knock.tap=s.elapsed
    return true
  }
  // When banking into a second face the trailing heel and the
  // approaching foot can both claim this tap. Beyond the reach of
  // the open wing, put it on the new foot. No impulse until it lands.
  const old=s.lastSlide,a=s.wallAim
  if(!s.slide&&old?.edgeUntil>=s.elapsed&&!old.rolled&&old.side&&
     old.hits===s.hitCount+s.wingHits+s.touches&&s.heldTuck>.43&&
     s.handSide===old.side&&a?.side===old.side&&a.solid!==old.solid&&
     a.closing>1.3&&a.eta<.197&&a.nx*old.nx+a.nz*old.nz>.79&&wallCue(s)&&
     (s.p.x-old.x)*old.tx+(s.p.z-old.z)*old.tz>1.41)
    old.edgeUntil=-1
  if(s.slide||s.lastSlide?.edgeUntil>=s.elapsed){
    s.toeTap=s.elapsed+.12
    s.tapSide=(s.slide||s.lastSlide).side
    s.skipTap=false;s.timedCraft=null;s.waterDrive=null
    return true
  }
  const toe=s.slidePeek
  if(toe?.side&&toe.eta<.164&&toe.closing>1.1&&s.hitTime<=s.elapsed&&
     (!s.lastPush||toe.side!==s.lastPush.side||s.elapsed>=s.pushUntil)){
    s.toeTap=s.elapsed+min(.191,toe.eta+.052)
    s.tapSide=toe.side
    s.skipTap=false;s.timedCraft=null;s.waterDrive=null
    return true
  }
  if(!wallCue(s)&&(!recentFace(s)||s.hitTime>s.elapsed||s.elapsed<s.pushUntil))return false
  s.pushSide=(recentFace(s)||s.wallAim||s.sidePush).side
  s.inheritedTap=false
  s.wallTap=s.elapsed+.28
  s.skipTap=false;s.timedCraft=null;s.waterDrive=null
  s.snap=.29
  return true
}

function flecks(s,a,load){
  const {p,vx,vy,vz}=s
  const {nx,nz,tx,tz,side,skin,solid}=a
  const y=clamp(p.y-.123,solid.lo+.046,solid.hi-.045)
  const shift=clamp(0,a.first,a.end)
  moment(s,'scuff',p.x-nx*skin+tx*shift,y,p.z-nz*skin+tz*shift,{surface:'wall',fixed:true,side,nx,ny:0,nz,
    wet:a.wet,run:hypot(vx,vz),tx,tz,lo:solid.lo,hi:solid.hi,
    behind:shift-a.first,ahead:a.end-shift,
    force:load,closing:max(1,a.closing),vx,vy,vz})
  s.fleckAt=s.elapsed+.069
}

// Work at a push is finite. Reaching a second wall quickly earns a
// stronger rebound. The outward pitch of the launch belongs to the
// pilot: bank into the wall for a shallow push or away for a cutback.
function launch(s,a,ride,input,t,moving,dt){
  const {vx,vz,p,elapsed:now}=s
  const {side,nx,nz,tx,tz}=a
  const h=hypot(vx,vz)
  const prior=s.lastPush
  const linked=prior&&now-prior.at<3.46&&ride.hits===prior.hits&&
    nx*prior.nx+nz*prior.nz<.57
  const chain=linked?prior.chain+1:1
  const momentum=linked?(prior.momentum??prior.chain)+1:1
  const gain=impulseSpeed+min(momentum-1,3)*.68+smooth(.33,3.1,ride.metres)*.95
  const next=max(h,min(boostLimit,h+gain))
  const angle=clamp(.548-.184*side*(input.steer||0),.332,.732)
  // A two metre alley gives us only a few metres of forward travel
  // on a full cross-canal push. Keep the speed and send more of it
  // down the street. A hard cutback can still choose a steeper angle.
  const fly=.364-.19*angle
  const out=min(angle,max(.072,a.across/(next*fly)))
  const along=sqrt(1-out*out)
  s.vx=(tx*along+nx*out)*next
  s.vz=(tz*along+nz*out)*next
  s.work+=.5*(next*next-h*h)
  s.dx+=(s.vx-vx)*t*.5
  s.dz+=(s.vz-vz)*t*.5
  const inherited=s.inheritedTap
  s.inheritedTap=false
  if(!inherited){
    s.pushCount++
    s.rebounds=chain
    s.mostRebounds=max(s.mostRebounds,chain)
  }
  s.wallTap=-1;s.pushUntil=now+.296;s.shearOff=now+.186
  s.wallRush=1
  s.bankRate=clamp(s.bankRate+side*5.31,-7.18,7.18)
  const bow=null
  const crossing=a.across/(next*out)
  const metres=ride.metres-(ride.incoming||0)
  s.lastPush={side,x:p.x,y:p.y,z:p.z,at:now,nx,nz,before:h,after:next,metres,
    chain:inherited?0:chain,momentum,hits:ride.hits,bow:bow?.id,lifted:!!(bow||a.overBow),
    bracing:crossing<.763,braceUntil:a.across<Infinity?now+min(1.27,crossing+.152):-1}
  flecks(s,a,.78)
  if(!inherited)award(s,'push',chain>1?'Rebound ×'+chain:'Wall push',175+min(4,chain-1)*52,
    'push:'+s.pushCount,{side,nx,nz,metres,before:h,after:next,streak:chain,bow:bow?.id})
  s.wall=s.wallAim=null
}

// A tucked wrist arrives at the body sweep on a shallow, unbanked
// pass. Only an actual hit on a broad face starts this run. The face
// absorbs the closing speed. Keep all existing tangent and lift, with
// no shove across the street and no searching for a better route.
export function grazeWall(s,hit,o,input){
  if(o.kind!=='wall'||hit.ny||o.round||o.crossing||o.craft||o.actor||
    !s.manual||!s.instinct||!input.tuck||input.stoop||input.plunge||input.focus||input.brake||
    abs(input.steer||0)>.046||abs(input.vertical||0)>.16||s.heldTuck<.83||
    s.windowPass||s.entryPitch||s.waterRun||s.resting||s.target||s.wall&&!s.wall.graze||s.impact>.087||
    s.elapsed<s.pushUntil||s.wallTap>=s.elapsed||abs(s.vy)>6.4||abs(s.bank)>.27||abs(s.turn)>.12)return false
  const {vx,vz,p,elapsed:now}=s
  const {nx,nz}=hit
  const closing=-(nx*vx+nz*vz),h=hypot(vx,vz)
  // Feather-light contacts below the ordinary strike threshold do
  // not commit a wrist. Let a fully loaded one finish across a seam.
  if(h<10.6||closing<1.41&&!s.wall?.graze||closing<=0||closing/h>.188||o.hi-o.lo<1.12||o.lo>p.y||o.hi<p.y+.12)return false
  const u=abs(nx*o.c-nz*o.s),v=abs(nx*o.s+nz*o.c)
  const across=u*o.w+v*o.d,span=u*o.d+v*o.w
  const side=nx*vz-nz*vx>0?1:-1
  const tx=-nz*side,tz=nx*side
  const ahead=(o.x-p.x)*tx+(o.z-p.z)*tz
  const gap=(p.x-o.x)*nx+(p.z-o.z)*nz-across
  const recent=s.lastPress
  const along=recent?.graze&&recent.side===side&&now-recent.last<.061&&
    recent.hits===s.hitCount+s.wingHits+s.touches&&recent.nx*nx+recent.nz*nz>.968
  // Only an already loaded wrist can meet the rounded end of a
  // neighbouring course. Follow its real swept normal for this step.
  const seam=along&&max(u,v)>.995&&max(o.w,o.d)>1.32
  if((!seam&&(max(u,v)<.99999||span<1.32||ahead-span>0||ahead+span<.42))||
    gap<.38||gap>.402)return false
  const face={solid:o,nx,nz,tx,tz,side,gap,skin:gap,clear:gap,first:ahead-span,end:ahead+span,
    eta:0,closing,wet:false,graze:true}
  const ride=along?recent:{at:now,side,metres:0,hits:s.hitCount+s.wingHits+s.touches,
    folded:true,graze:true,awarded:false}
  ride.last=now;ride.nx=nx;ride.nz=nz
  ride.load=max(ride.load||0,closing)
  s.vx+=nx*closing;s.vz+=nz*closing
  s.brakingWork+=.5*closing*closing
  s.wall=s.lastPress=ride
  s.wallAim=face
  s.lastPalm=s.wallPalm
  s.wallPalm={side,nx,nz,skin:gap,lo:o.lo,hi:o.hi,reach:.997,x:p.x,z:p.z,at:now}
  s.wallUntil=now+.172
  s.wallDistance=ride.metres
  if(!along||now>s.fleckAt)flecks(s,face,.405)
  return true
}

// The shoulder can reach the side of a doorway before the velocity
// has turned. Read a real exposed face within the deployed wingspan.
// A steer pressed at the last instant supplies the missing direction.
// A neutral tucked hand must wait for an actual graze at the body.
export function readWall(s,t,input,floor,list){
  const prior=s.wall,last=s.wallAim,tap=s.wallTap
  const steer=input.steer||0,now=s.elapsed
  const sign=abs(steer)>.255?Math.sign(steer):0
  // The kick only unloads an uninterrupted inward bank. A pilot
  // who rolls off it or calls the other side gets the tail back
  // immediately, including a change of mind in the first wingbeat.
  if(s.shearOff>now&&(!sign||sign!==s.handSide||sign!==s.lastPush?.side||input.focus))
    s.shearOff=-1
  // Keep the reaching foot out for the tail of a quick bank.
  // Turning the other way, releasing a planted foot or entering a
  // room spends this gesture. Nothing can reach around a corner.
  if(sign||input.tuck||input.stoop||input.brake||input.vertical||s.impact>.13||
     s.windowPass||s.knock||s.wall||s.slide||s.target||s.carry){
    s.flickUntil=-1
  }else if(s.handSide&&now-s.handAt>.044&&s.flickPress>.62){
    s.flickSide=s.handSide
    s.flickUntil=now+0.235
  }
  s.flickPress=abs(steer)
  if(sign&&s.handSide!==sign)s.handAt=now
  s.handSide=sign
  approachWall(s,t,input,floor,list)
  // Releasing a loaded wing or asking for the opposite bank must beat
  // a *new* catch on the receding wall. Space can still spend the last
  // few milliseconds of pressure while the player changes banks.
  if(s.wallLeave||now<s.unloadUntil&&sign===s.unloadSide&&tap<now)return
  // A new bank away can peel straight off a glancing catch. On a
  // head-on turn the pilot's original bank may already point away.
  if(prior&&prior.pressed&&sign===-prior.side&&tap<now){
    s.wall=null
    return
  }
  const hold=prior&&last?.catch&&now-prior.at<.213
  if((!sign&&!hold&&tap<now)||s.windowPass||s.waterRun||s.entryPitch||s.resting||
     input.plunge||input.brake||abs(input.vertical||0)>.528||
     abs(s.vy)>8.7||s.impact>.21||s.speed<10.3)return
  const {vx,vz,p}=s,h=hypot(vx,vz)
  if(h<9.4)return
  // In a reversal the loaded hand can still be leaving the old face
  // after the pilot calls the new bank. Count that part of the same
  // stroke from the last real contact, never longer than a tenth.
  const palm=s.wallPalm
  const roll=sign&&palm?.side===-sign&&palm.at>s.handAt?
    min(palm.at,s.handAt+.104):s.handAt
  const fresh=sign&&now-roll<.346
  const from=s.lastPush
  const linking=from&&sign===-from.side&&now-from.at<1.36&&
    from.hits===s.hitCount+s.wingHits+s.touches
  const extended=hold||fresh||tap>=now
  let choice,score=Infinity
  // Drawing the elbow back after a late bank used to remove 16 cm
  // of reach in a single step. At a return that could load a completely
  // different face a frame earlier. Fold continuously over the last arc.
  const stretch=tap>=now?1:fresh?smooth(.346,.306,now-roll):0
  const r=hold?1.122:.729+.163*stretch
  const wet=floor<.051&&p.y<2.23
  function test(o,nx,nz,gap,span){
    if(gap<.308||gap>r+max(.04,h*t))return
    // A tall, thin projecting wall can briefly carry the wrist. Keep
    // posts, parapets and the narrow end of a wall out of this catch.
    const narrow=span<1.14
    if(narrow&&(span<=.821||o.hi-o.lo<=2.21||span<=min(o.w,o.d)*2.53||(!fresh&&!hold)))return
    const closing=-(vx*nx+vz*nz)
    if(gap>r+max(0,closing)*t||closing<-(hold?5.8:1.55))return
    const along=nx*vz-nz*vx
    const across=abs(along)/h
    const joined=last&&last.nx*nx+last.nz*nz>.9
    const oppositeBank=linking&&nx*from.nx+nz*from.nz<-.85&&along*sign>0
    // Nearly square to a face, a fully rolled bird can still set the
    // outside hand for a short time after the initial wrist extension.
    // The steering hand, actual roll and closing speed must all agree.
    const committed=!fresh&&sign&&now-roll<.498&&sign*steer>.74&&-sign*s.bank>.599&&
      closing>9.6&&across<.34&&!prior&&!linking
    if((!extended&&!oppositeBank&&!committed||secondCorner(s,nx,nz))&&across<.55)return
    // The hand that reaches the wall is the outside hand of a late
    // corner. A grazing approach already has an unambiguous tangent.
    const outside=committed||(fresh&&across<.34)
    const side=hold&&joined?last.side:outside?-sign:Math.sign(along)
    if(!side||s.lastPush?.side===side&&now<s.pushUntil)return
    // Unwind a late turn on the outside wrist. The bank can already
    // point away while the breast is still closing at speed. Reduce
    // the reach continuously as the path becomes more tangential.
    const peel=sign===-side&&tap<now&&!(hold&&joined)
    // If the face breaks inward while the pilot is peeling off,
    // the outgoing elbow can tap the next course. Keep only the
    // supporting wrist. The feathers on a receding wall are free.
    const elbow=peel&&fresh&&closing>2.13&&recentFace(s)
    const bend=elbow&&side===elbow.side?elbow.nx*nx+elbow.nz*nz:1
    const turn=smooth(.992,.925,bend)*smooth(.62,.79,bend)
    const finger=narrow&&fresh&&closing>1.75?.36:0
    const offer=peel&&(fresh||committed)?max(finger,smooth(.91,.55,across),.31*turn):1
    if(peel&&(!(fresh||committed)||!offer))return
    if(joined&&prior&&!last.catch&&sign===-prior.side&&tap<now)return
    if(hold&&!sign&&!joined)return
    const tx=-nz*side,tz=nx*side
    const centre=(o.x-p.x)*tx+(o.z-p.z)*tz
    // At a late bank into a convex corner the leading edge can touch
    // the return first. Require a real point within the wing radius,
    // include the length of the chord and keep the old lower edge guard.
    const first=centre-span
    // A first touch at the very front of the wing rotates the
    // velocity tangent. The leading fingers still have the same
    // corner until the shoulder passes it, even at zero closing.
    const leadingOn=hold&&joined&&last.corner&&last.solid===o
    const corner=(fresh&&closing>4||leadingOn)&&first>.065&&first<leading&&along*side>0
    if(first>.065&&!corner||centre+span<.061)return
    const extendedHand=.483+(r-.483)*offer
    const hand=corner?sqrt(extendedHand**2-first*first):extendedHand
    if(gap>hand+max(0,closing)*t)return
    // A projection along the far building cannot veto a reachable
    // nearer corner just because both walls run in the same direction.
    if(s.wallAim&&s.wallAim.nx*nx+s.wallAim.nz*nz>.961&&!last?.catch&&
        s.wallAim.gap<=gap+.067&&s.wallAim.first<=.133&&
        (s.wall||gap<.64||s.wallAim.closing>h*.34&&s.wallAim.eta<.045))return
    const q=gap-.092*max(0,closing/h)-(joined?.161:0)
    if(q>=score)return
    score=q
    choice={solid:o,nx,nz,tx,tz,gap,skin:gap,clear:gap,first:centre-span,end:centre+span,
      side,eta:0,closing,wet,catch:true,holding:!!hold,corner,reach:hand}
  }
  for(const o of list){
    if(o.kind!=='wall'||o.round||o.crossing||o.lo>p.y+breast||o.hi<p.y-.13||o.hi-o.lo<.67)continue
    const x=p.x-o.x,z=p.z-o.z,u=x*o.c-z*o.s,v=x*o.s+z*o.c
    const a=u<0?-1:1,b=v<0?-1:1
    if(abs(u)>o.w+.307)test(o,a*o.c,-a*o.s,abs(u)-o.w,o.d)
    if(abs(v)>o.d+.307)test(o,b*o.s,b*o.c,abs(v)-o.d,o.w)
  }
  if(!choice)return
  const a=choice
  s.wallAim=a;s.wallLeave=s.sidePush=null
  s.wall=prior&&prior.nx*a.nx+prior.nz*a.nz>.955&&prior.side===a.side?prior:null
  s.wallUntil=now+.172
  if(tap>=now&&s.pushSide===a.side){
    a.across=opposite(a,s,list)
    s.wallTap=tap
  }
  if(a.side<0)s.checkLeft=max(s.checkLeft,.85)
  else s.checkRight=max(s.checkRight,.85)
}

// Only fingers pressed against a long flat face can load a push. Thin
// posts, the short end of a pier and a head-on strike are still hazards.
function approachWall(s,t,input,floor,list){
  const {p,elapsed:now,wall,wallAim:last}=s
  s.wallAim=s.sidePush=s.wallLeave=null
  s.wallRush=max(0,s.wallRush-t*1.87)
  const command=input.steer||0
  const held=abs(command)>.235
  const glide=wall?.graze&&!held&&s.wallTap<now
  if(glide){
    if(!input.tuck||input.stoop||input.focus||input.brake||input.plunge||
        abs(command)>.046||abs(input.vertical||0)>.16){s.wall=null;return}
    s.wallUntil=now+.172
  }
  if(!held||command*s.unloadSide<0||input.focus)s.unloadUntil=-1
  const crossing=floor<.051&&input.stoop&&s.lastPush?.lifted&&
    now-s.lastPush.at<.691&&p.y<2.8&&!input.focus
  const wet=floor<.051&&(p.y<2.07||crossing)
  const linking=s.lastPush&&(now-s.lastPush.at<1.27||wall)&&
    s.lastPush.hits===s.hitCount+s.wingHits+s.touches&&
    (Math.sign(command)===-s.lastPush.side||wall||last)
  // A pilot can let go before the other hand lands. Carry that one
  // check across a narrow gap seen on departure. Only a real face
  // along the outward trajectory can load it. Give up the check
  // immediately for new pitch or a deliberate turn back.
  const push=s.lastPush
  // A wider street needs an explicit change of bank before release.
  // Waiting for the player avoids treating a shallow departure as
  // a commitment to the far bank while standing up into free air.
  if(push&&now<push.braceUntil){
    if(abs(input.vertical||0)>.102||input.brake||input.focus||input.plunge||
      now>s.shearOff&&command*push.side>.235||push.hits!==s.hitCount+s.wingHits+s.touches)push.braceUntil=-1
    else if(command*push.side<-.235&&now-push.at<.4&&now-push.at>.089)push.bracing=true
    // A landing or piling shortens the first width measurement. The
    // true face can lie just beyond it. Finish a committed crossing
    // if the wrist is about to arrive in spite of that first estimate.
    if(push.bracing&&!wall&&last?.side===-push.side&&last.eta<.201&&last.closing>2.4&&
       last.gap<3.45&&now-push.at<1.28&&push.braceUntil>=now)
      push.braceUntil=max(push.braceUntil,now+last.eta+.114)
  }
  const brace=push?.bracing&&now<push.braceUntil&&command*push.side<=0
  // In a low open-wing stoop the long primaries can drag along
  // the quay. Tucking still puts the shoulder closer to the wall.
  // No post or boat on the launch line contributes to this reach.
  const offered=wet&&input.stoop&&!input.tuck&&!crossing
  const lead=offered ? .92 : reach
  const pressing=wall?.open&&command*wall.side>.235&&
    (!wall.folded||input.tuck)&&(!wall.diving||input.stoop)
  const eligible=pressing||brace||(wet&&input.stoop)||(input.tuck&&(!input.stoop||linking))
  // Shift + tuck in a dry alley is a free slalom. Let the pilot ask
  // for a rebound in the last quarter second, without applying any
  // side force or turning assistance until that press.
  const slalom=!eligible&&held&&!wall
  const tap=s.wallTap>=now
  if(!eligible&&!tap&&!slalom||s.focusBend>.21&&!tap||s.speed<10.3||s.entryPitch||s.waterRun||s.windowPass||s.resting||
    input.plunge||input.brake||abs(input.vertical||0)>.516||s.impact>.215||
    abs(s.vy)>7.7||!held&&!tap&&!brace&&(!last||now>s.wallUntil)){
    // Ending the slide with neutral hands, a climb or brake loads the
    // planted hand once. Unwind the bank instead of letting the wrist
    // spring back into the stone. Aiming away needs no assistance.
    if(wall&&!wall.graze&&last&&recentFace(s)&&!input.plunge&&!input.focus&&!s.waterRun&&!s.windowPass&&
      s.impact<.15&&s.speed>10&&command*last.side>=0&&(input.brake||input.vertical>.51||!eligible||!held)){
      s.wallLeave=last
      last.across=opposite(last,s,list)
    }
    s.wall=null
    s.wallTap=-1
    if(input.plunge||input.brake||s.waterRun||s.windowPass||abs(input.vertical||0)>.51)s.wallPalm=null
    return
  }
  const side=tap?s.pushSide:held?Math.sign(command):brace?-push.side:last?.side
  if(!side||now<s.pushUntil&&side===s.lastPush?.side){s.wall=null;return}
  if(held&&!slalom)s.wallUntil=now+.214
  const vx=s.manual?s.vx:-sin(s.yaw)*s.speed,vz=s.manual?s.vz:-cos(s.yaw)*s.speed
  const h=hypot(vx,vz),fx=vx/h,fz=vz/h
  const hand=tap?recentFace(s):null
  const start=wall||hand||last
  let best=Infinity,choice=null
  function face(o,nx,nz,gap,span){
    if(brace&&!held&&nx*push.nx+nz*push.nz>-.87)return
    if(gap<.313||gap>22.4||span<(offered?1.1:1.32))return
    // Tangent follows the pilot, not the arbitrary direction in
    // which an artist laid out a wall.
    const tx=-nz*side,tz=nx*side
    const along=tx*fx+tz*fz
    const closing=-(vx*nx+vz*nz)
    const smoothJoin=start&&nx*start.nx+nz*start.nz>.89
    if(glide&&(!smoothJoin||nx*wall.nx+nz*wall.nz<.99999||gap>.416||(o.x-p.x)*tx+(o.z-p.z)*tz-span>.013||closing<-.18))return
    if(along<(smoothJoin?.369:.512)||closing<-(smoothJoin?7.1:1.69))return
    const ahead=(o.x-p.x)*tx+(o.z-p.z)*tz
    const first=ahead-span,end=ahead+span
    if(end<(tap?-trailing:wall?.open&&smoothJoin?-loadChord:-.047))return
    const room=max(0,gap-lead)
    const accel=held?20.3*abs(command):1.6
    // A planted wrist follows the last few metres of the face, even
    // while fending off a piling. Its next approach ETA would otherwise
    // point into open water and start the turn right through that post.
    const planted=smoothJoin&&(hand&&gap<hand.reach+.42&&first<=.073||
      wall&&gap<.932&&first<=0&&end>=(wall.open?-loadChord:0))
    const eta=!planted&&room>0?2*room/max(.1,closing+sqrt(closing*closing+2*accel*room)):0
    if(eta>1.18)return
    const d=eta*h*along
    if(d<first-.14||d>end+1.53)return
    // A low coping often has several overlapping courses. If the wing
    // already lies beside them, drag on the outer stone. The deeper
    // foundation cannot take the load through it.
    const lip=offered&&planted?min(0,gap-lead):0
    const score=room+lip+(eta<.145?1.04:.084)*max(0,first)+.63*max(0,d-end)+(smoothJoin?0:.42)
    if(score>=best)return
    best=score
    choice={solid:o,nx,nz,tx,tz,gap,first,end,side,eta,closing,wet}
  }
  // Coming off a bow, the breast may just clear the coping while
  // the loaded wrist is still beside the stone. Keep the same low
  // edge in sight instead of switching to a house several metres back.
  const lowWrist=wet&&(start||linking)?max(0,-side*sin(s.bank))*(crossing?.558:.34):0
  for(const o of list){
    if(o.kind!=='wall'||o.round||o.crossing||o.lo>p.y+(brace?.838:breast)||o.hi<p.y+.065-lowWrist-(crossing?1.03:0)||o.hi-o.lo<.643)continue
    const x=p.x-o.x,z=p.z-o.z
    const u=x*o.c-z*o.s,v=x*o.s+z*o.c
    const a=u<0?-1:1,b=v<0?-1:1
    if(abs(u)>o.w+.312)face(o,a*o.c,-a*o.s,abs(u)-o.w,o.d)
    if(abs(v)>o.d+.312)face(o,b*o.s,b*o.c,abs(v)-o.d,o.w)
  }
  if(!choice){s.wall=null;return}
  // See the landing while cresting the vault. The wrist still has
  // to come back down to actual stone before it can plant again.
  choice.above=crossing&&choice.solid.hi<p.y+.065-lowWrist
  if(slalom&&!tap){
    s.wall=null
    if(choice.eta<.27&&(choice.closing>1.3||choice.gap<1.24&&choice.closing>-.11))s.sidePush=choice
    return
  }
  // This same face must take the load. Projecting posts, nearby shop
  // returns and walls in the distance still take real body and feather
  // contacts. They cannot redirect velocity in anticipation of a turn.
  choice.skin=choice.clear=choice.gap
  if(glide)choice.graze=true
  if(offered)choice.reach=lead
  choice.braced=!!brace&&choice.side===-push.side
  // The free wing can plant on a high lip after a committed crossing.
  // The higher the lintel, the less of the span is available sideways.
  const above=max(0,choice.solid.lo-p.y)
  if(choice.braced&&above>.18)choice.reach=sqrt(.983-above*above)
  if(tap)choice.across=opposite(choice,s,list)
  s.wallAim=choice
  if(wall&&(wall.side!==side||wall.nx*choice.nx+wall.nz*choice.nz<.91))s.wall=null
  const fold=.956*smooth(.281,.113,choice.eta)
  if(side<0)s.checkLeft=max(s.checkLeft,fold)
  else s.checkRight=max(s.checkRight,fold)
}

// Look across the next wingbeat, in the real wall frame. Only a
// second, nearly parallel face should change the departure angle.
export function opposite(a,s,list){
  const {p}=s,{tx,tz,nx,nz}=a
  const probe={at:1}
  const sight=clamp(s.speed*.56,8,13.5)
  // A held cutback sends the high hand ahead with the beat. Measure
  // the full stroke, including the speed available from the kick.
  // No extra reach on a release, shallow push or free flight.
  const outside=s.wallTap>=s.elapsed&&s.pushSide===a.side&&s.handSide===-a.side
  const count=outside?3:2
  const beat=max(s.speed,min(boostLimit,s.speed+impulseSpeed))
  let room=Infinity,cross=Infinity,far=Infinity
  for(const o of list){
    if(o===a.solid||!railFace(o)||o.round||o.crossing||o.hi-o.lo<.64)continue
    for(let i=0;i<count;i++){
      const d=i===2?beat*.221+leading:s.speed*(i?.221:.097)
      probe.at=1
      if(intersect(probe,o,p.x+d*tx,p.y,p.z+d*tz,sight*nx,0,sight*nz,reach,.041)&&
        !probe.interior&&probe.nx*nx+probe.nz*nz<-.94){
        // A return at the very edge of the stroke may touch the
        // primaries. Leave enough outward travel to change wrists.
        const width=sight*probe.at
        if(!outside||!i)room=min(room,width)
        else if(i===1)cross=min(cross,width)
        else far=min(far,width)
      }
    }
  }
  if(!outside)return room
  // If the receiving wrist is already in reach, hold the angle
  // between those two walls. The far sample carries progressively
  // more weight as the street widens. A close return still limits
  // the beat at the first sample, even in the narrowest alley.
  const set=min(room,max(3*reach,cross))
  const turn=min(set,max(2*reach,far))
  if(set===turn||cross===Infinity)return turn
  return set+(turn-set)*smooth(3*reach,6*reach,cross)
}

// Apply a unilateral side reaction at the end of the free-air step.
// No adhesion and no position snapping. Carry most of the speed in
// the tangent. Pay for the change in momentum once on approach.
export function pressWall(s,t,input,moving,dt=t){
  const a=s.wallAim
  const want=a?smooth(.42,.027,a.eta):0
  s.wallView+=(want-s.wallView)*-Math.expm1(-t*(want>s.wallView?14:7.9))
  if(s.wallLeave){
    // Redirect existing horizontal momentum. There is no thrust,
    // score or cooldown. Centre the held bank as the hand leaves.
    const {nx,nz,tx,tz,side,across}=s.wallLeave
    const {vx,vz}=s,h=hypot(vx,vz)
    // The open tail turns faster under brake, especially at low
    // speed. Leave room to finish that roll within the alley.
    const loaded=clamp((input.steer||0)*side)
    // A wrist that received a crossing unloads some of its compression
    // when the pilot lets go. Keep the same speed. A fresh steering
    // input, climb or brake gets the ordinary, shallow release.
    const flex=s.wallLeave.braced&&!loaded&&(input.tuck||input.stoop)&&!input.brake&&!input.vertical?s.lastPress?.load||0:0
    const open=(.086+loaded*(input.brake?.288:.126))*h+.37*flex
    const out=min(open,h*.51,flex?12.1:6.81,across/(flex?.835:.428))
    if(nx*vx+nz*vz<out&&tx*vx+tz*vz>h*.9){
      const along=sqrt(max(0,h*h-out*out))
      s.vx=tx*along+nx*out
      s.vz=tz*along+nz*out
      s.dx+=(s.vx-vx)*t*.5
      s.dz+=(s.vz-vz)*t*.5
      s.bankRate=clamp(s.bankRate+side*3.57,-7.18,7.18)
      if(input.steer*side>.235){
        s.unloadUntil=s.elapsed+.225
        s.unloadSide=side
      }
    }
    s.wallLeave=null
  }
  if(!a)return
  if(a.above){s.wall=null;return}
  const {nx,nz,tx,tz,side}=a
  const {vx,vz,elapsed:now}=s
  const normal=nx*vx+nz*vz
  const delta=nx*s.dx+nz*s.dz
  // The free wrist can open for one last handspan on a deliberate
  // return. Require an actual face beside it and the same hand as the
  // buffered stroke. A corner beyond the tip cannot lend a push.
  const prior=s.lastPush
  const armed=s.wallTap>=now&&s.pushSide===side&&a.across>=0
  const returning=armed&&prior&&prior.side===-side&&now-prior.at<1.36&&
    prior.hits===s.hitCount+s.wingHits+s.touches
  const across=returning&&a.first<=.03&&a.end>.055&&a.skin>.32&&a.skin<=.975&&
    a.closing<5.23&&a.closing>-.63
  // At a steep angle the trailing fingers meet the actual end of
  // the wall. Measure to the corner, not the infinite plane behind it.
  // The same key edge cannot spend a stroke on the opposite jamb.
  const jamb=returning&&a.end<.30&&a.end> -trailing&&a.closing>6
  const edge=across?.975:jamb?sqrt(.818**2-min(0,a.end)**2):a.reach??reach
  const near=a.clear+delta
  const live=s.wall&&a.skin<max(.912,edge+.083)
  const late=armed&&recentFace(s)
  // The outer primaries can straighten for one last stroke after
  // the wrist comes off the wall. Require fresh contact with this
  // same face and actual stone still beside the wing. Never push
  // off an absent wall extrapolated over a doorway or pier end.
  // A delayed key edge can arrive one sample after the wrist clears
  // the corner. The last primary can finish that same stroke while the
  // corner is still within its chord and the radial reach of the hand.
  const finger=late&&a.end<0&&a.end>=-trailing&&late.nx*nx+late.nz*nz>.985&&
    hypot(a.skin,a.end)<late.reach&&a.solid.lo<s.p.y+.14&&a.solid.hi>s.p.y-.13&&
    abs(a.skin-late.skin-(s.p.x-late.x)*nx-(s.p.z-late.z)*nz)<.045&&
    s.lastPress?.hits===s.hitCount+s.wingHits+s.touches
  if(!live&&late&&late.side===side&&late.nx*nx+late.nz*nz>.93&&s.lastPress&&
    a.first<=.06&&a.skin<late.reach&&a.skin>.3&&(a.end>=0||finger)&&normal<7.62){
    launch(s,a,s.lastPress,input,t,moving,dt)
    return
  }
  const pressure=live&&s.wall.open ? .934 : edge+(live?.26:0)
  if(near>pressure||a.first>(a.corner?leading:.133)||a.end<(jamb?-trailing:live&&s.wall.open?-loadChord:-.041)||normal>7.62){
    s.wall=null
    return
  }
  const h=hypot(vx,vz)
  const continued=s.lastPress&&s.lastPress.side===side&&now-s.lastPress.last<.247&&
    s.lastPress.nx*nx+s.lastPress.nz*nz>.906&&s.lastPress.last>(s.lastPush?.at??-1)
  const starts=!s.wall&&!continued
  const ride=s.wall??(continued?s.lastPress:null)??{at:now,nx,nz,side,metres:0,hits:s.hitCount+s.wingHits+s.touches,awarded:false}
  // Holding a bank alone is enough to sustain a loaded wrist. A
  // voluntary tuck or stoop retains its own deliberate release edge.
  if(starts)ride.open=!!a.catch
  if(starts&&-normal>h*.846)ride.turnHand=s.handAt
  ride.graze=!!a.graze
  ride.folded=!!input.tuck
  ride.diving=!!input.stoop
  if((input.steer||0)*side>.235)ride.pressed=true
  // Where an established carve runs off a finite edge, spend only
  // the part of this turn that was supported. The rest of the bank
  // belongs to the pilot from the instant the wrist clears the jamb.
  const travel=max(.0001,tx*s.dx+tz*s.dz)
  const fraction=live&&ride.open&&!armed?clamp((a.end+loadChord)/travel):1
  const impulse=max(0,-normal)*fraction
  const step=a.graze?0:clamp(max((reach-a.clear)*23,(.432-a.skin)/t),0,min(h*.347,8.36))
  ride.load=max(ride.load??0,impulse)
  const exit=a.graze?max(0,normal):max(0,step,a.holding?0:normal*.746)+(step?0:min(0,normal)*(1-fraction))
  const loss=.5*(a.graze?1:a.catch?.216:.358)*impulse*impulse
  const along=sqrt(max(.01,h*h-2*loss-exit*exit))
  s.brakingWork+=loss
  s.vx=tx*along+nx*exit
  s.vz=tz*along+nz*exit
  // Arrive as far as the reachable plane, without penetrating it.
  // Leaning into a loaded wrist draws the breast a handspan
  // closer to the stone. Only the grounded hand can do this.
  // Release the bank to leave immediately, or let the legs take it.
  const draw=a.draw&&live&&!armed?min(2.68*t,max(0,a.skin-.647)):0
  const cancel=step>0?step*t-delta:draw?-draw-delta:max(0,min(-delta,edge-near))
  const slide=.5*t*(along-tx*vx-tz*vz)
  s.dx+=nx*cancel+tx*slide
  s.dz+=nz*cancel+tz*slide
  if(a.skin>max(.919,edge+.31)||a.skin<.257){s.wall=null;return}
  s.wall=s.lastPress=ride
  s.lastPalm=s.wallPalm
  s.wallPalm={side,nx,nz,skin:a.skin,lo:a.solid.lo,hi:a.solid.hi,reach:1.156-.162*s.heldTuck,x:s.p.x,z:s.p.z,at:now}
  ride.last=now
  ride.nx=nx;ride.nz=nz
  ride.metres+=along*t*fraction
  s.wallMetres+=along*t*fraction
  s.wallDistance=ride.metres-(ride.incoming||0)
  if(armed){
    launch(s,a,ride,input,t,moving,dt)
    return
  }
  if(starts||now>s.fleckAt)flecks(s,a,starts?(a.catch?.91:.56):.235)
  if(s.wallDistance>2.52&&!ride.awarded){
    ride.awarded=true
    award(s,'wall',a.wet?'Canal slide':'Facade skim',145,'wall:'+side,{side,nx,nz,metres:s.wallDistance})
  }
}
