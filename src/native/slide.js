// Talons carry the weight on a real support plane. The rail is the
// masonry itself, found again after every physics step. No path or
// destination is supplied to the pilot.
import {railFace,intersect,support} from './clearance.js'
import {opposite,secondCorner} from './wall-flight.js'
import {moment} from './encounters.js'
import {award} from './lines.js'
import {smooth} from './math.js'
const {min,max,abs,sin,cos,sqrt,hypot,atan2,sign}=Math
const clamp=(v,a=0,b=1)=>min(b,max(a,v))
const damp=(a,b,k,t)=>a+(b-a)*-Math.expm1(-k*t)
const hits=s=>s.hitCount+s.wingHits+s.touches
// Clear the breast sweep and the lip of an adjoining stone. The
// articulated leg takes up this extra three centimetres of travel.
const toe=.436
const crossTime=1.66
const crossing=s=>s.lastPush?.foot&&s.elapsed-s.lastPush.at<crossTime&&s.lastPush.hits===hits(s)
export function resetSlide(s){
  s.springView=s.liftoff=s.knock=s.slide=s.lastSlide=s.slidePeek=null
  s.eave=s.skate=s.heel=s.skateYaw=s.skateRoll=s.skatePitch=0
  s.rollPose=null;s.rollVelocity=0
  s.rushFace=s.extension=null;s.holdingFoot=false;s.askedFoot=-1
  s.riseHand=0;s.crestFoot=s.releasedFace=s.wallChoice=null;s.wallClamps=s.reversals=0;s.lastRise=s.crestAt=s.noHold=-1;s.reverseHeld=false
  s.slideTotal=s.slideCount=s.roofTotal=s.footKicks=s.slideTop=0
  s.dismount=s.toeTap=s.heelAt=s.peelAt=-1
}
// A solid hall often has a lower facade and an upper slab that can be
// flown under elsewhere. The horizontal joint is only a ledge where
// there is room above it. Keep the feet on the same plane if the two
// faces actually meet. A freestanding beam is measured on its own.
function tier(s,r,list){
  const {p}=s,{solid:o,nx,nz,side,tx,tz,plane}=r
  if(!side||r.joining||o.kind!=='wall'&&o.kind!=='beam')return
  const high=s.vy>=0,edge=high?o.hi:o.lo
  if(abs(p.y-edge)>.264||!list.includes(o))return
  for(const b of list){
    if(b===o||b.kind!=='wall'&&b.kind!=='beam'||b.hi-b.lo<.98||b.round||b.actor||
       b.crossing||b.craft||b.yielding||b.grove||b.leanX||b.slopes)continue
    if(abs((high?b.lo:b.hi)-edge)>.032)continue
    const d=abs(b.c*nx-b.s*nz),w=abs(b.s*nx+b.c*nz)
    if(max(d,w)<.999999)continue
    const face=b.x*nx+b.z*nz+d*b.w+w*b.d
    if(abs(face-plane)>.023)continue
    const length=w*b.w+d*b.d
    const along=(p.x-b.x)*tx+(p.z-b.z)*tz
    if(length<.918||abs(along)>length)continue
    const skin=p.x*nx+p.z*nz-face
    if(skin<.369||skin>.568)continue
    return {o:b,nx,ny:0,nz,side,tx,tz,plane:face,skin,contact:true,closing:0,joint:high?b.lo:b.hi,
      ahead:length-along,behind:length+along}
  }
}
// Over the coping on purpose. The backing wall supplies the
// tangent and finite ends. Read the tile or reed under the toes
// every step. A gap, a higher roof or a real overhang can end it.
function coping(s,r,input,list){
  const {p,elapsed:now}=s
  const o=r.solid
  if(!r.rim){
    if(!r.side||!r.rise||r.joining||o.kind!=='wall'&&o.kind!=='beam'||o.hi<2.16||
       p.y<o.hi-2.12||p.y>o.hi+.187||s.vy<1.96||!input.tuck)return
    // After a deliberate wind-up the knees can finish the last
    // handspan as the climb key comes up. Changing bank or pitching down bails.
    const bank=(input.steer||0)*r.side,pull=input.vertical||0
    if(bank>.49&&pull>.46)r.windUp=now
    else if(!(now-r.windUp<.133&&r.crown>.166&&pull>-.16&&bank>-.19))return
  }
  if(!list.includes(o))return
  const e=r.rim||{nx:r.nx,nz:r.nz,hand:r.side,plane:r.plane}
  const {nx,nz}=e,{tx,tz}=r
  const length=abs(o.c*tx-o.s*tz)*o.w+abs(o.s*tx+o.c*tz)*o.d
  const behind=length+(p.x-o.x)*tx+(p.z-o.z)*tz
  const ahead=2*length-behind
  if(behind<0||ahead<(r.rim?0:.89))return
  const across=p.x*nx+p.z*nz-e.plane
  if(across<-.139||across>.542)return
  const x=p.x-nx*(across+.024),z=p.z-nz*(across+.024)
  const level=support(list,x,o.hi+.89,z)
  if(level<o.hi-.009||level>o.hi+.215||p.y<level-(r.rim?.203:2.26)||p.y>level+.603)return
  // Support looks down. Also sweep the space a breast needs
  // above the outer edge, even when the next slab is very tall.
  const test={at:2}
  let parapet=0
  for(const b of list){
    if(b===o||b.actor||b.yielding||b.kind==='cloth'||b.hi<=level+.061||b.lo>level+.976)continue
    // A pitched tile field can itself supply the measured edge.
    // Its rising slope behind the stance is not a second storey.
    if(b.slopes&&b.lo<=level&&abs(support([b],x,b.hi+1,z)-level)<.01)continue
    test.at=2
    if(!r.rim&&intersect(test,b,x,level+.073,z,0,.618,0,.369,.014))return
    // A recessed frieze can leave just enough room for a foot.
    // Check the inside wing now and a stroke ahead of the shoulder.
    if(intersect(test,b,x,level+.453,z,-nx,0,-nz,.015,.366)||
       intersect(test,b,x+tx,level+.453,z+tz,-nx,0,-nz,.015,.366))
      parapet=max(parapet,smooth(.957,.453,test.at))
  }
  if(!r.rim&&support(list,x+nx*.52,o.hi+.78,z+nz*.52)>level-.351)return
  if(!r.rim&&p.y<o.hi-.086)return {preparing:true,level}
  // Once the shoulder is clear and below the coping, carry the
  // foot over to the actual upright face of the same stone.
  if(r.rim&&r.over>.92&&across>=.404&&p.y<level+.263){
    return {o,tx,tz,side:e.hand,nx,ny:0,nz,plane:e.plane,skin:across,
      rolling:true,ahead,behind,contact:true,closing:0}
  }
  return {o,tx,tz,side:0,nx:0,ny:1,nz:0,plane:level,roof:true,
    skin:p.y-level,across:e.hand*across,ahead,behind,closing:0,contact:true,rim:e,parapet}
}
// A long shop wall beside steps can be built of several narrow
// blocks. Count its real span at toe height. A gap, a change of plane
// or an opening breaks the chain. We still load the individual stone.
function jointSpan(p,o,list,nx,nz,tx,tz,gap,behind,ahead){
  const line=p.x*nx+p.z*nz-gap
  const spans=[]
  for(const b of list){
    if(b===o||b.kind!=='wall'||b.round||b.actor||b.craft||b.crossing||b.grove||
       b.yielding||b.slopes||b.leanX||b.hi-b.lo<.98||b.lo>p.y-.129||b.hi<p.y+.086)continue
    const d=abs(b.c*nx-b.s*nz),w=abs(b.s*nx+b.c*nz)
    if(max(d,w)<.999999||abs(b.x*nx+b.z*nz+d*b.w+w*b.d-line)>.074)continue
    const length=w*b.w+d*b.d,at=(b.x-p.x)*tx+(b.z-p.z)*tz
    if(abs(at)>length+5.64)continue
    spans.push([at-length,at+length])
  }
  let lo=-behind,hi=ahead
  // Entries need not be in mesh order. Only extend over a joint
  // with a real common endpoint, within construction tolerance.
  let changed=true
  while(changed){
    changed=false
    for(const [a,b]of spans){
      if(a>hi+.028||b<lo-.028)continue
      if(a<lo){lo=a;changed=true}
      if(b>hi){hi=b;changed=true}
    }
  }
  if(hi-lo>=1.836)return {behind:-lo,ahead:hi}
}
// A landing need not find a ridge. Let the tucked eagle run in the
// direction of travel over real tiles, timber and flat platforms.
// Use projected toes for elevation, never to select a bearing.
function deckHeight(o,x,z){
  if(o.slopes||o.leanX)return support([o],x,o.hi+.64,z)
  const a=x-o.x,b=z-o.z,u=abs(a*o.c-b*o.s),v=abs(a*o.s+b*o.c)
  if(o.round)return u*u/(o.w*o.w)+v*v/(o.d*o.d)<=1?o.hi:0
  return u<=o.w+.007&&v<=o.d+.007?o.hi:0
}
function deck(s,input,list,t){
  const {slide:r,vx,vy,vz,p}=s
  if(!input.tuck||r&&!r.roof||r?.rim||input.vertical>.53||s.elapsed<s.dismount||
      p.y<.84||s.threshold||s.passage>.28||s.waterRun)return
  const h=hypot(vx,vz)
  const stick=input.steer||0
  const sweep=r?.deck?t*(stick*1.66+(r.lean||0)*.827):0
  const u=r?.deck?r.tx:vx/h,w=r?.deck?r.tz:vz/h
  const tx=u*cos(sweep)-w*sin(sweep),tz=w*cos(sweep)+u*sin(sweep)
  const travel=max(.047,t*h)
  const x=p.x+tx*travel,z=p.z+tz*travel
  let o,ground=0,g=0,level=0
  for(const b of list){
    if(b.hi<max(p.y-1.294,.39)||b.lo>p.y+.32||!hardGrip(b))continue
    if(!b.slopes&&!b.leanX&&(b.hi>p.y-.145||b.hi<ground))continue
    if(abs(p.x-b.x)>b.w+b.d+.5||abs(p.z-b.z)>b.w+b.d+.5)continue
    // The foot of a stepped terrace and a flat plaza can lie under
    // a tucked flyby. Ask for a descent on broad paving. Don't steal
    // the last bank into the next wall or a line between stalls.
    const tile=b.kind==='roof'||b.kind==='reed'
    if(!tile&&!r?.deck&&min(b.w,b.d)>.92&&!input.stoop&&!(input.vertical<-.25)&&
       (b.hi<2.76&&p.y-b.hi>.557||b.hi<3.61&&vy> -1.26&&s.elapsed-s.crestAt>.29))continue
    const foot=deckHeight(b,p.x,p.z)
    if(!foot||foot<=ground||foot>p.y-.141)continue
    const next=deckHeight(b,x,z)||foot
    const grade=(next-foot)/travel
    if(abs(grade)>1.06)continue
    const closing=h*grade-vy
    const skin=p.y-foot
    // A short flat binding can turn into a steep pitch within one
    // stride. Keep both feet on the roof we are already crossing.
    // Never extend this reach to a lower roof across a gap.
    const same=r?.deck&&b===r.solid
    // A long alley floor is the reference height for the dive,
    // not a roof lip. Reserve the longer reach for local supports.
    // Keep the original heel height for actual landings on paving.
    const local=tile||b.kind==='rail'||min(b.w,b.d)<2.61||
      b.hi>=2.62&&min(b.w,b.d)<15.2
    if(!local&&!r&&skin>.536+max(0,closing*t))continue
    if(r?.deck?skin>.745||!same&&closing< -8.8:
       skin>(.894+min(.268,abs(grade)*.25))+max(0,closing*t)||closing< -1.95)continue
    if(!r&&skin>(local?.862:.588)&&closing<(local?.66:1.39))continue
    o=b;ground=foot;g=grade;level=next
  }
  if(!o)return
  // A lip is only as long as its support. Pay for every stride on
  // real stone. If a second layer meets it, measure it again next tick.
  const ahead=deckHeight(o,x+tx*3,z+tz*3)>0?3.2:
    deckHeight(o,x+tx*.68,z+tz*.68)>0?1.27:.21
  return {o,tx,tz,side:0,nx:0,ny:1,nz:0,plane:ground,roof:true,deck:true,skin:p.y-ground,
    grade:g,level,across:0,ahead,behind:.5,closing:max(0,g*h-vy),contact:true}
}
function findFace(s,input,list,t){
  const {p,vx,vz,slide:r,elapsed:now}=s
  const h=hypot(vx,vz),u=vx/h,w=vz/h
  const stick=input.steer||0
  const atRoof=s.p.y>2.07&&input.tuck
  const newGrip=input.tuck&&now-s.askedFoot<.207&&s.passage<.1&&
    (max(s.gapLeft||0,s.gapRight||0)>1.112||abs(stick)>.21)
  const cross=crossing(s)
  const flick=!r&&!input.tuck&&!stick&&s.flickUntil>=now
  const request=s.wallTap>=now?s.pushSide:s.toeTap>=now?s.tapSide:0
  let cost=Infinity,pick
  function plane(o,nx,nz,gap,length,local,high){
    if(gap>4.4)return
    const pieces=length<(o.kind==='quay'?.484:.918)
    // A key stone at a quay joint supplies the knee clearance below.
    // Its tiny angled face cannot replace the bank under a loaded foot.
    if(pieces&&o.kind==='quay'&&length<.16)return
    if(pieces&&(length<.087||abs(local)>length+(r?.side?toe+.3:.1)))return
    const outside=abs(local)-length
    // Start preparing the turn only on the bank the player asked
    // for, with a live tap from a previous talon launch.
    const near=!r&&cross&&request&&gap<.791&&abs(stick)>.55&&outside>0&&outside<1.54
    // At a stone joint the front of the foot can reach the next
    // face just before the breast. Only extend a held, collinear run.
    const join=!r&&s.lastSlide?.side&&now-s.lastSlide.last<.177&&stick*s.lastSlide.side>.52&&
      nx*s.lastSlide.nx+nz*s.lastSlide.nz>.998&&s.lastSlide.hits===hits(s)
    const lip=join||r?.joining&&r.solid===o
    const rim=(!!r||cross)&&!lip&&gap>=.264&&gap<.724&&outside>0&&outside<toe+h*t
    if(!near&&!rim&&(gap<(lip?.278:.326)||outside>(lip?.59:.067)))return
    const closing=-vx*nx-vz*nz,approach=closing/h
    const dir=nx*vz-nz*vx
    // A last-second turn can set the outside foot. The player
    // must supply that direction. A neutral entry waits for real contact.
    if(!r&&approach>.846&&secondCorner(s,nx,nz))return
    const bank=!r&&approach>.87&&abs(stick)>.452&&now-s.handAt<.347
    const side=bank&&abs(dir)<.341*h?-sign(stick):dir>0?1:-1
    const tx=-side*nz,tz=side*nx
    const align=r&&!r.roof?r.nx*nx+r.nz*nz:0
    // An open-wing bank can set the foot on the loaded side. A
    // turn away from a near-parallel surface stays free. Only a
    // steep, freshly called turn can plant the opposite foot.
    const behind=length+(p.x-o.x)*tx+(p.z-o.z)*tz
    const ahead=2*length-behind
    const run=pieces&&o.kind==='wall'&&jointSpan(p,o,list,nx,nz,tx,tz,gap,behind,ahead)
    if(pieces&&!run&&!(input.tuck&&length>.089&&gap<1.233||r?.side&&length>.094))return
    const brush=flick&&s.flickSide===side&&approach>.075&&approach<.825&&behind>.062&&ahead>.714
    if(flick&&!brush)return
    if(!r&&!input.tuck&&!brush&&stick*side<.44&&!(approach>.51&&now-s.handAt<.321))return
    // Between two solver samples a fast foot travels up to a third
    // of a metre. Test the tip and the outside edge at the same time.
    const remaining=outside-abs(dir)*t,depth=gap-closing*t
    const sweep=rim?hypot(depth,max(0,remaining)):Infinity
    // A returning quay may turn *away* from the hanging foot.
    // Follow only if the pilot still leans into the bank and the
    // two physical ends meet within one talon. Never reach across
    // an opening. E alone will carry straight off the corner.
    const winding=r&&r.solid!==o&&r.solid.kind==='quay'&&o.kind==='quay'&&
      stick*r.side>.52&&side===r.side&&align>0.895&&approach<-.017&&
      r.ahead<toe+h*t&&abs(behind)<.662&&hypot(gap,min(0,behind))<.756&&
      hypot(p.x-gap*nx-behind*tx-r.x,p.z-gap*nz-behind*tz-r.z)<.321
    const lipRun=winding||rim&&r&&align>.976&&gap<toe-.051&&approach>-.12&&sweep<toe+.087
    const seam=winding||r&&side===r.side&&align>.682&&(approach>.021||lipRun)&&
      depth<toe+.033&&r.solid!==o
    const same=r&&side===r.side&&(align>.966||seam)
    if(r&&!same)return
    // A short projection on a held run can take the leading toe.
    // For a transfer, the opposite face must be within one leg stroke
    // with room for the body. Direct entries use the body sweep.
    const radius=rim||near?hypot(gap,behind):Infinity
    const transfer=rim&&!r&&s.lastPush.side===-side&&stick*side>-.42&&
      approach>.082&&approach<.82&&(radius<.6||depth>.242&&sweep<.6&&radius<.702)
    const corner=behind<0&&(lipRun||transfer)
    // A tapped inside turn may bring the folded wrist to a projecting
    // return before the feet. Anticipation only sets the pose.
    const projected=gap+behind*approach
    const requested=near&&request===side&&behind<0&&stick*side>.55&&
      approach>-.04&&approach<.29&&projected>.184&&projected<.633
    const returnFace=corner||requested
    if((near||rim)&&!returnFace&&(gap<.326||outside>.067))return
    if(!same){
      if(now<s.dismount&&s.lastSlide&&nx*s.lastSlide.nx+nz*s.lastSlide.nz>.67)return
      if(stick*side<-.62&&!cross&&approach<.26)return
      if(approach<-.058||approach>.87&&!bank||(run?run.ahead:ahead)<(input.tuck||stick*side>.49?.053:.41))return
      if(approach<.036&&!cross&&stick*side<.25&&gap>.449&&!newGrip)return
    }
    const reaching=stick*side>.55&&approach>=-.002||bank
    // A pilot may gather the open wing into a tuck exactly as the
    // wrist loads. Roll onto the same face while the elbow can still
    // support the leg. Require the original bank to be still held.
    const mantle=!r&&input.tuck&&stick*side>.6&&s.wall?.side===side&&s.wall.pressed&&
      s.wallAim?.solid===o&&s.wall.hits===hits(s)&&now-s.wall.last<.04&&
      s.wall.nx*nx+s.wall.nz*nz>.995&&behind>0&&ahead>1.01&&approach>-.016
    const offered=input.tuck&&approach<.21&&stick*side>=-.06
    // A committed dive into a wall already has a contact point.
    // Spend extra reach on a near miss or a fresh reach of the foot.
    const skirting=approach<.085||gap-max(0,approach)*max(0,ahead)>.331&&approach<.37
    const reach=!r&&skirting&&input.tuck&&(stick*side>.24||newGrip)&&
      (!cross||s.lastPush.side!==side&&now-s.lastPush.at>.143)
    const target=same?max(.91,(r.skin||0)+.04):brush?(skirting?.797:.637):
      mantle?.937:reach?1.268:offered?(skirting&&!cross&&stick*side>.118?1.029:.853):reaching?.695:.602
    const draw=!input.tuck&&!r&&stick*side>.62&&s.wall?.side===side&&s.wallAim?.solid===o&&
      s.wall.open&&now-s.wall.at>.157&&gap<.918&&ahead>1.01&&behind>0&&approach>-.039
    const eta=returnFace?(-behind-toe)/h:(gap-target)/max(draw?2.68:1,closing)
    if(eta>.195||gap>target+max(draw?.235:.14,closing*.196))return
    const crown=high&&o.hi<p.y+.086
    if(crown){
      // The toe may just reach the corner while flying across
      // and down. Require an actual bank onto the opposite side
      // and contact in this step, in both height and depth.
      if(stick*side<.52||side!==-s.lastPush.side||outside>0||approach>.816||
         hypot(max(0,depth),max(0,p.y+s.dy-o.hi))>.616||
         gap<.304||behind<.155||ahead<.793)return
    }
    const contact=winding?remaining<.115:corner?remaining<toe:requested?behind>-toe&&radius<=target:depth<=target
    const value=(winding&&!contact?1:seam?-4:same?-3:0)+max(0,eta)+abs(gap-toe)*.036+(contact?0:.74)
    if(value>=cost)return
    cost=value
    pick={o,nx,ny:0,nz,side,tx,tz,skin:gap,behind,ahead:run?run.ahead:ahead,closing,eta,contact,pieces,
      brush,draw,returnFace,rolling:!!crown,joining:(lip||returnFace)&&behind<0,plane:o.x*nx+o.z*nz+abs(nx*o.c-nz*o.s)*o.w+abs(nx*o.s+nz*o.c)*o.d}
  }
  for(const o of list){
    if(o.round||o.crossing&&!(o.kind==='bridge'&&(input.tuck||r?.solid===o))||
       o.actor||o.craft||o.yielding||o.grove)continue
    const x=p.x-o.x,z=p.z-o.z
    if(o.ridge&&atRoof&&!r?.side&&now>s.dismount&&o.hi>p.y-1.17&&o.hi<p.y+.04){
      const a=o.ridge
      const dx=p.x-a.x,dz=p.z-a.z
      const travel=dx*a.u+dz*a.w,across=dx*a.w-dz*a.u
      const along=u*a.u+w*a.w
      const gap=p.y-a.y
      if(abs(along)>(r?.roof?.694:.812)&&abs(across)<(r?.roof?.726:.619)&&travel>-.11&&travel<a.length+.11&&
        s.vy<3.36&&gap>=.176&&gap+s.dy<=(r?.roof?.986:.934)){
        const dir=sign(along),ahead=dir>0?a.length-travel:travel
        return {o,nx:0,ny:1,nz:0,tx:a.u*dir,tz:a.w*dir,side:0,skin:gap,plane:a.y,roof:true,
          behind:a.length-ahead,ahead,across:dir*across,contact:true,closing:-s.vy}
      }
    }
    // A talon rolls over the rim of a quay while the breast is
    // still above the paving. Leave higher and rising passes free.
    const low=o.kind==='quay'&&s.vy<.51&&p.y<1.87
    const held=r?.solid===o,slab=held&&o.kind==='beam'
    const cap=r?.side&&now-r.capAt<.203&&p.y<=o.hi+.524&&
      (held||o.kind===r.solid.kind&&abs(r.solid.hi-o.hi)<.036)
    const seam=cap||held&&(abs(p.y-r.joint)<.177&&(r.joint===o.lo?s.vy>=0:s.vy<=0)||
      r.rolling&&p.y<=o.hi+.491&&p.y>=o.hi-.126)
    const narrow=(input.tuck||held)&&hardGrip(o)&&!o.leanX&&!o.ridge&&
      (o.kind==='beam'||o.kind==='rail'||o.kind==='post'||o.kind==='bridge'||railFace(o))
    if(r?.roof||!slab&&!railFace(o)&&!narrow||o.slopes||o.hi-o.lo<(narrow?.194:.98))continue
    const high=!r&&input.tuck&&cross&&s.lastPush.down&&o.kind==='wall'&&
      s.vy< -3.8&&p.y<=o.hi+.479&&p.y-o.hi+.103<=-s.vy*.055
    if(!seam&&(!high&&o.hi<p.y+(low?-.102:.086)||o.lo>p.y-.129))continue
    if(x>o.w+o.d+4.41||x< -o.w-o.d-4.41||abs(z)>o.w+o.d+4.41)continue
    const along=x*o.c-z*o.s,across=x*o.s+z*o.c
    if(abs(along)>o.w+.18)plane(o,o.c*sign(along),-o.s*sign(along),abs(along)-o.w,o.d,across,high)
    if(abs(across)>o.d+.18)plane(o,o.s*sign(across),o.c*sign(across),abs(across)-o.d,o.w,along,high)
  }
  return pick
}
// As the body rolls, a shoulder becomes the highest point in the
// sweep. Read the underside of a projecting roof where the upper
// wrist will pass, including its sloping ends. No change to the line.
function eaves(s,a,list){
  const {p}=s
  const {nx,nz,tx,tz,skin}=a
  const run=1.02+min(3.7,s.speed*.12)
  const x=p.x+nx*(.154-skin)-tx*.8,z=p.z+nz*(.154-skin)-tz*.8
  const test={at:2}
  let height=1.35
  for(const o of list){
    if(o.kind!=='roof'&&o.kind!=='reed'&&!o.lintel)continue
    const gap=o.lo-p.y
    if(gap<.049||gap>=height)continue
    test.at=2
    if(intersect(test,o,x,o.lo,z,tx*run,0,tz*run,.21,.016))height=gap
  }
  return smooth(1.35,.399,height)
}
function keyStone(s,a,list,length,shift){
  const {p}=s,{nx,nz,tx,tz}=a
  const x=p.x+tx*length,z=p.z+tz*length
  for(const o of list){
    if(o.kind!=='quay'||o.w>0.34||o.d>0.34||o.hi<p.y-.11||o.lo>p.y-.13)continue
    const dx=x-o.x,dz=z-o.z
    if(abs(dx)>1.23||abs(dz)>1.23)continue
    const u=clamp(dx*o.c-dz*o.s,-o.w,o.w)
    const v=clamp(dx*o.s+dz*o.c,-o.d,o.d)
    const rx=dx-u*o.c-v*o.s,rz=dz+u*o.s-v*o.c
    const w=rx*nx+rz*nz,t=rx*tx+rz*tz
    if(w<.163||w>toe+.093||abs(t)>toe)continue
    const draw=sqrt(max(0,toe*toe-t*t))-w
    if(draw>shift){
      shift=min(draw,.153)
      if(s.slide){s.slide.key=o;s.slide.keyAt=s.elapsed}
    }
  }
  return shift
}
// On takeoff the rear leg is still extending. Give that claw the
// same contact with a projecting stone as the front one. Correct
// only the swept stance at actual touch, never the outgoing velocity.
function trailingToe(s,r,list){
  if(!r||r.solid?.kind!=='quay'||s.elapsed-r.last>.096||s.impact>.18||r.startHit!==s.hitCount||s.knock)return
  const {nx,nz,tx,tz}=r
  const along=s.dx*tx+s.dz*tz,away=s.dx*nx+s.dz*nz
  if(!(away>0&&along>0))return
  const shift=keyStone(s,r,list,along,away)
  if(shift>away){
    s.dx+=nx*(shift-away)
    s.dz+=nz*(shift-away)
  }
}
// The leg can fold up over the cap of a short upright while the
// other foot stays on the main face. Only a tucked, loaded run can
// do this. Keep the heading, speed and sweep, including any ceiling.
function stepCap(s,r,a,t,input,list,length){
  if(!input.tuck||input.stoop||input.vertical<-.12||a.roof||r.anchor||r.joining||
     r.metres<.22||s.vy< -2.45||s.vy>5||length<.061)return
  const {p}=s,{tx,tz}=a
  const foot=length/t
  const probe=min(2.59,.303+.073*foot)
  let rise=0
  for(const o of list){
    if(o===a.o||o.hi<p.y-.326||o.hi>p.y+.432||o.lo>p.y||o.pile||!turnable(o))continue
    const x=o.x-p.x,z=o.z-p.z,d=x*tx+z*tz
    if(d<-.78||d>probe+o.w+o.d+.472)continue
    const test={at:1}
    if(!intersect(test,o,p.x,p.y,p.z,tx*probe,0,tz*probe,.415,.336))continue
    const need=o.hi+.328-p.y
    if(need<=0)continue
    // Share the lift over the remaining distance. Do not overshoot
    // the cap, nor put the ankle through the upper edge of the wall.
    const now=min(.123,need*min(1,1.32*length/max(.01,test.at*probe)))
    if(o.hi+.328>a.o.hi+.522||now<=rise)continue
    if(!r.cap||s.elapsed-r.capAt>.22)r.seat=p.y
    r.cap=o;r.capAt=s.elapsed
    rise=now
  }
  if(rise)s.dy=max(s.dy,rise)
  else if(s.elapsed-r.capAt<.202&&s.elapsed-r.capAt>.048&&(input.vertical||0)<.16){
    // The ankle opens after the cap has gone behind the heels.
    const drop=clamp(p.y-r.seat,0,.066)
    if(drop)s.dy=min(s.dy,-drop)
  }
}
// A foot can keep its line under the low joists of a market stall.
// Stop the upward part of the stride at real headroom. Keep all
// horizontal control, including a kick. This runs only on the wall.
function overhead(s,r,list){
  const {p}=s,{tx,tz}=r
  const test={at:1}
  let gap=1.08
  const length=min(2.91,.87+s.speed*.087)
  for(const o of list){
    const h=o.lo-p.y
    if(h<.191||h>=gap||o===r.solid||o.slopes||o.leanX||!hardGrip(o))continue
    test.at=1
    if(intersect(test,o,p.x,o.lo,p.z,tx*length,0,tz*length,.41,.015))gap=h
  }
  return gap
}
function endSlide(s,delay){
  if(s.slide)s.lastSlide=s.slide
  s.slide=s.wall=s.wallAim=s.wallLeave=null
  s.dismount=s.elapsed+delay
  s.toeTap=-1
}
function drive(s,t,vx,vy,vz){
  const change=.5*(vx*vx+vy*vy+vz*vz-s.vx*s.vx-s.vy*s.vy-s.vz*s.vz)
  if(change>0)s.work+=change
  else s.brakingWork-=change
  s.dx+=(vx-s.vx)*t*.5;s.dy+=(vy-s.vy)*t*.5;s.dz+=(vz-s.vz)*t*.5
  s.vx=vx;s.vy=vy;s.vz=vz
}
function track(s,a,r,force){
  const {p,vx,vy,vz}=s
  const {nx,ny,nz,skin,tx,tz,side,o}=a
  // Squeeze a jet from the actual waterline. A low step over dry
  // stone still sheds grit. Never trigger either from the camera.
  const wet=!a.roof&&s.flareFloor<.051&&p.y<.624&&o.lo<.16
  const kick=force>.976
  if(wet&&!kick)force=min(.96,force*(.89+.337*smooth(18,36,hypot(vx,vz))))
  // Reed crowns shed the same dry fibres as a direct strike. The
  // point belongs to the sole, so never project a wrist mark here.
  const reed=a.roof&&o.kind==='reed'
  moment(s,'scuff',p.x-nx*skin,p.y-ny*skin,p.z-nz*skin,{
    surface:reed?'reed':a.roof?'roof':'wall',fixed:!a.roof||reed,printed:a.roof?false:undefined,
    talons:true,wet,kick,nx,ny,nz,tx,tz,side,lo:o.lo,hi:o.hi,force,closing:max(1,a.closing),
    run:hypot(vx,vz),behind:max(0,a.behind),ahead:max(0,a.ahead),vx,vy,vz})
  r.mark=s.elapsed
}
function jump(s,t,input,r,a,list){
  const h=max(hypot(s.vx,s.vz),r.spring||0)
  const {side,tx,tz,nx,nz}=a,stick=input.steer||0
  const now=s.elapsed
  const last=s.lastPush
  const linked=last&&now-last.at<3.6&&hits(s)===last.hits&&nx*last.nx+nz*last.nz<.69
  const chain=linked?last.chain+1:1
  const perfect=r.metres>3.21&&(a.ahead<2.72||now-r.at>.29&&now-r.at<.54)
  // Press the low bank through the first stride to sprint along
  // the water. The energy available comes from the load on entry.
  // A neutral hand, an opposite bank or a tuck gets the full arc.
  const low=r.solid?.kind==='quay'||(r.lo<.16&&s.floor<.051)
  const lean=low&&r.banked&&side?smooth(.44,.94,side*stick)*smooth(1.9,1.16,s.p.y):0
  const springBack=min(1.91,r.load*.085)*lean*smooth(2.61,.52,r.metres)
  const boost=2.65+springBack+1.61*smooth(.4,4.36,r.metres)+min(1.66,.56*(chain-1))+(perfect?1.31:0)
  let next=max(h,min(40.7,h+boost))
  // A knee cannot extend fully where the opposite wall is within
  // reach. A narrow alley shortens the sideways stroke, never the run.
  const space=a.roof?Infinity:opposite(a===r?r:{...a,solid:a.o},s,list)
  // A quick plant skates forward. A longer run lets the knees
  // compress and loads a deeper cut across the street. A/D can
  // still turn either stroke into a dash or a full cutback.
  const pressure=smooth(21.85,26.71,h)*smooth(0,10.1,r.metres)
  // A fast transfer lands with the joints already compressed.
  // That energy is available for a second cut immediately, or for
  // a deeper stroke as the legs extend after another long run.
  const preload=smooth(11.2,20.8,r.load)
  const arc=.414+.181*pressure+.088*preload*(1-pressure+smooth(10.6,16.3,r.metres))
  // A low bank at canal pace needs a standing jump, not a short
  // running stride. Let the knees add lateral speed before the
  // wing takes over. No target or clearance probe sets this angle.
  const spring=a.roof?0:smooth(2.75,.73,s.p.y)*smooth(25,18,h)*smooth(.38,1.88,r.metres)
  const regular=clamp(arc+(0.592-arc)*spring-(.254+(0.14-.254)*spring)*side*stick,.203,.846)
  // On a bend the rear leg still has its original tangent. Project
  // its push onto the new normal until the stride has turned over.
  // Real wall normals only. The kick never seeks a gap or another wall.
  const twist=clamp(r.startTx*nx+r.startTz*nz,0,.455)
  const narrow=.043*sqrt(1-twist*twist)+.999*twist
  const driveLine=lean*smooth(5,3.15,r.metres)
  const angle=regular+(narrow-regular)*driveLine
  // Roll onto an edge with A/D. A short touch launches forwards,
  // a held lean can cut hard across a lane. Release to centre.
  const set=max(0,(r.lean||0)*sign(stick))
  const spill=r.rim&&(input.vertical||0)<-.32&&!input.stoop
  // Pitching off a coping midway through the roll spends the
  // loaded outside foot. Inward banking still chooses the roof.
  const tip=spill&&stick*r.rim.hand<.16?-r.rim.hand*(.441+.19*set):stick*(.373+.388*set)
  const out=a.roof?tip:min(angle,max(.069,space/(next*.249)))
  const ux=a.roof?-tz:nx,uz=a.roof?tx:nz
  const along=sqrt(1-out*out)
  const old=s.dy
  const rise=a.roof?2.21:1.01
  let climb=clamp(.27*s.vy+rise+(input.vertical||0)*3.31-(input.stoop?6.42:0),-7,7)
  if(r.rim){
    // Vault over the tiles with the inside leg, or flatten the
    // kick across the street. Only the loaded foot buys this lift.
    const pull=input.vertical||0,inward=max(0,stick*r.rim.hand)
    const bank=input.stoop||pull<-.061?0:inward*(.63+.29*set)
    if(spill){
      const pace=hypot(h,s.vy)
      const speed=max(pace,min(41.16,pace+boost))
      // The legs drive out before the nose turns down. Deeper
      // rolls can leave steeper, once the breast has room.
      climb=inward>.16?max(4.32,speed*.239):-speed*(.059+.341*smooth(.35,1,r.over||0))
      next=sqrt(max(0,speed*speed-climb*climb))
    }else if(bank||pull>.1||s.vy>1&&pull>-.061&&!input.stoop){
      const pace=hypot(h,s.vy)
      const speed=max(pace,min(41.16,pace+boost))
      climb=clamp(.84*s.vy+2.44+max(pull,bank)*.408*speed,-7,speed*.74)
      next=sqrt(max(0,speed*speed-climb*climb))
    }
  }
  if(r.deck&&!input.stoop&&(input.vertical||0)>-.32){
    const pace=hypot(h,s.vy)
    const speed=max(pace,min(41.16,pace+boost))
    climb=clamp(3.17+max(0,s.vy)+max(0,input.vertical||0)*9.13,3.17,.74*speed)
    next=sqrt(max(0,speed*speed-climb*climb))
  }
  if(r.rise&&!a.roof){
    const pace=hypot(h,s.vy)
    const speed=max(pace,min(41.16,pace+boost))
    const carry=clamp(1+(input.vertical||0)-(input.stoop?1:0))
    climb=clamp(climb+(.88*s.vy+1.7+(input.vertical||0)*5.54-climb)*carry,-7,speed*.733)
    next=sqrt(max(0,speed*speed-climb*climb))
  }
  if(r.dive){
    const pace=hypot(h,s.vy)
    const speed=max(pace,min(41.16,pace+boost))
    const down=smooth(.102,.92,-(input.vertical||0))
    // Flick off the lip early for the steep slash. With longer
    // contact the bending leg drives more of that speed forward.
    const set=smooth(.081,.264,now-r.at)
    const angle=.74-.238*set
    const flat=clamp(1.53+.13*s.vy,-2.46,5.12)
    climb=flat+(-speed*angle-flat)*down
    next=sqrt(max(0,speed*speed-climb*climb))
  }
  // Only spend the first part of a fast kick at the ankle. The
  // wing supplies the rest as it opens, along the actual new line.
  // The steering wheel remains live throughout this extension.
  const travel=side&&!r.rise&&!r.dive&&!r.anchor&&!r.wheel?smooth(22,30,h):0
  const stroke=travel*.912*max(0,next-h)
  const free=next-stroke
  s.extension=stroke>.01?{at:now,applied:0,stroke,hits:hits(s)}:null
  drive(s,t,(tx*along+ux*out)*free,climb,(tz*along+uz*out)*free)
  s.dx=s.vx*t;s.dz=s.vz*t;s.dy=climb*t
  trailingToe(s,r,list)
  if(a===r)s.brakingWork+=9.81*(old-s.dy)
  s.wallTap=-1;s.pushUntil=now+.19;s.shearOff=now+.186
  if(side>0)s.checkRight=max(s.checkRight,.83)
  if(side<0)s.checkLeft=max(s.checkLeft,.83)
  s.wallRush=1
  s.lastPush={side,x:s.p.x,y:s.p.y,z:s.p.z,at:now,nx,nz,foot:true,roof:!!a.roof,
    down:!!(r.dive||spill)&&climb< -4.08,
    before:h,after:next,metres:r.metres,chain,momentum:chain,hits:hits(s),bracing:!a.roof,braceUntil:now+.69}
  s.rebounds=chain;s.mostRebounds=max(chain,s.mostRebounds)
  // A loaded leg may start this step below ordinary flying speed.
  // Publish the speed of the actual push for its score and camera.
  if(r.spring||r.rise||r.rim||r.dive)s.speed=hypot(s.vx,s.vy,s.vz)
  s.pushCount++;s.footKicks++
  if(a!==r)track(s,a,r,1)
  r.edgeUntil=-1
  award(s,'push',chain>1?'Talon chain ×'+chain:r.rim?'Edge launch':a.roof?'Ridge launch':perfect?'Sweet spot':'Talon launch',
    (perfect?280:202)+min(5,chain-1)*60,'push:'+s.pushCount,{side,nx,nz,roof:!!a.roof,feet:true,metres:r.metres,streak:chain,before:h,after:next,perfect})
  endSlide(s,.28)
}
// The body sweep just reached this material. Only a live static
// support can catch a foot. Cloth, boats, people, foliage and shutters
// still use their own responses. No route lookahead runs here.
const hardGrip=o=>!o.actor&&!o.craft&&!o.crossing?.boat&&!o.grove&&!o.yielding&&!o.rack&&
  !o.dx&&!o.dz&&o.kind!=='crowd'&&o.kind!=='paddler'&&o.kind!=='boat'&&
  o.kind!=='cloth'&&o.kind!=='leaves'&&o.kind!=='goods'&&o.kind!=='shutter'

