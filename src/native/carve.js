// The hand that finds the face loads before the shoulder. Resolve this
// at the same cadence as the body sweep, even if the display misses a
// frame. No input, position or velocity is written by the pose or lens.
import {smooth} from './math.js'
import {intersect} from './clearance.js'
const {abs,max,min,exp,expm1,atan2,sin,cos}=Math
const delta=(a,b)=>atan2(sin(a-b),cos(a-b))
const limit=(v,m)=>min(m,max(-m,v))
const follow=(a,b,k,dt)=>a+(b-a)*-expm1(-k*dt)

// Follow the pilot's eyes into the bank. A hard turn at a blind
// facade can change the flight path by a right angle in a single
// step. Let the pilot see down the chosen side as the wing reaches.
// Without the stick or a committed stroke there is no preview.
const probe={}
export function cornerLook(s,list){
  if(s.wall||s.windowPass||s.waterRun||s.impact>.08||s.focusBend>.1||!list)return 0
  const {wallAim:a,elapsed:t,p,vx,vy,vz,handSide:hand}=s
  const h=Math.hypot(vx,vz)
  if(h<10)return 0
  const tapping=a&&s.wallTap>=t&&s.pushSide===a.side
  if(tapping&&a.closing>3.6&&a.eta<.264){
    const turn=delta(atan2(-a.tx,-a.tz),atan2(-vx,-vz))
    const cut=turn+a.side*.405
    return limit(.611*cut,.852)*smooth(.264,.048,a.eta)
  }
  const age=t-s.handAt
  if(!hand||age<0||age>.387||s.lastPush&&t-s.lastPush.at<.132)return 0
  const duration=.255+.93/h
  let at=1,force=0
  for(const o of list){
    if(o.kind!=='wall'||o.round||o.crossing||o.hi-o.lo<.67)continue
    probe.at=at
    if(!intersect(probe,o,p.x,p.y,p.z,vx*duration,vy*duration,vz*duration,.32,.175)||
      probe.interior||Math.abs(probe.ny)>.25)continue
    let {nx,nz}=probe
    const u=nx*o.c-nz*o.s,v=nx*o.s+nz*o.c
    let lateral=abs(u)*o.d+abs(v)*o.w
    // At the corner of two thin facades the breast sweep can hit
    // a rounded edge. The pilot will ride the actual panel. Read
    // its broad face, including a short projecting jamb that can
    // take a loaded wrist, before a wall behind it wins the glance.
    const length=max(o.w,o.d)
    if(length>min(o.w,o.d)*2.53&&length>.821&&o.hi-o.lo>2.21){
      const wide=o.w>o.d,dot=wide?v:u
      if(abs(dot)>.795){
        nx=Math.sign(dot)*(wide?o.s:o.c)
        nz=Math.sign(dot)*(wide?o.c:-o.s)
        lateral=length
      }else if(lateral<1.14)continue
    }else if(lateral<1.14)continue
    const along=nx*vz-nz*vx
    if(along*hand<-.91*h)continue
    // A glancing bank puts that wing on the wall. At a square
    // corner the same bank instead picks the new direction.
    const tangent=smooth(.282,.456,along*hand/h)
    const closing=-(vx*nx+vz*nz)/h
    // The outside primaries take a late turn even when the bank
    // already points away. Let the eye see that same tangent.
    force=smooth(.376,.967,closing)*(1-1.72*tangent)*smooth(-.91,-.59,along*hand/h)
    at=probe.at
  }
  return -.858*hand*force*smooth(0,.064,age)*smooth(.264,.075,at*duration)
}

// Give a pilot already committed to a slow, banked wall turn
// a view over the loaded hand. The only inputs are that held bank,
// the real facade and the existing difference between air and body.
function reversal(s,list,swing,dt){
  const hand=s.focusHand||0
  const side=Math.sign(hand)
  const speed=Math.hypot(s.vx,s.vz)
  const turning=speed>9&&!s.waterRun&&!s.windowPass&&!s.resting&&!s.entryPitch&&
    s.impact<.092&&!(s.brake>.26)
  const active=side&&abs(hand)>.38&&s.wall&&turning
  const catchUp=active?smooth(.57,1.57,side*swing):0
  let approaching=0
  // Under a held outside bank the next bend can be visible before
  // the planted hand comes off. Open the view round the corner as
  // the bird travels down the current face. Do not change its line.
  const cut=!hand&&turning&&s.wall?.side===-s.handSide&&s.handSide&&s.elapsed-s.handAt<.45
  if((cut||active&&s.wall.side===-side)&&list){
    const {p,vx,vy,vz}=s
    const horizon=.248
    for(const o of list){
      if(o.kind!=='wall'||o.round||o.crossing||o.hi-o.lo<.76)continue
      probe.at=1
      if(!intersect(probe,o,p.x,p.y,p.z,vx*horizon,vy*horizon,vz*horizon,.437,.148)||
         probe.interior||abs(probe.ny)>.24)continue
      const entry=-(probe.nx*vx+probe.nz*vz)/speed
      const load=cut?smooth(.894,.977,entry)*smooth(.239,.057,horizon*probe.at):
        smooth(.64,.97,entry)*smooth(.237,.041,horizon*probe.at)
      approaching=max(approaching,load)
    }
  }
  const bend=cut?-s.handSide*approaching:0
  const priorBend=s.nextBend||0
  const held=!hand&&priorBend*s.handSide<0&&turning
  s.nextBend=follow(priorBend,bend,bend?29:held?15:39,dt)
  if(cut)approaching=0
  const prior=s.turnSeat||0
  // Do not pan back toward a released stick while the breast is
  // still coming around. Settle on the new line of travel. A new
  // turn in either direction takes priority immediately.
  const settle=abs(prior)>.4&&!s.handSide&&!hand&&turning?
    smooth(.033,.534,Math.sign(prior)*swing):0
  const weight=max(approaching,catchUp,settle)
  const sign=settle?Math.sign(prior):side
  s.turnSeat=follow(prior,sign*weight,weight>abs(prior)?27:hand*prior<0?29:15,dt)
  const lead=settle?settle*swing*.903:side*min(2.59,.812*approaching+catchUp*(.172+side*swing))
  s.turnLead=follow(s.turnLead||0,lead,weight?29:15,dt)
}

// During a cutback the high hand can clear a wall which still blocks
// the old, level span. Sweep the bent arm in its banked pose. Check
// the returning feathers and the next part of this same stroke too.
// This changes only the unfolding of one wing.
function releaseRoom(s,list,side){
  if(!list||!s.p||!s.lastPush||s.windowView>.12||s.impact>.07)return 0
  const cant=side*(s.bank+s.carveBend)
  if(cant<.39)return 0
  const {p}=s,yaw=(s.yaw||0)+(s.slip||0)+s.carveYaw
  const c=cos(yaw),b=sin(yaw)
  const pitch=min(1.17,cant*.85+.047)
  const span=1.43*cos(pitch),height=1.43*sin(pitch)
  const x=side*c*span,z=-side*b*span
  const start=p.y+.017
  let clear=1
  for(const o of list){
    if(o.lo>start+height+.49||o.hi<start-.245||o.yielding||o.craft?.wreck)continue
    for(let k=0;k<4;k++){
      const aft=.649-.3*k
      probe.at=1
      const lead=max(0,k-1)*.019
      if(intersect(probe,o,p.x+aft*b+s.vx*lead,start,p.z+aft*c+s.vz*lead,x,height,z,.25,.24)){
        clear=min(clear,probe.at)
        if(clear<.61)return 0
      }
    }
  }
  return smooth(.61,.98,clear)*smooth(.39,.89,cant)
}