function loadSide(s,k,side,input,pace){
  const {p,elapsed:now}=s
  const {solid:o,nx,nz,plane}=k,tx=-side*nz,tz=side*nx
  const length=abs(o.c*tx-o.s*tz)*o.w+abs(o.s*tx+o.c*tz)*o.d
  const ahead=max(.01,length+(o.x-p.x)*tx+(o.z-p.z)*tz)
  const r=s.slide={at:now,last:now,side,nx,ny:0,nz,roof:false,hits:hits(s),metres:0,mark:-1,
    startTx:tx,startTz:tz,startHit:s.hitCount,solid:o,tx,tz,plane,ahead,
    x:p.x-nx*toe+tx*ahead,z:p.z-nz*toe+tz*ahead,lo:o.lo,hi:o.hi,
    turnLip:true,banked:!input.tuck,pressAt:now,load:k.closing,before:k.pace,
    outside:side*input.steer<-.13,free:!input.tuck,braced:true,skin:toe,behind:0}
  // For the chase and the city clock, measure the arc the player
  // actually committed to. Entering a parallel wall costs no time.
  const change=atan2(-tx,-tz)-s.yaw
  r.cut=smooth(.91,1.94,abs(atan2(sin(change),cos(change))))
  s.dismount=-1;s.slideCount++;s.wallLeave=s.wallAim=null
  s.wall=s.lastPress=r;s.wallDistance=0
  s.wallView=max(.4,s.wallView)
  moment(s,'plant',p.x,p.y,p.z,{side,nx,ny:0,nz,speed:pace,closing:k.closing,roof:false})
  return r
}
function setVelocity(s,vx,vy,vz){
  const change=.5*(vx*vx+vy*vy+vz*vz-s.vx*s.vx-s.vy*s.vy-s.vz*s.vz)
  if(change>0)s.work+=change
  else s.brakingWork-=change
  s.vx=vx;s.vy=vy;s.vz=vz
}
// Read the breast sweep at its current velocity. A heading that
// misses by a feather is a flyby. This never writes position, yaw
// or velocity. Only the contact solver can put weight on the feet.
export function readStone(s,input,list){
  const {p,vx,vy,vz,elapsed:now,rushFace:prior}=s
  s.rushFace=null
  if(s.wallChoice||s.knock||!s.manual||s.directed||s.waterRun||s.entryPitch||s.windowPass||
     input.plunge||input.brake||s.threshold||s.passage>.22||s.impact>.27)return
  const h=hypot(vx,vz)
  if(h<8.7||abs(vy)>h*1.24)return
  const span=.168,dx=vx*span,dy=vy*span,dz=vz*span
  let o,nx,nz,eta=span
  const probe={}
  for(const b of list){
    if(b.yielding||b.grove||b.actor||b.kind==='cloth'||b.kind==='leaves'||b.kind==='goods'||
       b.hi<p.y+min(0,dy)-.22||b.lo>p.y+max(0,dy)+.22)continue
    probe.at=eta/span
    if(!intersect(probe,b,p.x,p.y,p.z,dx,dy,dz,.389,.219)||probe.interior||
       probe.nx*dx+probe.nz*dz+probe.ny*dy>=-.000001)continue
    eta=span*probe.at
    o=b;nx=probe.ny?0:probe.nx;nz=probe.ny?0:probe.nz
  }
  if(!o||o.pile||o.round||!hardGrip(o)||o.hi-o.lo<.16||
     now<s.noHold&&o===s.releasedFace)return
  const same=prior&&prior.nx*nx+prior.nz*nz>.952&&now-prior.at<.221
  const square=-(nx*vx+nz*vz)/h
  if(square<(same?.845:.882))return
  const hand=sign(nx*vz-nz*vx)||s.slide?.side||1
  const k=s.rushFace=same?prior:{at:now,hand,nx,nz,span,stooping:input.stoop}
  k.eta=eta;k.solid=o;k.hi=o.hi
  if(abs(input.steer||0)>.25){k.turn=sign(input.steer);k.turnAt=now}
  else if(now-k.turnAt>.087)k.turn=0
  if(abs(input.vertical||0)>.31){k.pitch=sign(input.vertical);k.pitchAt=now}
  else if(now-k.pitchAt>.106)k.pitch=0
  if(!input.stoop)k.stooping=false
}
export function catchStone(s,hit,o,input){
  const {nx,ny,nz}=hit
  // The first running step can reach a lintel before a climb
  // has even been chosen. The wrist folds against its underside.
  // Turn along the same wall without a second impact.
  const step=s.wallChoice
  if(step&&!step.down&&(step.up||s.vy>.05)&&ny<-.57&&hardGrip(o)){
    step.up=step.pitch=0
    step.lintel=o
    // Run beneath a deep lintel. Keep its underside on the wings,
    // and let the very next bank or tap redirect this stroke.
    step.at=s.elapsed-.161
    step.turn=sign(input.steer||0)||step.turn||-step.hand
    const rate=step.speed*.72
    setVelocity(s,step.turn*step.nz*rate,0,-step.turn*step.nx*rate)
    return true
  }
  // Aim and fold are a prediction. A real stone frame has priority
  // when the breast catches it, on either side of an open room.
  const jamb=s.windowPass&&o.flyThrough&&o.flyThrough===s.windowPass.r?.id&&
    o.kind==='wall'&&max(o.w,o.d)<.42&&input.tuck&&!input.brake
  if(!s.instinct||!s.manual||s.directed||s.knock||s.waterRun||s.entryPitch||s.windowPass&&!jamb||
    input.plunge||ny||!hardGrip(o)||o.hi-o.lo<.16||s.elapsed<s.noHold&&o===s.releasedFace)return false
  if(step){
    // A post rooted in a curb can send the first step into the curb
    // in the very same sweep. Put the other foot on the return. Both
    // horizontal faces share a vertical tangent, so keep the load on
    // the original step and let the player turn off either foot.
    if(step.level&&!step.lintel&&!step.up&&!step.down&&o!==step.solid&&
       s.elapsed-step.at<.06&&nx*s.vx+nz*s.vz<-.1&&abs(step.nz*nx-step.nx*nz)>.15){
      step.flank={toward:sign(step.nx*nz-step.nz*nx),hi:o.hi}
      step.level=false
      step.turn=0
      step.chisel=0
      setVelocity(s,0,step.entry,0)
      return true
    }
    if(step.up&&step.nx*nx+step.nz*nz>.68){
      setVelocity(s,0,s.vy,0)
      return true
    }
    return false
  }
  const {p,vx,vy,vz,elapsed:now}=s
  const closing=-(nx*vx+nz*vz),h=hypot(vx,vz),pace=hypot(h,vy)
  if(closing<.022||h<5.2)return false
  const face={solid:o,nx,nz,at:now,plane:p.x*nx+p.z*nz-.39,pace,closing,hi:o.hi,jamb,
    speed:clamp(pace,14.25,44),stooping:input.stoop,hand:sign(nx*vz-nz*vx)||1}
  // At a wedge the new tangent can go straight back through the
  // previous face. Treat the two contacts as a single closed end,
  // before they can hand the same impulse back and forth.
  const old=s.slide
  const wedge=old?.side&&!old.roof&&o!==old.solid&&now-old.last<.033&&
    nx*old.nx+nz*old.nz<-.071&&closing>h*.084&&
    old.tx*nx+old.tz*nz<-.062&&abs(old.plane-p.x*old.nx-p.z*old.nz)<.51
  if(wedge){
    face.nx=-old.tx;face.nz=-old.tz
    face.plane=p.x*face.nx+p.z*face.nz-.39
    face.hand=old.side
    face.corner=old.solid
  }
  // On the rounded side of a narrow jamb the tucked bird can
  // trail the outside foot. Save its heading until it clears the
  // same corner. A flush centre hit takes the ordinary wall choice.
  const rim=jamb&&abs(nx*o.c-nz*o.s)>.045&&abs(nx*o.s+nz*o.c)>.045&&
    abs(nx*vz-nz*vx)>h*.039&&!wedge
  const direct=wedge||closing/h>.849&&!rim
  if(s.slide)endSlide(s,0)
  s.wall=s.wallLeave=s.wallAim=s.wallPalm=s.slidePeek=s.lastPress=null
  s.impact=min(s.impact,.084);s.rebound=0
  s.shearOff=s.pushUntil=s.wallTap=s.toeTap=-1
  s.beating=false;s.pending=0
  if(direct){
    // The player decides where the stored load goes. Never pick a
    // side from a few centimetres of incidental drift on a square hit.
    // A chapel or stepped roof can rise again a few metres after the
    // first ledge. Finish the same upward stroke on contact. Pitch down,
    // bank or brake to interrupt it. It cannot start from level flight.
    const reach=now-s.crestAt
    if(reach>0&&reach<.237&&vy>1.7&&s.lastRise&&now-s.lastRise<1.52&&
       !(input.steer||input.brake||input.stoop||input.vertical<-.16)){
      face.pitch=1
      face.up=now
      face.hand=s.riseHand||face.hand
      face.linked=true
    }
    const lead=s.rushFace
    if(lead&&lead.nx*nx+lead.nz*nz>.83){
      face.lead=now-lead.at
      face.tap=lead.tap
      face.turn=lead.turn
      face.pitch=face.pitch||lead.pitch
      face.stooping=lead.stooping
    }
    // Even a dead square arrival rolls into a running stroke.
    // A purely vertical toe plant leaves both tangents open. Keep
    // a short late window for the hand to redirect it at speed.
    face.chisel=abs(nx*vz-nz*vx)/h
    face.beat=clamp(.206-(face.lead||0)*.78,.076,.194)
    face.downhill=vy<-.18*pace&&p.y>max(s.floor||0,o.lo)+2.7
    // A low miss under a real opening may take the sill sideways.
    // Rising from a skim into the lintel would spend a climb the
    // player never made. A deliberate pull still wins on contact.
    face.level=!!(turnable(o)||o.flyThrough&&p.y<max(1.07,(s.floor||0)+.664))
    if(face.level&&!face.pitch&&!(input.vertical>.31)){
      face.turn=sign(input.steer||0)||face.turn||-face.hand
    }
    face.entry=clamp(face.speed*.624,8.8,24.4)
    s.rushFace=null
    s.wallChoice=face
    s.wallClamps++
    s.track=atan2(face.nx,face.nz)
    s.checkLeft=s.checkRight=1
    const drop=(face.pitch<0||face.downhill&&!face.pitch)&&p.y>max(s.floor||0,o.lo)+.61
    if(face.level&&face.turn)setVelocity(s,face.turn*nz*face.entry,0,-face.turn*nx*face.entry)
    else setVelocity(s,0,drop?-face.entry:face.entry,0)
    moment(s,'brace',p.x,p.y,p.z,{nx:face.nx,nz:face.nz,closing,speed:pace,surface:o.kind})
  }else{
    const next=h*(1-.046*(closing/h)**2)
    const r=loadSide(s,face,face.hand,input,next)
    if(rim)r.rake={x:vx/h,z:vz/h,pace:next}
    if(turnable(o)&&!o.flyThrough&&input.tuck&&input.steer*r.side>.44){
      r.anchor=next
      const speed=min(next,(o.w+toe)*8.9)
      setVelocity(s,r.tx*speed,vy,r.tz*speed)
    }else setVelocity(s,r.tx*next,vy,r.tz*next)
  }
  return true
}
function carry(s,t,x,y,z){
  const before=s.dy
  setVelocity(s,x,y,z)
  s.dx=x*t;s.dy=y*t;s.dz=z*t
  s.brakingWork+=9.81*(before-s.dy)
}
// Only a deliberate climb can reach past a lip. A Venetian roof
// can cover several angled walls with a single triangulation. Test the
// actual upward sweep under the shoulder, never its bounding rectangle.
// The second foot can step around a return but cannot cross a street.
function roofReach(s,k,list){
  const {p}=s,{nx,nz,plane}=k
  const skin=p.x*nx+p.z*nz-plane
  const x=p.x+nx*(.452-skin),z=p.z+nz*(.452-skin)
  const test={at:1}
  const reach=clamp(.73+s.vy*.073,1.42,2.95)
  const foot=[]
  for(const o of list){
    if(o===k.solid||!hardGrip(o)||o.hi<p.y-.49||o.lo>p.y+reach+.31)continue
    const u=(x-o.x)*o.c-(z-o.z)*o.s,v=(x-o.x)*o.s+(z-o.z)*o.c
    if(abs(u)>o.w+1.72||abs(v)>o.d+1.72)continue
    foot.push(o)
    if(o.lo<=k.hi+.65&&o.hi>k.hi){
      // Extend the climb up a higher course only where that course
      // actually stands above this hand. A ridge metres inland does
      // not add its full height to the outermost ankle stroke.
      const h=support([o],x-nx*.54,o.hi+1,z-nz*.54)
      if(h>k.hi)k.hi=h
    }
  }
  function free(a,b){
    for(const o of foot){
      test.at=1
      if(intersect(test,o,a,p.y,b,0,reach,0,.428,.303))return false
    }
    return true
  }
  let xx=x,zz=z
  if(!free(x,z)){
    // The shortest clear stance, preferring a straight extension.
    // The radial component never goes through the supporting wall.
    let best=Infinity
    for(const a of [0,.43,-.43,.84,-.84,1.24,-1.24,1.57,-1.57]){
      const c=cos(a),b=sin(a)
      const dx=c*nx+b*nz,dz=c*nz-b*nx
      for(let d=.098;d<=1.16&&d<best+.18;d+=.181){
        if(!free(x+dx*d,z+dz*d))continue
        let lo=max(0,d-.181),hi=d
        for(let i=0;i<4;i++){
          const f=.5*(lo+hi)
          if(free(x+dx*f,z+dz*f))hi=f
          else lo=f
        }
        const cost=hi*(1+.069*abs(a))
        if(cost<best){
          xx=x+dx*hi;zz=z+dz*hi
          best=cost
        }
        break
      }
    }
  }
  const dx=xx-p.x,dz=zz-p.z
  const step=min(1,.164/max(.001,hypot(dx,dz)))
  return {x:dx*step,z:dz*step}
}
function choose(s,k,t,input,list){
  const {nx,nz,speed}=k,{elapsed:now,p}=s
  const age=now-k.at
  const bank=input.steer||0,pitch=input.vertical||0
  if(s.waterRun||s.directed||s.windowPass&&!k.jamb||s.knock){s.wallChoice=null;return false}
  if(!input.stoop)k.stooping=false
  const up=pitch>.31,down=pitch<-.31||input.stoop&&!k.stooping
  if(abs(bank)>.24)k.turn=sign(bank)
  // A held bank into solid stone loads the upward step. Once the
  // wing clears that edge, the same bank may carve across it.
  if(k.flank&&k.turn===k.flank.toward&&p.y<k.flank.hi+.229){
    k.turn=0
    if(!k.lintel&&!k.down&&!down)k.pitch=1
  }
  const low=p.y<=max(s.floor||0,k.solid.lo)+.48
  if(up&&!k.lintel||down&&!low)k.pitch=up?1:-1
  if(k.tap||input.brake||input.plunge){
    // Push away only on an explicit stroke. Brake drops the grip.
    const kick=k.tap&&!input.brake
    const out=kick?min(43,speed+4.1):2.35
    const tangent=kick?.7*bank:0
    const normal=sqrt(1-tangent*tangent)
    carry(s,t,out*(normal*nx+tangent*nz),kick?5.3+8.1*pitch:0,out*(normal*nz-tangent*nx))
    s.wallChoice=null;s.noHold=now+.147;s.releasedFace=k.solid
    s.dismount=now+.167;s.recovery=1
    if(kick){
      s.speed=hypot(s.vx,s.vy,s.vz)
      s.wallRush=1;s.pushCount++;s.footKicks++
      award(s,'push','Wall spring',213,'push:'+s.pushCount,{feet:true,side:0,nx,nz,after:out})
    }
    return true
  }
  if(!k.up&&!k.down){
    if(k.pitch<0&&low)k.pitch=0
    if(!k.pitch&&!k.turn&&(age>=k.beat||p.y>k.hi+.236||k.lintel)){
      if(k.chisel>.197&&!k.corner||k.lintel)k.turn=-k.hand
      else k.pitch=k.downhill&&!low?-1:1
    }
  }
  if(!k.up&&!k.down&&k.pitch){
    if(k.pitch>0){k.up=s.lastRise=now;s.riseHand=k.hand}
    else k.down=now
    k.turn=0
  }
  if(k.down&&low){k.down=k.pitch=0;k.turn=k.turn||-k.hand}
  if(k.turn&&(!(k.up||k.down)||now-(k.up||k.down)>.081)){
    // Left means camera left as seen on approach. Take the stored
    // speed along the chosen tangent, never toward a surveyed gap.
    const side=-k.turn,next=min(42,speed+1.84)
    s.wallChoice=null
    const r=loadSide(s,k,side,input,next)
    r.flex=.82
    const rise=k.up||k.down?clamp(s.vy,-.42*next,.62*next):clamp(s.vy*.24,-3.54,4.56)
    const h=sqrt(next*next-rise*rise)
    carry(s,t,r.tx*h,rise,r.tz*h)
    s.wallRush=.726;s.recovery=1
    s.speed=next
    award(s,'wall','Cut across',169,'brace:'+s.wallClamps,{side,nx,nz,feet:true})
    return true
  }
  if(k.up||k.down){
    if(k.up&&down&&!low){k.up=0;k.down=now}
    else if(k.down&&up){
      k.down=0;k.up=s.lastRise=now;s.riseHand=k.hand
    }
    if(k.down)k.lintel=null
    const run=now-(k.up||k.down)
    const rate=min(41.3,max(20,speed+4.79))*(.635+.365*smooth(0,.109,run))
    const shift=k.up?roofReach(s,k,list):{x:0,z:0}
    const high=p.y-k.hi
    s.wallRush=damp(s.wallRush,.78,17,t)
    if(k.up&&high>.647){
      // Turn the last ankle stroke over the edge and give the air
      // back to the pilot. No targeting, the bearing is the normal.
      const v=min(43,speed+4.66)
      carry(s,t,-nx*v,max(4.22,v*.262),-nz*v)
      s.wallChoice=null;s.dismount=now+.115
      s.recovery=1;s.wallRush=1;s.crestAt=now;s.crestFoot=k.solid
      s.pushCount++;s.footKicks++
      s.speed=hypot(s.vx,s.vy,s.vz)
      award(s,'push','Over the lip',285,'push:'+s.pushCount,{feet:true,side:0,nx,nz,after:v,climb:true})
      return true
    }
    {
      carry(s,t,0,k.up?rate:-min(rate,19),0)
      // The body sweep credits only actual travel after any lintel.
      if(!(now-k.printed<.061)){
        moment(s,'scuff',p.x-nx*.43,p.y,p.z-nz*.43,{surface:'wall',fixed:true,
          talons:true,nx,ny:0,nz,tx:0,tz:0,side:k.hand,lo:k.solid.lo,hi:k.hi,force:.69,closing:1,
          run:rate,behind:.42,ahead:1,vx:0,vy:s.vy,vz:0})
        k.printed=now
      }
    }
    s.dx=shift.x;s.dz=shift.z
  }else{
    const downstroke=k.downhill&&!low&&p.y>max(s.floor||0,k.solid.lo)+.75
    carry(s,t,0,(downstroke?-1:1)*k.entry,0)
    const shift=clamp(.451-(p.x*nx+p.z*nz-k.plane),-.039,.039)
    if(!k.lintel){s.dx=nx*shift;s.dz=nz*shift}
  }
  s.track=atan2(nx,nz)
  s.turn=s.bankRate=0;s.bank=damp(s.bank,0,24,t)
  return true
}
// Grip a round post by *banking into* it with the feet out.
// A neutral line between piles stays straight. Grab only the side
// in reach of the talons. A direct impact can still break a pile.
function turnable(o){
  return (o.round||o.kind==='post'||o.kind==='pier')&&o.w>.038&&o.d>.038&&
    max(o.w,o.d)<(o.round?.643:.362)&&abs(o.d-o.w)<.102&&hardGrip(o)
}
function edgeAt(o,nx,nz){
  if(o.round||o.pile)return max(o.w,o.d)
  return o.w*abs(nx*o.c-nz*o.s)+o.d*abs(nx*o.s+nz*o.c)
}
function poleRadius(o,nx,nz){
  const rim=edgeAt(o,nx,nz)+toe
  if(o.round||o.pile)return rim
  // The expanded breast sweep on a small square post has four
  // genuine corners. Keep the ankle beyond the approaching one.
  const u=abs(nx*o.c-nz*o.s),v=abs(nx*o.s+nz*o.c)
  return max(rim,min((o.w+.414)/max(u,.001),(o.d+.414)/max(v,.001)))
}
function reachPost(s,t,input,list){
  const {p,vx,vz,elapsed:now}=s
  if(!input.tuck||abs(input.steer||0)<.248||s.slide||s.wall||s.threshold||s.passage>.13||
     now<s.dismount||s.wallChoice||s.target||s.waterRun||s.carry||input.brake||input.plunge)return
  const h=hypot(vx,vz)
  if(h<9.5||s.impact>.19||s.directed||!s.manual)return
  const side=sign(input.steer)
  let gap=.929,face
  for(const o of list){
    if(!turnable(o)||o.flyThrough||
       o.hi<p.y+.134||o.lo>p.y-.125||o.hi-o.lo<.46)continue
    const x=p.x-o.x,z=p.z-o.z,d=hypot(x,z)
    if(d<.41||d>gap+o.w+o.d)continue
    const nx=x/d,nz=z/d,closing=-(vx*nx+vz*nz)
    const edge=edgeAt(o,nx,nz),skin=d-edge
    if(skin<.37||skin>=gap)continue
    if(closing< -h*.019||closing>h*(o.pile?.41:.816)||(nx*vz-nz*vx)*side<0)continue
    gap=skin
    face={solid:o,nx,nz,pace:h,at:now,plane:o.x*nx+o.z*nz+edge,closing}
  }
  if(!face)return
  const r=loadSide(s,face,side,input,h)
  r.skin=gap
  r.anchor=h
  return r
}
// Resolve a fast hook around a cylinder as an arc of real radius.
// The leg stores the approach speed for a fraction of a turn. Release
// at any angle, continue tangentially or kick out with a fresh stroke.
function rollPost(s,r,t,input,list){
  if(!r?.anchor)return false
  const {p,elapsed:now}=s,{solid:o,side}=r
  const age=now-r.at,steer=(input.steer||0)*side
  const end=now>r.at+.228||!input.tuck||steer<.202||input.brake||input.plunge||
    p.y>o.hi-.05||p.y<o.lo+.071||!list.includes(o)||s.knock||s.waterRun||
    s.windowPass||s.target||s.carry||s.impact>.18||hits(s)!==r.hits
  const pace=r.anchor
  const press=s.tapSide===side&&s.toeTap>=now||s.pushSide===side&&s.wallTap>=now
  r.spring=pace;r.ahead=max(.01,(.228-age)*6)
  if(press&&!input.brake&&s.impact<.18&&r.hits===hits(s)){
    track(s,{...r,o,closing:r.load},r,1)
    jump(s,t,input,r,r,list)
    return true
  }
  if(end){
    // A body collision still owns the impulse. A clean release
    // finishes along the last tangent. Do not spend a kick for it.
    const free=s.impact<.18&&hits(s)===r.hits&&!s.knock&&!s.waterRun&&!s.windowPass&&!s.carry
    endSlide(s,.193)
    if(free){
      const v=input.brake?.64*pace:pace
      carry(s,t,r.tx*v,s.vy,r.tz*v)
      if(age>.092&&!input.brake){
        s.speed=hypot(s.vx,s.vy,s.vz)
        award(s,'wall','Post turn',201,'slide:'+s.slideCount,{side,nx:r.nx,nz:r.nz,feet:true,metres:r.metres})
      }
      if(input.tuck&&!input.brake)r.edgeUntil=now+.134
    }
    return free
  }
  const angle=t*side*(5.04+4.22*steer)
  const nx=r.nx*cos(angle)-r.nz*sin(angle),nz=r.nz*cos(angle)+r.nx*sin(angle)
  const tx=-side*nz,tz=side*nx
  const radius=poleRadius(o,nx,nz)
  const current=hypot(p.x-o.x,p.z-o.z)
  const arm=max(radius,current-.089)
  const dx=o.x+nx*arm-p.x,dz=o.z+nz*arm-p.z
  const vy=damp(s.vy,(input.vertical||0)*6.31,17,t)
  const rate=abs(angle)*radius/t
  carry(s,t,tx*rate,vy,tz*rate)
  s.dx=dx;s.dz=dz
  const ride=abs(angle)*radius
  r.last=now;r.metres+=ride;r.skin=arm-edgeAt(o,nx,nz)
  r.nx=nx;r.nz=nz;r.tx=tx;r.tz=tz
  r.plane=o.x*nx+o.z*nz+arm-r.skin
  r.x=o.x+(arm-r.skin)*nx;r.z=o.z+(arm-r.skin)*nz
  r.behind=r.metres
  s.wallDistance=r.metres;s.slideTotal+=ride;s.wallMetres+=ride
  s.turn=s.bankRate=0;s.bank=damp(s.bank,0,31,t)
  s.wallRush=damp(s.wallRush,.99,15,t)
  if(now-r.mark>.067)track(s,{...r,o,closing:r.load},r,.644)
  return true
}
function openWing(s,t,input){
  const q=s.extension,age=s.elapsed-q.at
  const h=hypot(s.vx,s.vz)
  if(s.slide||s.knock||s.wallChoice||s.windowPass||s.impact>.15||input.brake||
     s.waterRun||s.directed||!s.manual||q.hits!==hits(s)||h<7.48||age>.17){
    s.extension=null;return
  }
  const spent=smooth(-.008,.116,age)
  const power=1+q.stroke*(spent-q.applied)/h
  drive(s,t,s.vx*power,s.vy,s.vz*power)
  q.applied=spent
  if(spent>=1)s.extension=null
}
export function slideStep(s,t,input,list){
  const {p,elapsed:now}=s
  let r=s.slide
  s.slidePeek=null
  if(input.tuck&&!s.holdingFoot&&now>.117)s.askedFoot=now
  s.holdingFoot=!!input.tuck
  if(s.extension)openWing(s,t,input)
  if(s.wallChoice)return choose(s,s.wallChoice,t,input,list)
  // Keep the original velocity on the far side of a rounded jamb.
  // Check only the frame already struck, with the collision solver's
  // own body radius. Any steering or fresh stroke cancels immediately.
  if(r?.rake&&(!input.tuck||hits(s)!==r.hits||s.knock||s.waterRun||s.directed||
     input.brake||input.steer||input.plunge||input.vertical||now-r.at>=.071||
     s.toeTap>=now||s.wallTap>=now))r.rake=null
  if(r?.rake){
    const {x,z,pace}=r.rake
    const span=.389+hypot(r.solid.w,r.solid.d)
    const clear=!intersect({at:1},r.solid,p.x,p.y,p.z,x*span,0,z*span,.389,.219)
    if(clear){
      r.rake=null
      endSlide(s,.08)
      carry(s,t,x*pace,s.vy,z*pace)
    }else{
      carry(s,t,r.tx*pace,s.vy,r.tz*pace)
      r.last=now
    }
    return true
  }
  if(!r&&input.tuck&&input.steer)r=reachPost(s,t,input,list)
  if(r?.anchor)return rollPost(s,r,t,input,list)
  // Brake while tucked to swing the feet through a half turn.
  // A continued press gives one reversal, a new press another.
  // An outward bank and brake together still bail. A deliberate
  // squeeze with E while on the same line is the switchback.
  const pivot=input.brake&&input.tuck&&r&&(r.side||r.roof&&!r.rim)&&!r.joining&&
    (!s.reverseHeld||r.reversing)&&
    !(r.side&&(input.steer||0)*r.side<-.56&&!r.outside&&!r.wheel)
  if(pivot&&!s.reverseHeld&&r.hits===hits(s)){
    const next=max(12,hypot(s.vx,s.vz)*.966)
    // A switchback is a half turn *around the wall normal*. A
    // world-up yaw would swing the feet through empty space. Keep
    // the old foot carrying the spring until the shoulder is over.
    r.wheel=r.side?{at:now,side:r.side,up:input.vertical<-.37?-1:1,
      pitch:clamp(s.skatePitch||0,-.77,.77),speed:next}:null
    r.tx=-r.tx;r.tz=-r.tz;r.side=-r.side
    if(r.roof)r.shoulder=-r.shoulder
    r.startTx=r.tx;r.startTz=r.tz
    r.turnLip=true;r.at=now;r.turned=now;r.outside=false;r.cut=1
    r.flex=.96;r.spring=r.side?next:0;r.metres=0;r.ahead=0;r.pressAt=now
    r.startHit=s.hitCount;r.hits=hits(s);r.awarded=false
    s.reversals++;s.slideCount++
    s.wallRush=.88;s.recovery=1
    const pace=r.side?.298*next:next
    carry(s,t,r.tx*pace,r.deck?-s.vy:s.vy,r.tz*pace)
    s.toeTap=-1
    award(s,'wall','Switchback',147,'pivot:'+s.reversals,{side:r.side,nx:r.nx,nz:r.nz})
    r.reversing=s.reverseHeld=true
    return true
  }
  s.reverseHeld=!!input.brake
  if(r&&!pivot)r.reversing=false
  if(pivot)input={...input,brake:false}
  if(!r&&s.lastPush?.foot&&now-s.lastPush.at<.096&&s.lastPush.at===s.lastSlide?.last)
    trailingToe(s,s.lastSlide,list)
  s.eave=damp(s.eave,0,10,t)
  if(r&&!(input.steer*r.side<-.56))r.outside=false
  // A bank change that lands in the first controller sample after
  // a fast alley transfer loads the same leg as one just before it.
  // The pilot can kick at once, or let go of E for a clean exit.
  // Do not keep an opposing bank pinned to a long unbroken wall.
  if(r?.transfer&&input.tuck&&input.steer*r.side<-.56){
    const age=now-r.at
    if(age<.057)r.outside=true
    if(age>.246)r.outside=false
  }
  const bank=!input.tuck&&!input.stoop&&!input.plunge&&!input.brake&&abs(input.vertical||0)<.66&&abs(s.vy)<10.9&&abs(input.steer||0)>.415
  // The player may hold the bank, take over with Tuck, or stand
  // back up to leave the wall. Allow one quick tap on the release.
  if(r?.banked&&input.tuck)r.banked=r.free=false
  // A steep late turn sets the outside foot. The original bank
  // already points away from the stone, but it is still the input
  // sustaining this carve. Release it, then bank again to peel.
  if(r?.banked&&bank&&(r.outside||input.steer*r.side>.44))r.pressAt=now
  const lid=r?.side&&(s.vy>.13||input.vertical>.17)?overhead(s,r,list):1.08
  const packed=lid<1.08&&input.vertical>.17
  if(r)r.joist=damp(r.joist||0,packed?smooth(1.08,.694,lid):0,packed?46:19,t)
  const coast=r?.banked&&(!input.stoop||r.free)&&(now-r.pressAt<.118||r.free&&(now-r.at<.466||packed)||
    r.brush&&!input.steer&&now-r.at<0.36)
  const peel=r&&r.side&&!r.outside&&now-r.at>.094&&input.steer*r.side<-.56&&s.toeTap<now
  // A climb opens the grip. With E held, pitch turns the
  // talons up the same face instead. An outside bank still peels.
  const climb=(r?.side||r?.rim)&&!input.stoop&&(input.tuck||r.free&&lid<1.08)
  const released=r&&(!input.tuck&&!coast||input.brake||input.vertical>.68&&!climb||peel)
  const blocked=!s.manual||s.directed||s.knock||s.waterRun||s.entryPitch||s.resting||s.target||s.carry||s.windowPass||input.plunge||input.brake||
    s.impact>.18||(!r?.spring&&(s.speed<9.42||hypot(s.vx,s.vz)<8.8))||r&&r.hits!==hits(s)
  // A key-up and a launch can arrive in either order in one draw.
  // The previous step must actually have ended on this foot. Brake,
  // a broken hold or an intervening collision always wins.
  if(released&&!blocked&&!r.joining&&s.toeTap>=now&&s.tapSide===r.side){
    jump(s,t,input,r,r,list)
    return true
  }
  const flick=s.flickUntil>=now&&!input.steer&&abs(s.vy)<7.9
  // Start rolling off as soon as the pilot asks. The trailing heel
  // can still finish its stroke if the wingbeat comes a fraction
  // later. A second change of mind, braking or a hit cancels it.
  const heel=s.lastSlide
  if(!r&&heel?.rolled&&heel.edgeUntil>=now){
    const reach=(p.x-heel.x)*heel.nx+(p.z-heel.z)*heel.nz
    if(blocked||(input.steer||0)*heel.side>.29||input.stoop||input.vertical>.53||
       reach>1.158||reach<.297||heel.hits!==hits(s))heel.edgeUntil=-1
    else if(s.toeTap>=now&&s.tapSide===heel.side){
      jump(s,t,input,heel,heel,list)
      return true
    }
  }
  if(blocked||!input.tuck&&!bank&&!coast&&!flick||released){
    if(r){
      // Step out under your own power on release. Preserve kinetic
      // energy and let steering take over on the very next step.
      if(released&&r.side&&r.hits===hits(s)){
        const h=hypot(s.vx,s.vz),out=min(h*.38,input.brake?6.87:peel?5.64:r.brush||r.free?.021:r.banked?h*.086:4.91)
        const along=sqrt(max(0,h*h-out*out))
        drive(s,t,r.tx*along+r.nx*out,s.vy,r.tz*along+r.nz*out)
        s.unloadSide=r.side;s.unloadUntil=now+.21
      }
      endSlide(s,.38)
    }
    if(peel&&!blocked&&!input.stoop&&!(input.vertical>.53)&&!r.joining&&
       r.metres>1.22&&r.ahead>.04&&r.hits===hits(s)){
      r.rolled=now
      r.edgeUntil=now+min(.115,r.ahead/max(9,s.speed)+.067)
    }else if(s.lastSlide&&(!s.lastSlide.rolled||blocked))s.lastSlide.edgeUntil=-1
    s.toeTap=-1
    return false
  }
  const edge=s.lastSlide
  if(!r&&edge&&edge.hits!==hits(s))edge.edgeUntil=-1
  if(!r&&edge?.edgeUntil>=now&&s.toeTap>=now&&s.tapSide===edge.side){
    jump(s,t,input,edge,edge,list)
    return true
  }
  const edgeTop=r&&coping(s,r,input,list)
  const lip=edgeTop&&!edgeTop.preparing?edgeTop:null
  const face=lip||(!r?.rim&&(findFace(s,input,list,t)||r&&tier(s,r,list)))
  const a=face?.contact?face:deck(s,input,list,t)||face
  const beat=r&&s.toeTap>=now&&s.tapSide===r.side
  if(lip&&(!r.rim||lip.rolling)){
    // Carry the press across the instant where the last wall
    // sample has ended and the front claw turns over the coping.
    const tap=s.toeTap
    endSlide(s,0)
    if(beat){s.tapSide=lip.side;s.toeTap=tap}
    s.wallPalm=s.lastPress=null
    r=null
  }else if(beat&&r.rise&&r.side&&!a?.contact&&!r.joining&&r.ahead>=0&&
           p.y>=r.solid.hi-.086&&p.y<=r.solid.hi+.189&&list.includes(r.solid)){
    jump(s,t,input,r,r,list)
    return true
  }
  if(a?.side)s.eave=max(s.eave,eaves(s,a,list))
  const pending=s.toeTap>=now&&s.tapSide===a?.side||s.wallTap>=now&&s.pushSide===a?.side
  let kick=pending&&!a?.joining
  // A push *over* the tiles needs enough height to clear the
  // corner. Let the hips finish rising on the planted foot.
  if(kick&&a?.rim&&a.skin<.293&&a.rim.hand*input.steer>0)kick=false
  if(!a?.contact){
    if(r){
      // The heel finishes its stroke just after the front talon
      // runs out of stone. A new tap can still spend the load once.
      if(r.ahead<.73&&(r.metres>1.53||r.compact||r.braced||r.deck&&r.metres>.122)){
        if(s.toeTap>=now){
          jump(s,t,input,r,r,list)
          return true
        }
        r.edgeUntil=now+(r.compact||r.braced?.206:min(.177,5.26/s.speed))
      }
      endSlide(s,.073)
    }
    if(a&&(input.tuck||!s.wall&&a.closing>1.15||a.draw))s.slidePeek=a
    // The open wrist has longer reach. Leave it live until the
    // breast is close enough to set a foot on this same face.
    if(!input.tuck){
      if(!a||s.wallAim?.solid!==a.o||s.wallAim.side!==a.side)return false
      // The open wing sets the direction a handspan before the
      // leg. Preserve its choice if the bird might roll across the
      // dividing angle during that last fraction of a turn. A
      // clearly square, late turn loads the outside foot instead.
      if(a.eta<.028&&a.closing>.964*hypot(s.vx,s.vz)&&now-s.handAt<.303)return true
      if(a.draw)s.wallAim.draw=true
      if(s.toeTap>=now&&s.tapSide===a.side){
        // An outstretched wrist can arrive ahead of the folded leg.
        // Give a buffered tap to the support that touches first.
        s.wallTap=s.toeTap;s.pushSide=a.side;s.toeTap=-1
        s.wallAim.across=opposite(s.wallAim,s,list)
      }
      return false
    }
    // If the feet are about to meet this face, the folded wrist
    // shouldn't stop the bird a handspan before the feet get there.
    return !!(a&&s.wallAim?.solid===a.o&&(s.wallAim.side===a.side&&a.closing>.29||
      a.returnFace&&s.wallAim.corner&&s.wallAim.first>.03))
  }
  if(!r){
    if(edge)edge.edgeUntil=-1
    const {nx,ny,nz,side}=a
    const prior=s.lastPress
    const continued=side&&prior?.side===side&&now-prior.last<.18&&prior.hits===hits(s)&&
      prior.nx*nx+prior.nz*nz>.986&&!(s.lastPush?.at>=prior.last)
    const fromRidge=edge?.roof&&now-edge.last<.277||s.lastPush?.roof&&crossing(s)
    s.slide=r={at:now,last:now,side,nx,ny,nz,roof:!!a.roof,hits:hits(s),metres:0,mark:-1,
      startTx:a.tx,startTz:a.tz,startHit:s.hitCount,
      transfer:!!(side&&input.tuck&&crossing(s)&&s.lastPush.side===-side&&a.closing>s.speed*.31&&a.closing<s.speed*.866),
      outside:side*(input.steer||0)<-.56,awarded:!!(continued&&prior.awarded),
      banked:!input.tuck,pressAt:now,brush:!!a.brush,compact:!!a.pieces,
      turnLip:!!(side&&(a.pieces||a.returnFace||a.behind<.3||fromRidge)),
      graze:!a.roof&&a.closing<.28*s.speed,before:s.speed,
      load:max(0,a.closing),lo:a.o.lo,hi:a.o.hi}
    if(a.rolling)r.rolling=r.dive=true
    if(side&&input.tuck&&crossing(s)&&s.lastPush.down&&s.lastPush.side===-side&&s.vy< -3.8)
      r.turnLip=r.receive=r.dive=true
    if(a.roof){
      if(a.rim){
        r.rim=a.rim
        r.shoulder=-a.rim.hand
      }
      const previous=edge?.roof&&edge.tx*a.tx+edge.tz*a.tz>.84&&now-edge.last<1.4
      r.shoulder??=previous?edge.shoulder:s.gapLeft+.28<s.gapRight?1:-1
    }
    s.slideCount++;s.wallLeave=null
    moment(s,'plant',p.x,p.y,p.z,{side,nx,ny,nz,roof:r.roof,speed:s.speed,closing:a.closing})
  }
  const {nx,nz,tx,tz,side}=a
  const h=hypot(s.vx,s.vz)
  const first=r.metres===0
  const power=1+min(2,s.rebounds)*.144
  const entry=first?h*(1-.084*(max(0,a.closing)/h)**2):h
  const gain=a.joining?0:(a.roof?6.92:9.14)*power*(1-smooth(28,38,h))
  let next=entry+gain*t
  // With a steep late bank there is little velocity along the
  // wall. Let the legs flex and the shoulder come around before
  // spending a buffered kick. The feet have to stay in contact.
  if(first&&!a.roof&&a.closing>h*.87){
    r.turnHand=s.handAt
    r.spring=entry
    r.flex=smooth(.87,.972,a.closing/h)
  }
  if(r.spring){
    const age=now-r.at
    const release=smooth(.091,.197,age)
    // Over the water leave enough forward speed to keep the feet
    // on the wall. The low stroke still has to clear each boat.
    const coast=max(r.wheel?.352:.509,6.81*(1-smooth(.38,.74,s.altitude))/r.spring)
    next=r.spring*(1-(1-coast)*r.flex*(1-release))+gain*t
    if(kick&&age<(r.wheel?.072:.124)*r.flex&&a.ahead>next*t+.072){
      s.toeTap=r.at+.145;s.tapSide=side
      kick=false
    }
    if(release>=1)r.spring=0
  }
  const settle=a.roof?0:clamp((input.vertical||0)*9.43-(input.stoop?5.38:0),-9,9)
  let vy=damp(s.vy,settle,a.roof?24:14,t)
  if(a.roof)vy=0
  // Rotate the existing run into a climbing arc. Pull back to
  // steepen it, relax to flatten it. Keep the work of the stride
  // and the drag and gravity already taken in the flight step.
  const rising=edgeTop?.preparing&&a.o===r.solid
  r.crown=rising?smooth(2.16,.027,edgeTop.level-p.y):0
  const lift=!a.roof&&input.tuck&&!input.stoop?smooth(.17,.96,input.vertical||0):0
  // From the edge, point down to turn forward speed into a dive.
  // Release pitch to run flat, or pull straight back into a climb.
  // A downward press on an ordinary low wall keeps the shallow line.
  if(r.rolling&&p.y<a.o.hi-.093)r.rolling=false
  if(!r.roof&&r.side&&input.tuck&&input.vertical<-.47&&!input.stoop&&p.y>s.floor+1.19)
    r.dive=true
  if(r.dive&&!lift){
    const pace=hypot(next,s.vy)
    const down=smooth(.133,.941,-(input.vertical||0))
    const target=settle+(-pace*.676-settle)*down
    // A second foot takes the downward speed in a short,
    // compressing stride. With pitch held forward the dive goes on.
    const rate=r.receive&&!down&&!r.rolling?34.71:r.rolling?15.49:down?11.36:16.48
    vy=damp(s.vy,target,rate,t)
    next=sqrt(max(0,pace*pace-vy*vy))
    r.dive=r.rolling||down>.021||vy<-.31
  }else if(!r.spring&&!a.roof&&(lift||r.rise)){
    r.dive=false
    const pace=hypot(next,s.vy)
    const up=.643*pace*smooth(10.1,17.6,pace)
    vy=damp(s.vy,settle+(up-settle)*lift,lift?10.84:13.55,t)
    // A deliberate inside bank rounds the turn over the last
    // metre and a half. Transfer speed before loading the tiles.
    if(rising){
      // As pitch relaxes, let existing momentum carry the last few
      // centimetres while the bank is still held. Add no new lift.
      if(!lift)vy=max(vy,s.vy*Math.exp(-2.88*t))
      vy=min(vy,pace*sqrt(.214*max(0,edgeTop.level+.354-p.y)))
    }
    next=sqrt(max(0,pace*pace-vy*vy))
    r.rise=!!lift||vy>.32
  }
  if(a.rim){
    // Follow the leg over the lip. Turn the vertical part of
    // the stride back into forward speed as the hips come level.
    const pace=hypot(next,s.vy)
    r.parapet=max(a.parapet,damp(r.parapet||0,0,8,t))
    const above=.354-a.skin
    vy=clamp(above*30,-1.68,min(max(s.vy,3.92),pace*sqrt(.214*max(0,above))))
    // Lead with the outside foot. The first part of a dive simply
    // shifts the weight to the edge. Release to centre the run.
    const down=-(input.vertical||0)>.41&&!input.stoop&&a.skin>=.262
    r.over=clamp((r.over||0)+t*(down?10.92:-14.69))
    if(r.over&&a.skin>=.262&&down){
      const bend=smooth(.672,.992,r.over)
      vy=damp(min(vy,s.vy),-.444*pace*bend,19.72,t)
    }
    next=sqrt(max(0,pace*pace-vy*vy))
  }
  if(a.deck){
    // Bank freely across the pitch. Redirect the dive into speed
    // along the slope. A downhill roll spends the height you give it.
    const pace=hypot(h,s.vy)
    next=(pace*(first?.982:1)+gain*t)/sqrt(1+a.grade*a.grade)
    vy=next*a.grade
  }
  if(lid<1.08&&vy>0&&!a.roof){
    const bound=max(0,(lid-.809)*10.55)
    const pace=hypot(next,vy)
    if(vy>bound){
      vy=bound
      next=sqrt(max(0,pace*pace-vy*vy))
    }
  }
  r.deck=!!a.deck
  const freeY=s.dy
  drive(s,t,next*tx,vy,next*tz)
  const length=t*(r.spring&&first?next:(h+next)*.5)
  // A segmented wall can carry shallow trim over the joints.
  // Extend the leg four centimetres to keep the folded breast clear.
  const reach=toe+(a.pieces?.038:0)
  let shift=a.roof?clamp(-a.across*8*t,-.061,.061):clamp(reach-a.skin,-.079,a.returnFace?.145:.079)
  // The inside leg can press over a short stone key while riding a
  // quay. Measure the actual tip sweep on that key. Carry the body
  // a handspan clear, leaving the velocity along the main course.
  if(!first&&a.o.kind==='quay')shift=keyStone(s,a,list,length,shift)
  if(a.rim)shift=r.over?clamp(a.rim.hand*toe*r.over-a.across,-.059,.059):
    a.skin<.293?0:clamp((a.rim.hand*r.parapet*.045-a.across)*27*t,-.046,.046)
  s.dx=length*tx+(a.roof?tz:nx)*shift
  s.dz=length*tz+(a.roof?-tx:nz)*shift
  if(a.roof){
    const target=input.steer||0,value=r.lean||0
    // A bank used to climb onto the rail should not eat most of
    // the next turn. Let the free wing cross centre more quickly.
    const angle=t/(r.rim&&value*target<0?.073:.137)
    r.lean=value+clamp(target-value,-angle,angle)
    if(a.deck){
      const o=a.o
      if(o.leanX){
        // The tapered reed sweep starts under the trailing shoulder,
        // not below the beak. Ease over the binding before committing
        // the breast down the pitch. The toe still marks the actual
        // point on the thatch and releases at its measured end.
        const xx=p.x+s.dx-o.x,zz=p.z+s.dz-o.z
        const u=o.w-abs(xx*o.c-zz*o.s),v=o.d-abs(xx*o.s+zz*o.c)
        const foot=min(o.hi,o.lo+min(u/o.leanX,v/o.leanZ))
        const shoulder=min(o.hi,o.lo+min((u+.391)/o.leanX,(v+.391)/o.leanZ))
        const target=max(foot+.341,shoulder+.231)
        s.dy=clamp(target-p.y,-max(.084,-length*a.grade+.071),max(.084,length*a.grade+.088))
      }else{
        const stand=.341+.137*abs(a.grade)
        s.dy=length*a.grade+clamp(stand-a.skin,-.071,.083)
      }
    }else if(!a.rim)s.dy=clamp(.326-a.skin,-.047,.047)
  }
  stepCap(s,r,a,t,input,list,length)
  const ride=a.joining?0:min(length,max(0,a.ahead))
  if(r.solid&&r.solid!==a.o&&r.side===side&&r.nx*nx+r.nz*nz>.88){
    r.heel=r.solid;r.heelAt=now
    r.lo=a.o.lo;r.hi=a.o.hi;r.joint=a.joint
  }
  r.last=now;r.metres+=ride
  r.plane=a.plane;r.tx=tx;r.tz=tz;r.nx=nx;r.nz=nz;r.solid=a.o
  r.side=a.side;r.ahead=a.ahead;r.joining=a.joining;r.skin=a.skin
  r.x=p.x-nx*a.skin+tx*a.ahead;r.z=p.z-nz*a.skin+tz*a.ahead
  s.slideTotal+=ride;s.slideTop=max(s.slideTop,next)
  if(a.roof)s.roofTotal+=ride
  else{
    s.wall=s.lastPress=r
    s.wallDistance=r.metres;s.wallMetres+=ride
    s.wallView=damp(s.wallView,1,18,t)
    s.wallAim={...a,solid:a.o,clear:a.skin,first:-a.behind,end:a.ahead,catch:true,holding:true,eta:0,reach:.55,across:Infinity}
    s.wallPalm={side,nx,nz,skin:a.skin,lo:a.o.lo,hi:a.o.hi,reach:.59,x:p.x,z:p.z,at:now}
  }
  s.bankRate=damp(s.bankRate,0,17,t)
  s.bank=damp(s.bank,0,11,t)
  s.turn=damp(s.turn,0,19,t)
  if(kick)jump(s,t,input,r,a,list)
  // The unconstrained force step included gravity along the free arc.
  // A locked ridge or planted foot now defines a different altitude.
  s.brakingWork+=9.81*(freeY-s.dy)
  if(kick)return true
  if(!a.joining&&now-r.mark>.063)track(s,a,r,first?.92:.51)
  if(r.metres>2.24&&!r.awarded){
    r.awarded=true
    award(s,a.roof?'ridge':'wall',a.deck?'Talon run':a.rim?'Roof edge':a.roof?'Ridge ride':'Talon slide',170,'slide:'+s.slideCount,{side,nx,nz,feet:true,metres:r.metres})
  }
  return true
}
// Rotate the shoulders around the forward axis so that the feet,
// not the inside wing, receive the load. There is no velocity input
// to the pose and no path correction on the approach.
export function slidePose(s,root,dt){
  if(s.wallChoice){
    const k=s.wallChoice
    const turn=k.level&&k.turn?0:k.linked?1:smooth(-min(.026,(k.lead||0)*.292),.112,s.elapsed-k.at)
    const press=smooth(.014,.086,s.elapsed-k.at)*smooth(.232,.09,s.elapsed-k.at)
    root.rotation.x+=(1.482-.144*press-root.rotation.x)*turn
    const incoming=k.roll??(k.roll=s.rollPose??root.rotation.z)
    root.rotation.z=incoming*(1-turn)
    const aim=atan2(k.nx,k.nz)-root.rotation.y
    root.rotation.y+=atan2(sin(aim),cos(aim))*turn
    s.skate=damp(s.skate,0,21,dt);s.heel=damp(s.heel,1,27,dt)
    s.rollPose=root.rotation.z;s.rollVelocity=0
    return
  }
  const prepare=s.rushFace
  if(prepare&&s.slide&&prepare.eta<.087){
    const reach=smooth(.091,0,prepare.eta)
    root.rotation.x+=.629*reach
    root.rotation.z*=1-.31*reach
  }
  const begin=s.skate<.005
  const r=s.slide,a=r||s.slidePeek
  const target=r?1:a?.side?.72*smooth(.195,.017,a.eta):0
  const launch=s.lastPush?.foot&&s.elapsed-s.lastPush.at<.31
  s.skate=damp(s.skate,target,r?29:a?18:launch?13:16,dt)
  s.heel=damp(s.heel,r?1:target*.667,r?34:17,dt)
  if(!a&&s.skate<.002){
    s.rollPose=root.rotation.z;s.rollVelocity=0
    s.skate=s.heel=0
    return
  }
  const rot=root.rotation
  if(a){
    // Look through the next cut while the feet continue straight.
    // Rotate only the shoulders. Both support and heading come from
    // the actual face until a jump or release moves the bird.
    const plantTime=r?.side?s.elapsed-r.at:0
    const open=smooth(.027,.19,plantTime)
    const edge=r?.roof?r.lean||0:0
    const nextYaw=atan2(-a.tx,-a.tz)-.16*edge+a.side*(-.112+.176*smooth(.141,.501,plantTime))*open
    const yaw=r?nextYaw:rot.y+atan2(sin(nextYaw-rot.y),cos(nextYaw-rot.y))*.733
    const from=begin?rot.y:s.skateYaw
    s.skateYaw=from+atan2(sin(yaw-from),cos(yaw-from))*-Math.expm1(-dt*(r?31:24))
    const time=s.elapsed-(r?.at??s.elapsed)
    const press=r?.side?smooth(0,.097,time)*smooth(.37,.097,time):0
    const bend=press+(r?.flex||0)*(1.49*smooth(0,.061,time)*smooth(.138,.073,time)-press)
    const approach=s.rushFace?smooth(.097,0,s.rushFace.eta):0
    const roll=a.side*(1.551-.371*approach+.077*bend-.034*open-.389*(r?.crown||0))+
      (r?.rim ? (.094+.116*r.parapet+1.15*r.over)*r.rim.hand-.101*edge : -.202*edge)
    s.skateRoll=begin?roll:damp(s.skateRoll,roll,38,dt)
    s.skatePitch=.658*approach+atan2(s.vy,hypot(s.vx,s.vz))+(a.roof?.074-.092*abs(edge):.025+.105*bend)
  }
  const d=s.skateYaw-rot.y
  rot.y+=atan2(sin(d),cos(d))*s.skate
  const desired=rot.z+(s.skateRoll-rot.z)*s.skate
  // Bring the inertia of the folded primaries through a brief
  // contact. Cap acceleration as well as speed when changing sides.
  const from=s.rollPose??rot.z
  const error=desired-from,accel=310
  const turn=sign(error)*min(13,sqrt(2*accel*abs(error)),abs(error)/dt)
  s.rollVelocity+=clamp(turn-s.rollVelocity,-accel*dt,accel*dt)
  const step=s.rollVelocity*dt
  rot.z=s.rollPose=from+(step*error>0&&abs(step)>abs(error)?error:step)
  rot.x+=(s.skatePitch-rot.x)*s.skate
  if(r?.wheel){
    const q=r.wheel,age=s.elapsed-q.at
    const arc=smooth(0,.203,age)
    if(arc<1){
      // Rotate the chest up and back in the tangent plane. Swap
      // equivalent Euler angles at the vertical pole so the wrist,
      // wing and foot solvers always see the correct supporting side.
      const out=arc>=.5
      const d=out?1:-1
      const angle=q.pitch+(q.up*Math.PI-s.skatePitch-q.pitch)*arc
      rot.x=out?q.up*Math.PI-angle:angle
      rot.y=atan2(-d*r.tx,-d*r.tz)
      rot.z=d*r.side*Math.PI*.5
      s.skateRoll=s.rollPose=rot.z
      s.skateYaw=rot.y;s.rollVelocity=0
    }else r.wheel=null
  }
}