export function resetCarve(s){
  s.carveBase=null;s.eyeTurn=s.kickSpan=0
  s.carveDraw=s.carveRead=s.stoneCheck=s.stoneSwing=s.stoneFan=s.stoneLag=s.foldView=s.foldSweep=s.turnSeat=s.turnLead=s.nextBend=0
  s.roomSide=s.roomLook=s.roomSpread=s.lathHit=s.lathReturn=s.lathBank=0
  s.riseLift=0;s.riseLean=0
  s.carveSpan=s.carveArc=s.carveFollow=s.carveSide=s.carveLoad=s.carveKick=s.carveBend=s.carveYaw=s.carveJolt=s.carveCant=s.stoneHit=0
}
export function loadCarve(s,dt,list){
  // Let the shoulder carry one sweep up a run of stepped courses.
  // A final push hands back the forward view as the ridge passes.
  const foothold=s.wallChoice,over=s.elapsed-s.crestAt
  const slope=foothold?.up?1:over>=0&&over<.112&&!s.slide?.side ? .61 : 0
  s.riseLift=follow(s.riseLift||0,slope,slope?17:13,dt)
  if(foothold?.up)s.riseLean=foothold.hand
  const {elapsed:t,wall:w,lastPush:push,lastHit:hit}=s
  const age=push?t-push.at:9
  // Release through the loaded foot. Countersteer or a transfer to
  // the other side can interrupt the extension at any point.
  const pushLive=age>=0&&age<.48&&!w&&push?.hits===s.hitCount+s.wingHits+s.touches
  const kick=pushLive?push.side*smooth(0,.082,age)*smooth(.472,.108,age):0
  // A buffered stroke can spend the push at first contact. Preserve
  // the brief compression and release of that wrist as the body leaves.
  const flash=pushLive&&push.metres<.53&&age<.096?smooth(.094,.021,age):0
  // The tips come off a finite edge immediately. Carry the bank of
  // the upper body across a short interruption while the same hand
  // stays down, so the eye and breast do not recoil between shutters.
  // A new steer, a stroke, a stall or a hit releases this weight.
  const last=s.lastPress
  const air=last?t-last.last:1
  const held=!w&&!pushLive&&air>0&&air<.29&&last.metres>.79&&
    s.wallPalm?.side===last.side&&s.handSide===last.side&&s.handAt<=last.last&&s.speed>10.3&&
    last.hits===s.hitCount+s.wingHits+s.touches&&s.impact<.07&&
    !s.windowPass&&!s.waterRun&&!s.entryPitch&&!s.resting&&s.brake<.27
  const release=held?1.08+12.9*smooth(.143,.259,air):9
  const hand=w?w.side:flash?push.side*flash:0
  const load=follow(s.carveLoad,w?1:flash,w?24:flash?32:pushLive?18:release,dt)
  const side=follow(s.carveSide,hand,w?29:flash?34:pushLive?19:held&&last===s.lastSlide?15:9,dt)
  const shoulder=follow(s.carveFollow??s.carveSide,hand,w?29:flash?34:pushLive?19:release,dt)
  const look=cornerLook(s,list)
  s.carveRead=follow(s.carveRead,look,abs(look)>abs(s.carveRead)?24:w||pushLive?11:17,dt)
  const open=w?max(0,t-w.at):1
  // Put the clear wing to work. Bend at the shoulder as the wrist
  // loads, sweep the free fan low to brace the roll, then gather for
  // the next stroke. Relaxing the stick brings that recovery forward.
  const bracing=smooth(.084,.275,open)*smooth(.522,.284,open)
  const row=bracing*(w&&s.handSide===w.side?1:.46)
  const gather=smooth(.331,.569,open)*smooth(.884,.575,open)
  const set=w ? row-.247*gather-.414*Number(!s.handSide)-.215*smooth(.158,.051,open) : 0
  // The torso retains momentum when the hand crosses a joint.
  // A counter-bank, new stroke or collision overrides it immediately.
  const coast=!w&&!pushLive&&side*s.handSide>0&&!s.windowPass&&s.impact<.07?max(abs(side),held?abs(shoulder):0):0
  s.carveDraw=follow(s.carveDraw||0,set,w?23:24-15*coast,dt)
  const touch=w?w.side*exp(-11*open)*sin(min(3.14,open*24+.34)):0
  const base=(s.yaw||0)+(s.slip||0)
  const swing=delta(atan2(-s.vx,-s.vz),base)
  // When the pilot holds a turn away from a loaded wing, a second
  // face or the kick can swing the line around faster than the body.
  // Read the actual change in travel. Swing out to show the exit while
  // the breast catches up. A lifted hand or counter-bank ends the lead.
  reversal(s,list,swing,dt)
  const away=-(s.handSide||0)
  const pressed=w?.side||(pushLive?push.side:0)
  const next=s.wallAim
  const crossing=pushLive&&next?.side===-pressed&&next.closing>2.5
  const openLine=crossing?smooth(.065,.246,next.eta):1
  const arc=pressed===away&&away&&!s.windowPass&&!s.waterRun&&s.impact<.09?
    away*smooth(.147,.89,away*swing)*smooth(8.5,14.2,s.speed)*openLine:0
  const returnTurn=crossing&&pressed===away&&away?
    delta(atan2(-next.tx,-next.tz),atan2(-s.vx,-s.vz)):0
  const settle=returnTurn*away<-.32?smooth(.202,.052,next.eta)*limit(returnTurn,.84):0
  s.carveArc=follow(s.carveArc||0,arc+.658*settle,arc?31:23,dt)
  // Keep a continuous shoulder for the kick and return. The glance
  // can lead back the other way before the pitched boom comes down.
  const peak=abs(arc)
  const span=s.carveSpan||0
  s.carveSpan=follow(span,peak,peak>span?22:pressed&&s.handSide?9.32:15,dt)
  // The head and breast start the change of direction. The tail and
  // flight feathers still have the old momentum for a fraction of a beat.
  const swivel=abs(s.turnSeat),reach=limit(swing,1.46)*(w?.64:pushLive?.47:0)
  // As the outer wing bears against another face, get the chest
  // back over the air line before the foot lets go. The fan still
  // carries the old momentum. Leave uncommitted banks alone.
  const drive=(w||pushLive)&&!s.windowPass&&!s.waterRun?max(peak,.85*abs(s.carveArc)):0
  const loaded=drive*smooth(.53,1.52,abs(swing))*(1-swivel)
  const lead=reach+loaded*(.94*limit(swing,2.27)-reach)
  // The lens has mass of its own. Follow the slow part of the
  // breast turn as the head and inner shoulder swivel through it.
  const cameraGoal=reach*(1-swivel)+.913*s.turnLead
  s.eyeTurn=follow(s.eyeTurn||0,cameraGoal,swivel>.044?39:w?27:19,dt)
  // The second bend belongs to the camera. The breast takes its
  // lead from the bank and the air on the loaded wing alone.
  const brace=w&&away===w.side&&t-s.handAt<.45&&s.speed>9?
    away*smooth(.043,.115,open)*smooth(.288,.17,open)*(.65+.35*smooth(.18,.83,swing*away)):0
  const ready=.347*s.carveRead+.373*brace
  const goal=(ready+lead)*(1-swivel)+.913*s.turnLead
  const carry=delta(s.carveBase??base,base)+s.carveYaw
  s.carveBase=base
  const turn=follow(s.carveYaw,goal,swivel>.044?39:w?24:20,dt)
  // Limit the speed of the whole breast. The frame below it already
  // rotates sharply as the legs step round the two adjacent faces.
  const swivelStep=(13.35+4.75*swivel)*dt
  s.carveYaw=carry+limit(turn-carry,swivelStep)
  // Load low over the stone, then roll into the actual cutback. Let
  // the free wing complete the new bank even with the stick centred.
  const lean=w?limit((-.167+.204*s.carveDraw)*w.side-.777*s.bank,.787):
    coast?coast*s.carveBend:limit(.59*kick-.48*s.bank*abs(kick),.67)
  const banked=lean*(1-.79*swivel)+.184*s.turnSeat
  s.carveBend=follow(s.carveBend,banked,w?17:20,dt)
  s.carveJolt=follow(s.carveJolt,touch,38,dt)
  const street=smooth(8,18,s.speed)*(1-smooth(6,16,s.altitude))*(1-(s.windowView||0))
  // The eye follows the player's roll, never the instantaneous impact
  // normal. Let a fast reversal load the camera spring through centre.
  const roll=.263*limit(s.bank,1.09)*street+.205*shoulder+.319*kick+.133*s.carveJolt+.054*shoulder*s.carveDraw
  s.carveCant=follow(s.carveCant,limit(roll,.402),18.5,dt)
  s.carveLoad=load
  s.carveFollow=shoulder
  s.carveSide=side
  s.carveKick=kick
  const openHand=kick&&s.heldTuck>.63&&push.metres>.5&&age<.33?
    releaseRoom(s,list,push.side)*smooth(.021,.082,age)*smooth(.323,.215,age):0
  s.kickSpan=follow(s.kickSpan||0,openHand,openHand>s.kickSpan?46:34,dt)
  const hard=hit?.grade==='hard'&&hit.kind!=='boat'&&hit.kind!=='paddler'&&t>=hit.at?t-hit.at:9
  // At a stone face the breast loses speed first. The tail, free
  // shoulder and chase boom carry on under their own momentum. Start
  // on the actual strike, with the exit side supplied by the impulse.
  const loadStone=hard<.52&&!hit.submerged&&!w&&abs(hit.normal?.[1]??0)<.5?
    smooth(6.31,13.79,hit.closing??14):0
  s.stoneHit=loadStone*smooth(0,.049,hard)*smooth(.518,.067,hard)
  const check=loadStone*smooth(0,.075,hard)*smooth(.264,.092,hard)
  const flare=loadStone*smooth(.087,.192,hard)*smooth(.487,.222,hard)
  s.stoneCheck=check
  s.stoneFan=flare
  s.stoneSwing=(hit?.side||0)*(.934*check-.367*flare)
  s.stoneLag=loadStone*smooth(.202,.061,hard)
  loadRoom(s,t,dt,hard)
  // Over clear water, let the chase rise just enough to see both
  // folded hands. Give the camera its own inertia as we pass a lintel
  // or change banks. Any close catch can still swing this arm aside.
  const clearAir=smooth(1.26,3.69,(s.ceiling??Infinity)-(s.p?.y||0))*smooth(.9,2.55,s.altitude)
  const bend=smooth(.43,1.1,abs(s.bank))
  const cruise=clearAir*street*(s.heldTuck||0)*smooth(.88,.145,s.compress||0)*(1-.57*bend)
  const tuck=cruise*(1-max(load,s.stoneHit,abs(s.carveRead),s.carveSpan))
  // Keep the arm's pre-impact length at the contact instant.
  // The chest has lost speed but the eye has not caught up yet.
  const freeStep=loadStone?min(dt,hard):dt
  s.foldView=follow(s.foldView||0,tuck,tuck>s.foldView?6.5:11.6,freeStep)
  const through=push&&push.hits===s.hitCount+s.wingHits+s.touches?
    push.side*smooth(.124,.443,age)*smooth(1.38,.57,age):0
  const sweep=through*tuck*(1-bend)
  s.foldSweep=follow(s.foldSweep||0,sweep,abs(sweep)>abs(s.foldSweep)?9.5:14,freeStep)
}

function loadRoom(s,t,dt,hard){
  const pass=s.windowPass,view=s.windowView||0
  const indoor=view*(s.heldTuck||0)
  if(!pass&&view<.023)s.roomSide=0
  // Let the far opening show through the gap beside the nearer shoulder.
  // Keep that shoulder for the whole crossing, including an offset far sill.
  if(pass&&!s.roomSide&&indoor>.008){
    const aim=pass.error+pass.across*max(0,pass.eta)
    s.roomSide=aim>.026?-1:1
  }
  s.roomLook=follow(s.roomLook||0,s.roomSide*indoor*(1-.73*smooth(.26,.91,abs(s.bank))),11,dt)
  s.roomSpread=follow(s.roomSpread||0,indoor*(s.unfurl||0),14,dt)
  // The chest folds, the tail splays and the hand on the break side
  // loads first. The sweep records the instant a screen breaks. Flying
  // through a previously broken screen cannot start another impulse.
  let lath=null
  for(let i=(s.moments?.length||0)-1;i>=0;i--){
    const e=s.moments[i]
    if(t-e.at>.33)break
    if(e.kind==='shutter'&&e.at<=t){lath=e;break}
  }
  const delay=lath?t-lath.at:1
  const shove=lath&&hard>delay?smooth(6.1,17.1,lath.force)*(lath.weave?.71:1):0
  s.lathHit=shove*smooth(0,.048,delay)*smooth(.164,.059,delay)
  s.lathReturn=shove*smooth(.046,.169,delay)*smooth(.318,.162,delay)
  const sideLoad=shove?limit(-lath.direction*(lath.u*2+.071*lath.across),1):0
  s.lathBank=(.187*s.lathReturn-.459*s.lathHit)*sideLoad
}