// A square blow spends the incoming energy on the stop. The normal
// comes from the collision itself. No survey of the street or path
// selection is involved. Only a new launch stroke can kick away.
export function knockDown(s,nx,nz){
  const now=s.elapsed
  const heading=atan2(-nx,-nz)
  const side=sin(s.yaw-heading)>0?1:-1
  s.springView=s.liftoff=s.wallChoice=s.rushFace=null
  s.knock={nx,nz,side,at:now,heading,drop:s.vy,landed:false,tap:-1}
  // Keep the previous launch for history. The incremented hit count
  // breaks its chain and prevents a second reward.
  s.wallPalm=s.sidePush=s.lastPress=null
  s.rebounds=0
  s.wallTap=s.pushUntil=-1
  s.pending=0
  s.beating=false
  endSlide(s,.33)
}
// Without a run up, the first downstroke lifts the feet before
// carrying the breast forward. Let the player spend that stroke
// turning in the air. The only bearing is the one they pick.
function riseStep(s,t,input){
  const r=s.liftoff
  if(!r)return false
  const elapsed=s.elapsed-r.at
  if(s.waterRun||s.directed||s.resting&&s.vy<=0||input.brake||input.plunge||s.windowPass||
      r.hits!==hits(s)||elapsed>=r.time||elapsed<0){
    s.liftoff=null
    return false
  }
  const f=elapsed/r.time
  const stick=input.steer||0
  const turn=stick*(r.bearing-r.heading)
  const rate=6.82-5.97*max(smooth(.93,1.488,turn),smooth(.79,1,f))
  r.heading-=rate*t*stick
  const driveSpeed=r.initial+(r.goal-r.initial)*smooth(.295,.966,f)
  const vx=-sin(r.heading)*driveSpeed,vz=-cos(r.heading)*driveSpeed
  // Spend the stroke on forward speed. The first beat must not
  // turn a request to take off into a surprise climb under an eave.
  const old=s.dy
  r.up+=(-9.81+4.71*(input.vertical||0))*t
  drive(s,t,vx,min(s.vy,r.up),vz)
  s.brakingWork+=9.81*(old-s.dy)
  return true
}
export function fallStep(s,t,input){
  const k=s.knock
  if(!k)return riseStep(s,t,input)
  if(s.waterRun||s.directed){s.knock=null;return false}
  const {nx,nz}=k,age=s.elapsed-k.at
  const stick=input.steer||0
  const old=s.dy
  k.heading=clamp(k.heading-stick*t*2.62,atan2(-nx,-nz)-1.29,atan2(-nx,-nz)+1.29)
  if(!k.landed&&s.resting){
    k.landed=true
    moment(s,'rest',s.p.x,s.p.y,s.p.z,{nx,nz})
  }
  if(age>.119&&k.tap>=0){
    const goal=k.landed?11.8:10.1
    const bearing=atan2(-nx,-nz)
    const chosen=smooth(.04,.29,abs(k.heading-bearing))
    const speed=1.582+(goal-1.582)*chosen
    const lift=clamp((k.landed?5.84:3.68)+3.1*(input.vertical||0),.65,9)
    if(chosen<1)s.liftoff={at:s.elapsed,bearing,time:(k.landed?.54:.434)*(1-.61*chosen),
      hits:hits(s),heading:k.heading,initial:speed,goal,up:lift}
    drive(s,t,-sin(k.heading)*speed,lift,-cos(k.heading)*speed)
    s.dx=s.vx*t;s.dz=s.vz*t;s.dy=lift*t
    s.springView={at:s.elapsed,perch:s.perch||0,hits:hits(s)}
    s.knock=null;s.pushOff=.46;s.impact*=.34
    s.recovery=1
    s.dismount=s.elapsed+.29
    moment(s,'takeoff',s.p.x,s.p.y,s.p.z,{nx,nz,landed:k.landed,speed})
  }else{
    // Collapse to a perch on whatever the continuous sweep actually
    // encounters below. Keep the gravity and support work explicit.
    const out=k.landed?0:1.36*Math.exp(-4*age)
    const prior=k.drop
    k.drop=k.landed?0:max(-19.4,prior-9.81*t)
    drive(s,t,nx*out,k.drop,nz*out)
    s.dx=s.vx*t;s.dz=s.vz*t;s.dy=k.landed?0:(prior+k.drop)*t*.5
    s.track=k.heading
    s.beating=false;s.pending=0
    s.bank=damp(s.bank,0,12,t)
    s.bankRate=damp(s.bankRate,0,12,t)
  }
  s.brakingWork+=9.81*(old-s.dy)
  return true
}