// At speed the eye drops in behind the tail. During a carve, move to
// the free side and look across the shoulder at the contact point.
// Return the eye along the actual exit heading as the push unwinds.
export function carveSeat(s,aspect=16/9){
  const q=s.carveSeat??={}
  const load=s.carveLoad||0,side=s.carveFollow??s.carveSide??0,kick=s.carveKick||0
  const launch=abs(kick),hard=s.stoneHit||0,shock=s.carveJolt||0
  const tucked=s.heldTuck||0
  const street=smooth(8,18,s.speed)*(1-smooth(6,16,s.altitude))*(1-(s.windowView||0))
  const pressIn=s.stoneCheck||0,fan=s.stoneFan||0,lag=s.stoneLag||0
  const face=(s.lastHit?.side||0)*lag
  const cant=limit(s.bank,1.09)*street
  const row=s.carveDraw||0
  const press=smooth(.11,.95,abs(cant))
  // Give the bird the full bank. Keep the lens near its cruising
  // distance until a real catch loads the feet. Pumping focal length
  // with every reversal made even tiny taps look like a zoom.
  const reach=max(load,.087*press)
  const glance=s.carveRead||0,lead=abs(glance)
  const canal=street*(1-tucked)*max(s.skim||0,s.wallView||0)
  q.load=load;q.kick=launch;q.hard=hard;q.lag=lag
  q.yaw=limit((s.eyeTurn??s.carveYaw??0)*1.37-(.247+.318*load+.073*row)*side+.115*kick+.637*glance-.211*face,1.14)
  q.look=side*(.36+.058*load)-.046*kick+.363*glance-.162*face*pressIn
  q.roll=(s.carveCant||0)-.224*(s.stoneSwing||0)
  q.pitch=-(.231-.141*lead+.107*row)*load+.072*launch-.066*abs(shock)-.315*hard+.203*fan+.028*canal
  q.offset=.055*load-.013*launch-.007*press+.018*canal-.104*pressIn-.025*fan
  // Foreshorten the approach, let the eagle jump out ahead on the
  // downstroke and run up behind it again as it starts the next bank.
  // A bank held into the wall is a shallow launch. Widen the view
  // across the departing shoulder, keeping the next face in sight.
  // On a cutback follow the recovery stroke close to the tail.
  // Drop from the elevated survey angle to shoulder height when
  // tucked into a street turn. Leave a clear strip beyond the head
  // at the far end of the bank, with lift for the approaching hand.
  const close=street*tucked*(1-hard)
  q.lowLoad=close*load
  q.pitch+=close*((.5+.141*row)*load+.149*lead+.024*press)
  q.offset+=close*(.043*lead-.029*load)
  const shallow=smooth(.18,.639,-s.bank*kick)
  const incident=lag?smooth(8,18,s.lastHit.speed||s.speed)*(1-smooth(6,16,s.altitude)):0
  q.distance=1-.182*max(street,lag*incident)*tucked-.023*press-.263*load-.164*launch+.209*shallow-.253*canal
  q.distance-=.224*pressIn+.076*fan
  // Move in behind a voluntary tuck as it threads a pair of sills.
  // The obstruction solver still tests the full path back to the eye.
  const room=(s.windowView||0)*tucked
  q.fov=4.63*street*tucked+1.49*press+9.73*reach+1.68*launch+2.05*hard+5.63*fan+10.31*lead-4.37*canal
  const wide=s.roomSpread||0,slip=s.roomLook||0
  const hit=s.lathHit||0,out=s.lathReturn||0
  const w=s.windowPass
  const upper=room&&w?smooth(.86,.394,w.r.y+min(w.entry.head,w.exit.head)-s.p.y):0
  q.room=room
  q.distance=max(.535-.076*canal,q.distance*(1-.382*room+.176*wide-.059*hit+.012*out))
  q.pitch-=.137*room+.024*hit
  q.roll-=.273*(s.lathBank||0)
  q.offset-=(.023+.16*upper)*room
  q.fov+=-1.61*room+1.78*wide+4.3*out
  q.yaw+=.413*slip
  q.look-=.198*slip
  const arc=s.carveArc||0
  q.arc=max(abs(arc),.782*lead*smooth(.12,.52,-glance*(s.handSide||0)))
  const span=s.carveSpan||0
  q.yaw+=.837*arc
  q.look+=.192*arc
  // Rise behind the working shoulder when two walls close at once.
  // Look into a loaded turn before the hand reaches the far face.
  const lift=smooth(1.52,3.29,(s.ceiling??Infinity)-(s.p?.y||0))*span
  q.pitch-=.554*lift
  q.offset-=.089*lift
  q.fov+=12.7*span
  q.distance+=.182*span
  q.snap=max(load,launch,hard,lead,.473*room,hit,q.arc)
  // If a newly banked pilot has chosen the turn before contact the
  // eye can start moving with that bank. Spend less angular speed
  // once the whole wall is passing the shoulder.
  const entry=smooth(.042,.724,-glance*(s.handSide||0))*(1-span)
  q.yaw+=entry*glance*.381
  q.look+=entry*glance*.094
  const folded=s.foldView||0,pass=s.foldSweep||0
  // Lift off the tail and show the folded arms against the air
  // in front of the feet. Keep space overhead for the whole boom.
  const glide=street*tucked*smooth(1.02,3.11,(s.ceiling??Infinity)-(s.p?.y||0))*
    (1-max(hard,load,launch,lead,span))*(1-.15*smooth(.24,.884,abs(cant)))*(1-(s.skim||0))
  q.pitch-=.143*folded+.094*abs(pass)+.153*glide*(1-.77*folded)
  q.offset-=.026*glide
  q.offset+=.034*folded
  q.distance*=1-.126*folded-.034*abs(pass)
  q.yaw-=.478*pass
  q.look+=.076*pass
  q.roll+=.115*pass
  const swivel=s.turnSeat||0,hold=abs(swivel)
  q.pivot=hold*abs(s.focusHand||0)+.516*entry
  if(hold>.001){
    const height=smooth(1.52,3.29,(s.ceiling??Infinity)-(s.p?.y||0))
    q.yaw=q.yaw*(1-hold)+(s.turnLead||0)
    q.look=q.look*(1-hold)+.142*swivel*abs(s.focusHand||0)
    const rise=hold*max(abs(s.focusHand||0),smooth(.35,2.16,abs(s.turnLead)))
    q.pitch-=(.763-.378*span)*height*rise
    q.distance+=.266*rise
    q.fov+=11.2*hold
    q.roll*=1-.48*hold
    q.offset-=.082*rise
    q.snap=max(hold,q.snap)
  }
  const bend=s.nextBend||0
  if(abs(bend)>.001){
    const amount=abs(bend)
    q.yaw+=.321*bend
    q.look+=.107*bend
    q.distance-=.103*amount
    const height=smooth(1.52,3.29,(s.ceiling??Infinity)-(s.p?.y||0))
    q.pitch-=.224*height*amount
    q.fov+=5.4*amount
    q.pivot+=.172*amount
    q.snap=max(amount,q.snap)
  }
  if(s.swoopArc||s.swoopHold){
    const last=(s.lastMiss?.at??-1)>(s.lastSnatch?.at??-1)?s.lastMiss:s.lastSnatch
    const market=(s.target||last)?.boat===false?1:0
    const room=smooth(.39,.88,s.arm)
    const sweep=room*s.swoopArc
    const cross=sweep*s.swoopSide
    const delay=room*s.swoopHold
    const open=smooth(.58,1.61,aspect)
    q.yaw+=(.135+.459*open)*cross
    q.look+=(.057+.213*open)*cross*smooth(.72,1,(s.reach||0)+.56*(s.grip||0))
    q.offset-=(.102+.034*market)*sweep
    q.pitch-=(.167-.342*market)*sweep
    q.distance*=1-(.087+.061*market)*sweep+delay
    q.fov+=9.72*sweep
    q.roll-=.109*cross
    q.snap=max(q.snap,.694*sweep)
  }
  // The reaching foot belongs to the next wall. Follow its tangent
  // before the breast turns. Show the full span over the shoulder
  // on entry, then come in low to see the loaded feet and the exit.
  const next=s.slidePeek,plant=s.slide||next||s.lastSlide
  if(plant?.roof){
    // Lower the eye alongside the ridge as the legs load. A or D
    // opens the view along the chosen launch before the stroke.
    const contact=smooth(.18,.97,s.skate||0)*(1-hold)*(1-room)
    const lean=plant.lean||0
    // Let the tied ridge go by alongside the feet. Pick the shoulder
    // with clearance once, keep it through a hop and lead the next gap
    // when the pilot leans into a cut.
    const reveal=smooth(.013,.234,s.elapsed-plant.at)
    const flank=(plant.shoulder||0)*reveal*(1-.77*abs(lean))*smooth(.56,1.59,aspect)
    q.yaw+=contact*(0.446*flank-.381*lean)
    q.look-=contact*(0.18*flank+.091*lean)
    q.pitch+=contact*(0.307-.121*abs(lean))
    q.roll+=contact*(.071*flank-.143*lean)
    q.distance+=(0.655-q.distance)*contact
    q.offset-=.029*contact
    q.fov+=contact*(2.74+4.5*abs(lean))
    if(plant.rim){
      // See the roof and the feet together as the shoulder comes
      // over the lip. Feed the horizon back on the next lean.
      const crest=contact*smooth(.289,.071,s.elapsed-plant.at)
      q.pitch-=.604*crest
      q.distance+=.091*crest
      q.offset+=.056*crest
      // Look down the outside as weight passes the edge. Let the
      // same horizon keep turning as the feet take the vertical face.
      const over=contact*smooth(0,.81,plant.over||0)
      q.pitch-=.703*over
      q.roll+=.237*plant.rim.hand*over
      q.distance+=.123*over
      q.offset-=.039*over
    }
    q.snap=max(q.snap,.674*contact)
  }
  const bite=plant?.side?smooth(.025,.837,s.skate||0)*(1-hold)*(1-room):0
  if(bite){
    const sign=plant.side
    const time=s.elapsed-(plant.at??s.elapsed)
    // Hold the shoulder through a loaded launch. The hips are
    // already on the tangent while the head finishes the turn.
    const lift=s.lastPush?.foot&&s.lastPush.at>=plant.last&&!s.slide?
      smooth(.147,.033,s.elapsed-s.lastPush.at):0
    const load=(s.slide?1:lift)*smooth(0,.103,time)*smooth(.39,.113,time)
    const heading=atan2(-plant.tx,-plant.tz)
    const entry=next||s.slide||lift?limit(delta(heading,s.yaw),1.5)*(lift||1):0
    const set=next?0:smooth(.02,.255,time)
    const reach=smooth(.21,.64,time)
    // Start over the free shoulder, then drop past the wing root
    // to the tail's inside edge. Reserve room for the high primaries
    // at the heaviest point of the stroke, especially at low speeds.
    const settle=smooth(.035,.218,time)
    const relief=load*(1-smooth(33,39,s.speed))*(.041+.025*settle)
    const orbit=.394-.268*settle+.037*load
    q.yaw+=(-sign*orbit+.76*entry-q.yaw)*bite
    q.look+=(sign*(.271-.074*settle+.031*load)+.139*entry-q.look)*bite
    q.pitch+=(-.14+.241*load+.471*settle-q.pitch)*bite
    q.roll+=(sign*(.171+.193*load+.253*set-.046*reach)-q.roll)*bite
    q.distance+=(.766-.246*settle+relief+.015*reach-q.distance)*bite
    q.offset+=(.007-.021*settle-.043*load-q.offset)*bite
    q.fov+=bite*(3.57-1.24*load+2.5*lift)
    if(plant.rise){
      const up=bite*smooth(.095,.51,s.vy/max(8,s.speed))
      const crown=bite*(plant.crown||0)
      q.pitch-=.086*up+.497*crown
      q.distance+=.146*up+.048*crown
      q.offset+=.068*up
    }
    if(plant.dive&&!plant.receive){
      const drop=bite*smooth(.061,.514,-s.vy/max(8,s.speed))
      // Carry the shoulder over the turn. Hold the sinking street
      // ahead of the beak through a steep release, then level out.
      q.pitch+=(-.214-q.pitch)*drop
      q.distance+=.176*drop
      q.roll+=.088*drop*sign
      q.fov+=5.18*drop
    }
    q.snap=max(q.snap,.91*bite)
    // The legs take the sudden stop at a late plant. Follow the
    // chosen line while the breast still faces the masonry. Hold
    // the wide view through the compression, then settle into the
    // run as the feet straighten. A released foot ends the lead.
    const flex=next?smooth(.866,.962,plant.closing/max(1,s.speed))*smooth(.168,.026,plant.eta):
      s.slide?plant.flex||0:0
    const brace=flex*smooth(8.6,18.7,next?s.speed:plant.before)*
      (next?1:smooth(0.263,0.15,time))*(1-hold)*(1-room)
    if(brace>0){
      const view=smooth(1.21,2.97,(s.ceiling??Infinity)-(s.p?.y||0))
      const swing=smooth(.357,1.31,abs(entry))
      const arc=brace*(.258+.742*swing)
      q.pivot+=0.552*arc
      q.snap=max(q.snap,brace)
      q.fov+=10.8*brace
      q.pitch+=(-0.103*view-.83*q.pitch)*brace
      q.offset-=.048*brace
      q.roll*=1-.58*arc
      q.yaw+=(0.911*entry-q.yaw)*arc
      q.look+=(0.457*sign-q.look)*0.87*arc
    }
  }
  const sole=s.slide||s.lastSlide
  if(sole?.side&&!s.wallChoice&&!s.rushFace&&!s.knock&&sole.hits===s.hitCount+s.wingHits+s.touches){
    const age=s.elapsed-sole.last
    const arc=smooth(17,31,s.speed)*(1-smooth(.15,.491,age))*(1-hold)
    // A low shoulder follows through the opening. Let the screen
    // keep a steady horizon across a short window in the stone.
    q.roll*=1-.41*arc
    q.offset*=1-.33*arc
    q.distance+=(.836-q.distance)*.54*arc
    q.fov+=(10.2-q.fov)*.4*arc
    q.pitch+=(.052-q.pitch)*.373*arc
    q.look*=1-.32*arc
  }
  const choice=s.rushFace||s.wallChoice
  if(choice){
    const flight=choice===s.rushFace
    const age=flight?choice.span-choice.eta:s.elapsed-choice.at
    // Unwind the shoulder as the feet reach out. On a direct
    // approach keep the eagle and both possible exits in view.
    const bank=choice.hand
    const lift=max(s.riseLift||0,choice.up?smooth(0,.174,s.elapsed-choice.up):0)
    const enter=flight?.72*smooth(0,choice.span,age):max(lift,smooth(-min(.146,choice.lead||0),.071,age))
    const below=choice.down?smooth(0,.166,s.elapsed-choice.down):0
    const out=lift*smooth(3.36,.15,choice.hi-s.p.y)
    const lean=enter*(1-.65*out)
    q.yaw=limit(delta(atan2(choice.nx,choice.nz),s.yaw),1)+bank*lean*(.681+.247*lift)
    q.look=-bank*.243*lean
    q.pitch=.169*enter+.208*lift-.332*out-.385*below
    q.roll=-.162*bank*lean
    q.offset=-.068+.105*lift
    q.distance+=(.806-.173*enter+.144*lift-q.distance)*enter
    q.fov+=((9.7+4.6*enter+3.6*lift)-q.fov)*min(1,1.69*enter)
    q.snap=1;q.arc=q.pivot=0
    return q
  }
  const afterLift=s.riseLift
  if(afterLift>.015&&!s.slide&&!s.knock&&s.elapsed-s.crestAt<.38){
    q.yaw+=(s.riseLean*.403-q.yaw)*afterLift
    q.look+=(-s.riseLean*.096-q.look)*afterLift
    q.roll+=(-s.riseLean*.135-q.roll)*afterLift
    q.pitch+=(.038-q.pitch)*afterLift
    q.distance+=(.781-q.distance)*afterLift
    q.offset+=(.048-q.offset)*afterLift
    q.fov+=(13.4-q.fov)*afterLift
    q.snap=max(q.snap,afterLift)
  }
  const k=s.knock
  if(k){
    // After the stop, watch from the open side of the shoulder.
    // Let the player turn the bird independently on the way down.
    const age=s.elapsed-k.at
    const lower=smooth(.051,.36,age)
    const perch=s.perch||0
    const aim=atan2(-k.nx,-k.nz)
    const yaw=aim+k.side*(1.52-.224*perch)+.37*delta(k.heading,aim)
    q.yaw=limit(delta(yaw,s.yaw),1.68)
    q.look=.079*k.side-.09*delta(k.heading,aim)
    q.offset=-.058+.08*lower-.078*perch
    q.pitch=.035+.093*lower-.391*perch
    q.roll=-.219*k.side*(1-lower)
    const stop=.645+.061*lower-.113*perch
    q.distance+=(stop-q.distance)*smooth(.004,.118,age)
    q.fov=14.2-6.2*lower
    q.snap=.78
    q.arc=q.pivot=0
  }else if(s.springView){
    // The foot leaves the paving before the eye catches up. Roll
    // the old arm length through the downstroke instead of pulling
    // a metre back in the same frame as the key press.
    const v=s.springView,age=s.elapsed-v.at
    if(age>=0&&age<.364&&v.hits===s.hitCount+s.wingHits+s.touches){
      const release=1-smooth(0,.264,age)
      const beat=smooth(.031,.143,age)*smooth(.364,.187,age)
      q.distance+=release*(.706-.113*v.perch-q.distance)
      q.offset+=release*(.022-.078*v.perch-q.offset)
      q.pitch+=release*(.128-.391*v.perch-q.pitch)
      q.fov+=release*(8-q.fov)+5.6*beat
      q.snap=max(q.snap,.82*release,.61*beat)
    }
  }
  return q
}
