import {resetFishing,openTalons,takeFish} from './fishing.js'
import {canBreak,breakHull} from './wreck.js'
import {cover,addCrossings,traffic,intersect,support,railFace,mooring} from './clearance.js'
import {integrate,attitude} from './soaring.js'
import {resetPlunge,prepare,immerse,swim,surface,bed} from './plunge.js'
import {keelWash} from './keel-wash.js'
import {fishery,wakeFish} from './shoals.js'
import {skimFish} from './surface-fish.js'
import {downstroke,shedWater} from './downwash.js'
import {ruffle} from './market-breeze.js'
import {compliance} from './flex.js'
import {featherCloud,sideStride} from './feathers.js'
import {sight,resetInstinct,settleBrush,lintel} from './instinct.js'
import {clearEncounters,rock,touch,moment} from './encounters.js'
import {traceArcade} from './colonnade.js'
import {resetLine,traceStep} from './lines.js'
import {boughs,netReaches} from './boughs.js'
import {catchCloth,drivePanel} from './washline.js'
import {fanCloth,panelPose,throughPanel} from './cloth-air.js'
import {wareSweep} from './ware-contact.js'
import {affectGoods} from './breakage.js'
import {swoop,resetSwoop} from './swoop.js'
import {focusInput,resetTurn,judgeTurn} from './focus-turn.js'
import {slideStep,resetSlide,knockDown,fallStep,catchStone,readStone} from './slide.js'
import {guardWrist} from './wrist.js'
import {readWall,resetWalls,pressWall,plantedTip,grazeWall} from './wall-flight.js'
import {openings,resetOpenings} from './openings.js'
import {skinFace,wingLoad,bodyLoad,bankLoad,braceCorner} from './impacts.js'
import {smooth} from './math.js'
const {min,max,abs,hypot,cos,sin,atan2,sqrt}=Math
const clamp=(x,a=0,b=1)=>min(b,max(a,x))
const damp=(x,y,k,t)=>x+(y-x)*(-Math.expm1(-k*t))
const slow=(s,f)=>{s.vx*=f;s.vy*=f;s.vz*=f}
const soft=o=>o.kind==='leaves'||o.kind==='cloth'
const person=o=>o.kind==='crowd'||o.kind==='paddler'


export function branchLoad(hit,wood){
  const angle=clamp(hit.closing/max(.1,hit.relative))
  const impact=sqrt(angle)*(.29+.71*smooth(.9,15,hit.closing))
  const stiff=wood?.73+.45*smooth(.016,.095,hit.thickness):1
  return clamp(.06+.94*impact*stiff)
}
function leaves(s,kind,side,x,y,z,depth=.55,species=0,net=false,contact=null,cloth=null){
  // Air and foliage part differently for a head-on encounter and
  // for an outer primary trailing through a few leaves.
  const limb=kind==='branch'
  const force=cloth?cloth.force:contact?branchLoad(contact,limb):1
  const f=limb?.47+.513*force:net?.789:contact?(side?.14+.298*force:.164+.21*force):side?.326+.171*depth:.29
  if(side<=0)s.checkLeft=max(s.checkLeft,f)
  if(side>=0)s.checkRight=max(s.checkRight,f)
  const shock=.18+.79*force
  if(shock>=s.brush)s.brushSide=side
  s.brush=max(s.brush,shock)
  if(limb){
    if(s.branchTime>s.elapsed)return
    s.branchTime=s.elapsed+.201
    s.branchCount++
    s.impact=max(s.impact,.078+.245*force)
    s.hitSide=side
  }else if(kind==='cloth'){
    if(s.clothTime>s.elapsed&&!cloth)return
    s.clothTime=s.elapsed+.201
  }else if(s.leafTime>s.elapsed)return
  if(kind!=='cloth')s.leafTime=s.elapsed+.115
  s.brushCount++
  s.lastBrush=moment(s,kind,x,y,z,{side,vx:s.vx,vy:s.vy,vz:s.vz,depth,species,net})
  if(cloth){
    s.rackEvent=s.lastBrush
    s.rackEvent.drapes=[cloth]
    s.rackEvent.force=force
  }
  if(contact){
    const {nx,ny,nz,closing,relative,thickness,index,treeX,treeZ,entry}=contact
    Object.assign(s.lastBrush,{nx,ny,nz,closing,relative,thickness,index,treeX,treeZ,entry,force})
    if(contact.probe!==undefined)Object.assign(s.lastBrush,{probe:contact.probe,support:contact.support})
  }
  s.bankRate=clamp(s.bankRate+(limb?1.61:.736)*(.18+.82*force)*side,-4.82,4.82)
  const old=s.vx*s.vx+s.vy*s.vy+s.vz*s.vz
  const resistance=contact?.047+.32*force*force+.52*smooth(0,.56,depth):.126+.874*smooth(0,.37,depth)
  const leavesLoss=(side?.021:.046)*resistance
  const drapeLoss=cloth?(.006+.043*force)*(side?.53:1)*(cloth.reed?1.287:1):0
  const damped=limb?1-(.016+.079*force)*(side?1:1.47):net?side?.956:.92:cloth?1-drapeLoss:kind==='leaves'?1-leavesLoss:side?.979:.954
  slow(s,damped)
  if(limb&&contact){
    // Deflect only the inward component. A vanishing normal speed is
    // a scrape. A crosswise hit checks yaw and loads the wrist.
    const {nx,ny,nz}=contact
    const inward=max(0,-(s.vx*nx+s.vy*ny+s.vz*nz))
    const push=inward*force*(side?.016:.043)
    const x=s.vx,z=s.vz
    s.vx+=push*nx;s.vy+=push*ny;s.vz+=push*nz
    if(s.instinct&&side&&abs(s.turn)<.11&&abs(s.yawRate)<.132){
      s.braceUntil=s.elapsed+.25
      s.braceYaw=atan2(x*s.vz-z*s.vx,x*s.vx+z*s.vz)
    }
  }
  const loss=.5*(old-s.vx*s.vx-s.vy*s.vy-s.vz*s.vz)
  s.brakingWork+=loss
  s.lastBrush.energy=loss
}
// Several feathers can sweep the same cloth in a single step. Move
// each panel just once and charge the bird for the encounter once.
function softTouch(s,o,side,x,y,z,clothY=y){
  if(!o.rack){
    if(netReaches(o,x,y,z,side?.096:.217))leaves(s,o.kind,side,x,y,z,.55,0,o.net)
    return
  }
  const last=s.rackEvent
  const same=last&&s.elapsed-last.at<.241&&last.drapes[0].key===o.rack.key
  if(same&&last.drapes.some(piece=>piece.id===o.rack.id))return
  const piece=catchCloth(s,o,side,x,clothY,z)
  if(!piece)return
  drivePanel(s,piece)
  if(same)last.drapes.push(piece)
  else leaves(s,'cloth',side,x,y,z,piece.fraction,0,false,null,piece)
}
// The broad wrist margin can overlap the back of a ledge while the
// actual feather is already clear. Only forgive an exterior point that
// is moving away from the nearest face. Embedded tips still push back.
export function leavingFace(o,x,z,dx,dz){
  if(o.round||o.craft||o.actor||o.leanX)return false
  const a=x-o.x,b=z-o.z
  const u=a*o.c-b*o.s,v=a*o.s+b*o.c
  const du=u-clamp(u,-o.w,o.w),dv=v-clamp(v,-o.d,o.d)
  return du*(dx*o.c-dz*o.s)+dv*(dx*o.s+dz*o.c)>.0001
}
// An unplanted shoulder sheds energy against stone. Keep the
// measured tangent, lose the closing velocity and leave just enough
// outward speed to clear the surface. Only a jump can cross the lane.
function skid(pass,nx,nz,x,y,z,closing){
  const along=x*nz-z*nx
  const out=min(.52,.056*closing)
  const budget=hypot(pass.vx,pass.vy,pass.vz)
  const up=clamp(y,-budget,budget)
  const speed=sqrt(max(0,budget*budget-up*up-out*out))
  const slide=Math.sign(along)*min(speed,abs(along)*1.29)
  pass.vx=nz*slide+nx*out
  pass.vz=-nx*slide+nz*out
  pass.vy=up
}
function strike(s,hit,o,step,steer,solids,preview=false,height=s.p.y){
  const {nx,ny,nz}=hit
  const ux=o.dx/step,uz=o.dz/step
  const x=s.vx-ux,z=s.vz-uz,y=s.vy
  const closing=-(nx*x+ny*y+nz*z)
  if(closing<.0001)return
  const skim=ny>.98
  const human=person(o)
  const speed=hypot(x,y,z)
  // A breast can land on the edge of a cornice just beyond the
  // centre sample used for normal flight. That ledge is a perch,
  // not another hard landing on every step of the original fall.
  if(!preview&&s.knock&&ny>.6&&!human&&!o.craft&&o.kind!=='boat'&&!o.dx&&!o.dz){
    const k=s.knock
    k.sill=s.p.y
    k.drop=0
    s.brakingWork+=.5*speed*speed
    s.vx=s.vy=s.vz=0
    return
  }
  const glancing=clamp(closing/max(.01,speed))
  const strong=smooth(1.4,15.2,closing)
  const smash=s.instinct&&!s.waterRun&&canBreak(o,closing,speed,ny,height)
  const fixed=s.instinct&&!human&&!skim&&!o.craft&&o.kind!=='boat'
  const submerged=fixed&&!!s.waterRun
  // Meet the buttress like any other solid face. A crossing
  // excludes long slides, but it is never a springboard.
  const stone=fixed&&!submerged&&!smash&&!s.directed&&!o.round&&!o.actor&&ny===0&&
    (railFace(o)&&!o.crossing||o.kind==='bridge')
  const pile=fixed&&!submerged&&!s.directed&&ny===0&&mooring(o)
  const square=closing>10.4&&(stone&&glancing>.894||pile&&glancing>.976&&abs(steer||0)<.32)
  let a,b,c,sign,force=strong,plant=0,grade=skim?'land':'rail'
  if(smash){
    // The broken face stops opposing the breast. Spend the normal
    // impulse on flying timber, keep a through line over the wreck.
    const xfer=clamp(.246*closing/max(7,speed),.117,.317)
    a=x*(1-xfer);c=z*(1-xfer);b=max(2.94,min(5.18,y*.27+closing*.182))
    sign=nz*x-nx*z<0?-1:1
    grade='wreck'
  }else if(square){
    a=nx*1.36;b=min(-1.64,y*.25);c=nz*1.36
    grade='hard';force=1
    sign=nz*x-nx*z<0?-1:1
  }else if(pile){
    // A bank can take the weight on the outside claw. Preserve the
    // sign of the incoming tangent except at a centred strike where
    // the pilot has supplied a side. Never kick back up the canal.
    const cross=nz*x-nx*z
    const choose=abs(cross)<1.07&&abs(steer||0)>.32
    sign=choose?Math.sign(steer):cross<0?-1:1
    const loss=1-0.152*glancing*glancing
    const exit=sign*hypot(x,z)*loss
    const free=min(.034,.13*closing)
    a=nz*exit+nx*free;c=-nx*exit+nz*free;b=y*loss
    grade=glancing>.677&&closing>7.2?'hard':glancing>.43?'glance':'scrape'
    force=.19+.34*strong
  }else if(fixed){
    const at=preview?s:s.p
    const roof=!submerged&&ny===0&&closing>1.41?min(s.ceiling,lintel(at,solids)):s.ceiling
    const pass=submerged?bankLoad(o,hit,x,y,z,steer,at,solids):bodyLoad(o,hit,x,y,z,steer,roof-height)
    plant=smooth(.83,1.61,roof-height)
    if(stone)skid(pass,nx,nz,x,y,z,closing)
    else braceCorner(pass,hit,o,at,solids,steer)
    a=pass.vx;b=pass.vy;c=pass.vz;sign=pass.side;force=pass.force;grade=pass.grade
  }else{
    const friction=skim?1-.116*strong:1-.249*glancing
    const side=nz*x-nx*z
    sign=abs(side)>.674?(side>0?1:-1):steer<0?-1:1
    // A falling rail returns some of its impulse upward. A direct hit
    // gives a moment to open the wings and turn back up the canal. A
    // shallow one still carries along the gunwale with little lift.
    const rail=o.kind==='boat'&&ny===0&&height>=0?smooth(.63,.98,glancing)*strong:0
    const tangent=sign*closing*(skim?0:(human?.821:.545-.418*rail)*glancing)
    const repel=skim?closing*.066:human?closing*.146:closing*(.284+.229*rail)+min(closing*.37,speed*.113)
    a=(x+nx*closing)*friction+nx*repel+nz*tangent
    b=(y+ny*closing)*friction+ny*repel+rail*min(6.23,closing*.201)
    c=(z+nz*closing)*friction+nz*repel-nx*tangent
    const scale=min(1,speed*(1-(skim?.02:human?.081:.25)*glancing*glancing)/max(.0001,hypot(a,b,c)))
    a*=scale;b*=scale;c*=scale
  }
  s.vx=a+ux;s.vy=b;s.vz=c+uz
  if(preview)return
  if(square)knockDown(s,nx,nz)
  if(submerged&&ny<-.98&&closing>1.1)s.waterRun.rollUntil=s.elapsed+.087
  const energy=.5*(speed*speed-(a*a+b*b+c*c))
  s.brakingWork+=energy
  // Loss is measured in the hull's frame. The impulse also exchanges
  // work with the moving craft. Account for that in world space.
  s.flowWork+=ux*(a-x)+uz*(c-z)
  if(smash)breakHull(s,o,hit,x,y,z,closing)
  else if(o.kind==='boat')rock(s,o.craft,s.p.x,s.p.y,s.p.z,x,y,z,closing)
  if(o.actor)o.actor.alarm=1
  if(o.craft)o.craft.alarm=1
  if(o.passenger)o.passenger.alarm=1
  if(closing<1.41)return
  // Holding a bank against a single wall is one continuing rub. A
  // harder strike around its corner can still interrupt that slide.
  const rub=s.rub
  if(fixed&&grade==='scrape'&&rub&&s.elapsed-rub.at<.31&&
      nx*rub.nx+ny*rub.ny+nz*rub.nz>.991&&rub.solid===o){
    rub.at=s.elapsed
    return
  }
  // A glancing shoulder can reach the end wall during the rub
  // cooldown. A genuine knockdown still needs its own impulse,
  // contact point and reaction, even within that single step.
  const prior=s.lastHit?.grade
  const severed=fixed&&grade==='hard'&&(prior==='scrape'||square&&prior==='glance')
  if(s.hitTime>s.elapsed&&!severed)return
  s.rub=fixed?{solid:o,nx,ny,nz,at:s.elapsed}:null
  s.hitTime=s.elapsed+.162
  s.hitCount++
  s.impact=max(s.impact,fixed?.118+.882*force:(.3+.7*strong)*(human?.53:1))
  if(s.instinct&&!s.waterRun&&!skim){
    s.recovery=max(s.recovery,smooth(.39,.916,glancing)*smooth(4.5,11.56,closing))
    if(fixed)s.recovery=max(s.recovery,smooth(.231,.713,glancing)*smooth(1.24,6.53,closing)*smooth(15,9,hypot(a,c)))
  }
  // The outward tangent points to the escape side. Fold the wrist
  // *against* the obstacle first, leaving the free hand to drive.
  const shoulder=fixed?-sign:sign
  s.hitSide=shoulder
  s.bankRate=clamp(s.bankRate-sign*(fixed?.114+2.42*force:.35+1.7*strong),-4.73,4.73)
  const near=fixed?.37+.558*force:.871,far=fixed?.093+.593*force:.641
  s.checkLeft=max(s.checkLeft,shoulder>0?far:near)
  s.checkRight=max(s.checkRight,shoulder<0?far:near)
  const spot=fixed?skinFace(o,s.p):s.p
  const after=hypot(a,b,c)
  const m=moment(s,'strike',spot.x,spot.y,spot.z,{surface:o.kind,side:shoulder,closing,
    grade,square,force,nx,ny,nz,speed,after,energy,vx:x,vy:y,vz:z,fixed,submerged})
  const reserve=fixed&&!square&&abs(ny)<.48&&glancing>.396&&closing>5&&o.kind!=='goods'&&
    !(submerged&&s.waterRun.boost)?
    min(.76*energy,16+41*force):0
  s.rebound=0
  s.lastHit={id:m.id,kind:o.kind,x:spot.x,y:spot.y,z:spot.z,normal:[nx,ny,nz],side:shoulder,
    speed,after,closing,at:s.elapsed,grade,force,energy,reserve,submerged,plant}
}

export function contact(city,ground,eagle){
  const solids=ground.cover,rooms=openings(city)
  const list=[],bridges=[],test={},hit={},moving=[],tip={}
  const feathers=featherCloud(eagle),rig=feathers.points
  const spans=cover(),flex=compliance(),eyes=sight(ground,spans,city),trees=boughs()
  const hawk=swoop(city,ground,spans)
  const wares=wareSweep(city.stock)
  const lake=fishery(city)
  const dislodge=(s,hit)=>affectGoods(s,hit,list)
  const stir=(s,jet)=>{
    ruffle(s,jet,wares.candidates,list)
    fanCloth(s,jet,list)
  }
  let count=-1,anchor=0,dt=0,wallTime=0
  let lastSolid=null,lastStrike=-1
  function reset(s){
    clearEncounters(s)
    resetLine(s)
    s.arcade=s.lastArcade=null
    s.felled=[]
    resetInstinct(s)
    resetPlunge(s)
    resetOpenings(s)
    resetWalls(s)
    resetSlide(s)
    resetTurn(s)
    resetSwoop(s)
    s.flightRadius=city.flightRadius??797
    s.shoals=[];s.flushed=s.nextShoal=0
    s.leaps=[];s.nextLeap=0;resetFishing(s)
    s.downwash=[];s.washPass=-1;s.panels=[]
    flex.reset()
    s.rub=s.lastHit=s.lastBrush=s.rackEvent=null
    s.hitTime=s.leafTime=s.branchTime=s.clothTime=wallTime=-1
    lastSolid=null;lastStrike=-1
    s.branchCount=0
    s.sweep=0;s.wingHits=0;s.floor=0;s.wingDip=0
    s.lastWing=null;s.reflex=0
    anchor=0
  }
  function gather(s,t,time=s.elapsed){
    const {p}=s
    if(s.panels?.length&&s.elapsed-s.panels.at(-1).at>2.79)s.panels=[]
    const b=city.bridges?.length||0
    if(count!==b){
      count=b
      addCrossings(spans,city)
    }
    // Gather once per displayed frame. The radius includes the full
    // camera arm, swept wings and the maximum travel of a long frame.
    rooms.gather(s)
    hawk.gather()
    eyes.gather(s,t)
    wares.gather(s,t,time)
    const d=11+max(1,t*(s.speed+12))
    solids.query(list,p.x,p.y,p.z,d)
    if(s.felled?.length)city.timber?.discardPiles(list,s)
    spans.query(bridges,p.x,p.y,p.z,d)
    list.push(...bridges)
    trees.gather(list,s,t,time)
    dt=t
    const countFixed=list.length
    traffic(list,p,city,t,s.waterRun?max(14,5+.462*s.speed):14)
    moving.length=0
    for(let i=countFixed;i<list.length;i++)moving.push(list[i])
    s.sweep=list.length
    feathers.update(s)
  }
  // A deployed hand takes longer to fold than the final impact sweep.
  // Check the open span in the moving craft's frame. An obstacle across
  // the breast already calls for a vault. Let a deliberate low pass
  // keep the same reach. In a skimming turn, anticipate the inside
  // primary travelling flat over the water rather than under it.
  function readGunwale(s,t,c,b,sinBank,cosBank){
    const {p}=s
    const horizon=.209,steps=horizon/max(.001,dt)
    const low=abs(s.bank)>=.48
    if(low&&s.skim<.66)return
    const turn=low?clamp(s.yawRate*horizon,-.36,.36):0
    const ca=cos(turn*.5),sa=sin(turn*.5)
    const dx=(s.dx*ca+s.dz*sa)*horizon/t,dy=s.dy*horizon/t,dz=(s.dz*ca-s.dx*sa)*horizon/t
    const handX=turn?cos(s.yaw+turn)-c:0,handZ=turn?b-sin(s.yaw+turn):0
    for(const o of moving){
      if(!o.craft||o.yielding||o.hi<p.y-.98+min(0,dy))continue
      test.at=1
      if(intersect(test,o,p.x,.05,p.z,dx,0,dz,o.kind==='paddler'?.256:.486,0,steps))continue
      for(let side=-1;side<=1;side+=2){
        if(low&&side*s.bank>0)continue
        let check=0
        for(let i=0;i<3;i++){
          const d=side*(.742+i*.272)
          const span=low?d:cosBank*d
          const x=p.x+c*span,z=p.z-b*span,y=p.y+(low?.174:.065+sinBank*d)
          test.at=1
          if(!intersect(test,o,x,y,z,dx+handX*span,dy,dz+handZ*span,.158,.123,steps))continue
          const tight=i===0?.997:i===1?.662:.325
          check=max(check,tight*smooth(1,.296,test.at))
        }
        if(side<0)s.checkLeft=max(s.checkLeft,check)
        else s.checkRight=max(s.checkRight,check)
      }
    }
  }
  // A projecting trunk can reach the wrist well before the breast.
  // The elbow takes time to close, even when the hit is on one side.
  // Read the taper at the expected height of the hand. Keep the other
  // wing in the air and let the actual feather sweep decide contact.
  function readTimber(s,o,c,b,sinBank,cosBank){
    const {p}=s,x=o.x-p.x,z=o.z-p.z
    const ahead=-x*b-z*c
    if(ahead<-.73||ahead>9.8)return
    const time=ahead/max(6,-s.vx*b-s.vz*c)
    if(time>.249)return
    const lateral=x*c-z*b+.5*ahead*time*s.yawRate
    const radius=o.round?max(o.w,o.d):abs(o.c*c+o.s*b)*o.w+abs(o.s*c-o.c*b)*o.d
    const room=abs(lateral)-radius
    if(room>1.035||abs(lateral)<.092)return
    const wrist=clamp(lateral,-1.07,1.07)
    const y=p.y+time*s.vy+sinBank*wrist+.054+clamp(4.905*(s.liftG*cosBank-1)*time*time,-.24,.36)
    if(y+.345<o.lo||y-.345>o.hi)return
    const fold=smooth(1.035,.765,room)*(1-.46*smooth(.51,.93,room))
    const check=fold*smooth(.249,.122,time)
    if(lateral<0)s.checkLeft=max(s.checkLeft,check)
    else s.checkRight=max(s.checkRight,check)
  }
  // A shoulder just outside the body path can come under the trailing
  // fingers during recovery. Read the end of the stroke as the bird
  // descends. Each hand can protect itself independently, including a
  // near miss beside the high seat at a canoe's stern.
  function readShoulder(s,o,c,b,sinBank){
    const {p}=s
    const x=o.x-p.x,z=o.z-p.z
    let vx=s.vx-o.dx/dt,vz=s.vz-o.dz/dt
    if(o.actor){
      vx-=.48*((o.actor.svx??o.actor.flowX)-o.actor.flowX)
      vz-=.48*((o.actor.svz??o.actor.flowZ)-o.actor.flowZ)
    }
    const time=(x*vx+z*vz)/max(1,vx*vx+vz*vz)
    if(time<-.039||time>.24)return
    const side=(x-vx*time)*c-(z-vz*time)*b
    const extent=max(o.w,o.d)
    const gap=abs(side)-extent
    if(gap<.173||gap>1.48)return
    const hand=clamp(side,-1.19,1.19)
    const arc=clamp(4.905*(s.liftG-1)*time*time,-.28,.158)
    const y=p.y+time*s.vy+sinBank*hand+arc
    if(y<o.lo-.41||y>o.hi+.74)return
    const press=smooth(.74,.15,y-o.hi)*smooth(1.48,1.11,gap)*smooth(.173,.392,gap)
    const fold=.489+.508*smooth(1.18,.52,gap)
    const check=press*fold*smooth(.24,.123,time)
    if(side<0)s.checkLeft=max(s.checkLeft,check)
    else s.checkRight=max(s.checkRight,check)
  }
  function wings(s,t,input){
    const {p,yaw,bank}=s
    const c=cos(yaw),b=sin(yaw),sinBank=sin(bank),cosBank=cos(bank)
    const reach=.098+.139*abs(s.bankRate)*.078
    const ahead=reach/max(t,.00001)
    const lead=clamp(s.speed*reach+.11,.31,3.49)
    const dx=s.dx*ahead,dy=s.dy*ahead,dz=s.dz*ahead
    // When rolling into a turn, a straight sweep of the current tips
    // sees the inside hand too late. Project a short chord of its arc.
    // Only the reflex uses this. Impact still needs the skinned wing.
    const diving=Math.sign(-s.bankRate),bring=smooth(.43,2.1,abs(s.bankRate))
    let arcX,arcY,arcZ,arcDX,arcDY,arcDZ
    if(bring>0){
      const turn=clamp(s.yawRate*reach,-.4,.4)
      const bend=clamp(bank+s.bankRate*reach*.84,-1.15,1.15)
      const reachOut=diving*1.115
      const ca=cos(turn*.5),sa=sin(turn*.5)
      const mx=reachOut*c*cosBank,my=reachOut*sinBank,mz=-reachOut*b*cosBank
      arcX=p.x+mx;arcY=p.y+my+.066;arcZ=p.z+mz
      arcDX=dx*ca+dz*sa+reachOut*cos(yaw+turn)*cos(bend)-mx
      arcDY=dy+reachOut*sin(bend)-my
      arcDZ=dz*ca-dx*sa-reachOut*sin(yaw+turn)*cos(bend)-mz
    }
    // During a clean push, unload the reflex on the departing hand
    // once the whole span clears the plane. New contacts below still
    // have priority, including a post or a change of wall.
    let release=0
    const push=s.lastPush
    if(push&&!s.wall&&!s.windowPass&&!s.waterRun&&s.impact<.068&&
        s.elapsed-push.at<.362&&push.hits===s.hitCount+s.wingHits+s.touches){
      const {side,nx,nz,x,z}=push
      const away=s.vx*nx+s.vz*nz
      const distance=(p.x-x)*nx+(p.z-z)*nz
      release=side*smooth(push.foot?.74:.531,push.foot?1.18:1.032,distance)*smooth(2.82,6.08,away)*
        smooth(1.16,2.12,side>0?s.gapRight:s.gapLeft)*smooth(.173,1.06,push.metres)
    }
    s.checkLeft=damp(s.checkLeft,0,3.68+22*max(0,-release),t)
    s.checkRight=damp(s.checkRight,0,3.68+22*max(0,release),t)
    if(s.instinct&&!s.waterRun&&moving.length&&s.speed>9&&!(input.vertical<-.56)){
      readGunwale(s,t,c,b,sinBank,cosBank)
      for(const o of moving)if(person(o)&&!o.yielding)readShoulder(s,o,c,b,sinBank)
    }
    s.wingDip=damp(s.wingDip,0,8,t)
    for(const o of list){
      if(o.grove||o.yielding)continue
      if(s.instinct&&s.speed>7&&(o.kind==='trunk'||o.kind==='post'))
        readTimber(s,o,c,b,sinBank,cosBank)
      const panel=o.rack&&panelPose(s,o),swing=panel?.reach||0
      if(o.hi+swing<p.y-1.87||o.lo>p.y+1.87||o.x0>p.x+2+lead+swing||o.x1<p.x-2-lead-swing||o.z0>p.z+2+lead+swing||o.z1<p.z-2-lead-swing)continue
      const leaf=soft(o)
      for(let side=-1;side<=1;side+=2){
        let check=0,clear=false
        const offset=side<0?0:sideStride
        for(let k=offset;k<offset+sideStride;k+=3){
          const x=p.x+rig[k],y=p.y+rig[k+1],z=p.z+rig[k+2]
          test.at=2
          if(panel?!throughPanel(test,o,panel,x,y,z,dx,dy,dz,.091,.067):
            !intersect(test,o,x,y,z,dx,dy,dz,.091,.067,reach/max(.001,dt)))continue
          if(test.interior&&!leaf&&leavingFace(o,x,z,dx,dz))continue
          const imminence=test.at*reach
          if(leaf){
            if(imminence<t+.008){
              const k=o.rack?test.at:0
              softTouch(s,o,side,x+k*dx,y+k*dy,z+k*dz,panel?test.clothY:undefined)
            }
            continue
          }
          // The first reflex is to break the wrist. An outer vane can
          // yield without stopping the body. Delay full extension again.
          const f=1-smooth(.005,reach,imminence)
          check=max(check,f*(k-offset<24?.997:.898))
          if(!clear&&imminence<t+.003&&s.elapsed>wallTime&&abs(test.ny)<.81){
            // The rear wing can nest against a return during the
            // moving choice. Keep the wrist check from the sweep.
            // A climbing tip clears the same course after the heel.
            const plant=s.wallChoice
            if(o===s.crestFoot&&s.elapsed-s.crestAt<.086&&p.y>o.hi+.524&&s.vy>0){
              clear=true;continue
            }
            if(plant&&!plant.up&&!plant.down&&!person(o)&&!o.craft&&!o.dx&&!o.dz){
              clear=true;continue
            }
            // On the last climbing stride the trailing wrist curls
            // under the breast. Do not charge the support twice for
            // the seam the feet have already lifted the body over.
            if(plant?.up&&input.tuck&&!o.craft&&!o.actor&&!person(o)&&!o.dx&&!o.dz&&
              p.y<plant.hi+1.076&&
              abs((p.x-plant.nx*.45)*plant.nx+(p.z-plant.nz*.45)*plant.nz-plant.plane)<1.273){
              // Test the local eave at the talons, as in roofReach.
              // The ridge across a pitched roof can be metres higher.
              const edge=o.slopes||o.leanX?support([o],p.x-plant.nx*.54,o.hi+1,p.z-plant.nz*.54):o.hi
              if(edge>0&&edge<=plant.hi+.07&&p.y>edge+.20){clear=true;continue}
            }
            if(s.slide?.solid===o||plant?.solid===o||plant?.lintel===o||s.knock?.landed&&!o.actor&&!o.craft&&!person(o)){clear=true;continue}
            // The trailing wrist folds past the support just left,
            // only while clearing that same solid. Other faces, even
            // a second upright, still receive their own contact.
            const heel=s.slide||s.lastSlide
            if((s.releasedFace===o&&s.noHold-s.elapsed>.062)||
              (heel?.anchor&&heel.solid===o&&s.elapsed-heel.last<.066)||
              (heel?.cap===o&&s.elapsed-heel.capAt<.073)){clear=true;continue}
            const detailedWing=o.carried||o.load||!person(o)
            if(!feathers.reaches(s,o,side,t/max(.001,dt),detailedWing?tip:null)){clear=true;continue}
            const detailed=detailedWing&&tip.o
            const where=detailed?tip:{x,y,z}
            const subject=detailed||o
            // The coarse spar can touch the riser while the actual
            // feather runs over its top. Use the detailed face for
            // the same horizontal-contact test as the broad sweep.
            if(railFace(subject)&&!subject.round&&!subject.crossing){
              const face=skinFace(subject,where,detailed?tip.at*t/max(dt,.0001):0)
              if(abs(face.ny)>=.81){clear=!!detailed;continue}
              // A winding plaster course can change normal by a few
              // degrees under one hand. A trailing vane inside the
              // same contact patch shares the plant, never a jamb.
              const r=s.slide
              // The leading foot has already loaded this small
              // stone. Let the trailing wrist flex past the same
              // edge without applying another body impulse.
              const foot=r||s.lastSlide
              if(foot&&(r||s.elapsed-foot.last<.067)&&
                (foot.key===subject&&s.elapsed-foot.keyAt<.094||
                 foot.heel===subject&&s.elapsed-foot.heelAt<.081)){
                clear=true;continue
              }
              if(r?.side===side&&r.nx*face.nx+r.nz*face.nz>.996&&
                 abs(face.x*r.nx+face.z*r.nz-r.plane)<.037&&
                 abs((face.x-p.x)*r.tx+(face.z-p.z)*r.tz)<.82){clear=!!detailed;continue}
            }
            if(s.instinct&&s.wallPalm){
              // Packed primaries already give the swept position. The
              // coarse rig supplies the start of the spar's chord.
              const hit=detailed?where:{x:x+test.at*dx,y:y+test.at*dy,z:z+test.at*dz}
              if(plantedTip(s,subject,side,hit)){clear=true;continue}
            }
            // A tucked wrist can arrive a single step before the breast.
            // Defer to the body sweep for that encounter. Do not count
            // a reel, a second impulse and a fall on one shoulder.
            if(person(o)){
              test.at=min(1,.032/reach)
              if(intersect(test,subject,p.x,p.y,p.z,dx,dy,dz,.256,.219,reach/max(.001,dt)))continue
            }else{
              // The folded hand often leads the chest by only a few
              // milliseconds. Let the body resolve the collision as
              // one impulse. A lateral contact gets the full sweep.
              // The hand may touch one section of a tapered pile
              // while the breast will hit the next. They share one
              // impulse even as the eagle crosses a section boundary.
              if(o.pile){
                const near=list.some(part=>{
                  if(part.pile!==o.pile)return false
                  test.at=min(1,.038/reach)
                  return intersect(test,part,p.x,p.y,p.z,dx,dy,dz,.389,.219)&&
                    !test.interior&&city.timber?.splits(part,s,test)
                })
                if(near){clear=true;continue}
              }
              // A point-blank spring across a narrow slot swings
              // the hand forward while the torso comes around. Give
              // the wrist that extra fraction to fold if the *same*
              // stone is about to meet the chest.
              const flip=input.tuck&&s.elapsed<s.noHold&&railFace(o)&&o!==s.releasedFace
              test.at=min(1,(flip?.048:.028)/reach)
              if(intersect(test,o,p.x,p.y,p.z,dx,dy,dz,.389,.219,reach/max(.001,dt))&&!test.interior)continue
              // The body is still dropping or perched against this
              // face. Keep folding feathers, count the impact once.
              if(o===lastSolid&&(s.knock||s.elapsed-lastStrike<.086))continue
            }
            wallTime=s.elapsed+.213
            const prior=s.hitCount+s.wingHits+s.touches
            s.wingHits++
            s.lastWing={x:where.x,y:where.y,z:where.z,side,kind:o.kind,at:s.elapsed}
            if(person(o)){
              const factor=.984
              s.brakingWork+=.5*(s.vx*s.vx+s.vy*s.vy+s.vz*s.vz)*(1-factor**2)
              slow(s,factor)
              s.bankRate+=.552*side
              touch(s,subject,where.x,where.y,where.z,side,list)
              // A glancing feather can startle a passerby without
              // unloading a planted foot. Preserve the pressure on
              // a held wall or a crossing, but forfeit the streak.
              if(o.actor&&!subject.load){
                const now=s.hitCount+s.wingHits+s.touches
                if(s.slide?.hits===prior)s.slide.hits=now
                if(s.wall?.hits===prior)s.wall.hits=now
                if(push?.hits===prior&&s.elapsed-push.at<.69){
                  push.hits=now;push.chain=push.momentum=s.rebounds=0
                }
              }
              moment(s,'wing',where.x,where.y,where.z,{side,surface:o.kind})
            }else{
              const k=max(dt,.0001)
              const load=wingLoad(s,o,where,side,k,detailed?tip.at*t/k:0)
              Object.assign(s.lastWing,load)
              // A tangential stroke of the primaries pays for its
              // drag, but the planted foot is carrying the weight.
              // Preserve the pending kick and the next handover.
              // A shoulder, a body hit and an earlier loss still win.
              if(s.manual&&!s.directed&&!s.waterRun&&!s.knock&&load.force<0.187&&
                 load.closing<load.speed*0.258){
                const keep=r=>{if(r?.hits===prior)r.hits=prior+1}
                keep(s.slide);keep(s.wall)
                if(s.lastSlide?.edgeUntil>=s.elapsed)keep(s.lastSlide)
                if(push?.foot&&s.elapsed-push.at<.79)keep(push)
              }
              if(o.craft)rock(s,o.craft,load.x,load.y,load.z,load.vx,load.vy,load.vz,load.closing,side)
              moment(s,'wing',load.x,load.y,load.z,{...load,fixed:!o.craft&&!s.waterRun})
            }
            if(o.actor)o.actor.alarm=1
            if(o.craft)o.craft.alarm=1
            if(o.passenger)o.passenger.alarm=1
          }
        }
        // The folded wing can miss a second test, so retain the reflex
        // until its open span has cleared the obstacle.
        if(!leaf){
          const x=p.x+side*c*cosBank*1.166,y=p.y+side*sinBank*1.122+.075,z=p.z-side*b*cosBank*1.166
          test.at=2
          if(side===diving&&bring>0&&intersect(test,o,arcX,arcY,arcZ,arcDX,arcDY,arcDZ,.271,.144,reach/max(.001,dt))){
            check=max(check,bring*(1-smooth(.08,1.07,test.at))*.912)
            test.at=2
          }
          if(intersect(test,o,x,y,z,dx,dy,dz,.176,.088)){
            const tight=s.instinct?smooth(.82,.52,side<0?s.gapLeft:s.gapRight):0
            check=max(check,(1-smooth(.02,1,test.at))*(.856+.122*tight))
          }
          // The wide shoulder silhouette overstates the space occupied
          // by a swinging calf. A low glancing pass can fold the outer
          // vanes first, without snapping the entire elbow shut.
          if(o.actor&&!o.load&&o.actor.job<5&&o.actor.size>0){
            const h=(p.y+sinBank*side*.82-o.lo)/o.actor.size
            check=min(check,1-.58*smooth(.85,.48,h))
          }
        }
        if(side<0)s.checkLeft=max(s.checkLeft,check)
        else s.checkRight=max(s.checkRight,check)
      }
    }
  }
  function solve(s,t,input){
    const {p}=s
    s.brush=damp(s.brush,0,5.66,t)
    s.impact=damp(s.impact,0,4.89,t)
    s.splash=damp(s.splash,0,5.41,t)

    if(s.instinct){
      trees.begin(s,rig,t,eagle.palette)
      wares.begin(s,rig,t)
    }
    else trees.sweep(s,rig,leaves)
    wings(s,t,input)
    let rx=s.dx,ry=s.dy,rz=s.dz
    const freeY=p.y+ry
    const grip=s.wallChoice
    const gripY=p.y,stroke=grip?.up?1:grip?.down?-1:grip&&!grip.lintel?Math.sign(s.vy):0
    let remaining=1
    for(let j=0;j<4;j++){
      hit.at=1.01
      let other=null
      for(const o of list){
        if(o.yielding||o.grove||o.craft?.wreck)continue
        test.at=hit.at
        const hard=!soft(o)
        const panel=o.rack&&panelPose(s,o)
        if(panel?!throughPanel(test,o,panel,p.x,p.y,p.z,rx,ry,rz,.389,.219):
          !intersect(test,o,p.x,p.y,p.z,rx,ry,rz,person(o)?.256:.389,.219,remaining*t/max(.0001,dt)))continue
        if(!hard){
          const k=o.rack?test.at:0
          softTouch(s,o,0,p.x+k*rx,p.y+k*ry,p.z+k*rz,panel?test.clothY:undefined)
          continue
        }
        const interval=remaining*t/max(.0001,dt)
        if(test.interior||test.nx*(rx-o.dx*interval)+test.ny*ry+test.nz*(rz-o.dz*interval)>=-.0000001)continue
        other=o
        Object.assign(hit,test)
      }
      if(!other){
        p.x+=rx;p.y+=ry;p.z+=rz
        break
      }
      const ratio=max(0,hit.at-.00042)
      p.x+=rx*ratio+.001*hit.nx;p.y+=ry*ratio+.001*hit.ny;p.z+=rz*ratio+.001*hit.nz
      if(other.pile&&city.timber?.splits(other,s,hit)){
        city.timber.shear(s,other,hit)
        city.timber.discardPiles(list,s)
      }else if(person(other)){
        // A person yields, unlike the masonry behind them. Use the
        // remaining sweep to find that wall, even on a long frame.
        other.yielding=true
        // The load and its carrier receive one shared impulse. A second
        // collider in this same sweep cannot catch the departing tail.
        if(other.actor)for(const part of moving)if(part.actor===other.actor)part.yielding=true
        if(touch(s,other,p.x,p.y,p.z,0,list)){
          const before=s.vx*s.vx+s.vy*s.vy+s.vz*s.vz
          const c=cos(s.yaw),b=sin(s.yaw),side=hit.nx*c-hit.nz*b
          // A carrier stepping sideways transfers some of that speed.
          // A nearly centred touch on the rounded top used to kick in
          // opposite directions for a few mm difference in approach.
          const a=other.actor
          const drift=a?(a.svx||0)*c-(a.svz||0)*b:0
          // On a grazing blow most of the impulse is normal to the
          // outside edge. A central glancing touch carries along with
          // the load. Bound the kick at the old high-speed deflection.
          const coupling=.711*smooth(.47,.061,abs(side))
          const sign=a?clamp(2.47*side+coupling*drift,-1,1)*(other.load?.936:1):side<0?-1:1
          s.vx+=sign*.93*c;s.vz-=sign*.93*b
          // Only the top of a shoulder can check a descent. A
          // sideways clip transfers drift without a forced lift.
          if(a&&!other.load){
            if(hit.ny>.5&&s.vy<0)s.vy*=(1-hit.ny)*.5
          }else s.vy=max(s.vy,min(3.18,s.speed*.138))
          const k=min(1,.909*sqrt(before/max(.01,s.vx*s.vx+s.vy*s.vy+s.vz*s.vz)))
          slow(s,k)
          s.brakingWork+=.5*(before-s.vx*s.vx-s.vy*s.vy-s.vz*s.vz)
          s.hitSide=sign;s.impact=max(s.impact,.41)
          s.bankRate+=sign*.93
          s.checkLeft=max(s.checkLeft,.67);s.checkRight=max(s.checkRight,.67)
        }
      }else{
        lastSolid=other;lastStrike=s.elapsed
        if(!catchStone(s,hit,other,input)&&!grazeWall(s,hit,other,input))strike(s,hit,other,max(dt,.0001),input.steer,list)
        if(other.craft?.wreck)for(const part of moving)if(part.craft===other.craft)part.yielding=true
      }
      remaining*=1-hit.at
      rx=s.vx*t*remaining;ry=s.vy*t*remaining;rz=s.vz*t*remaining
    }
    for(const o of moving){
      const f=t/max(dt,.00001)
      o.x+=o.dx*f;o.z+=o.dz*f
      if(o.rotation){
        o.bearing+=o.rotation*f;o.s=sin(o.bearing);o.c=cos(o.bearing)
      }
      // A hull may pass under a bird sitting on the water or roll a
      // corner onto the swept capsule during a tight turn. Stay on the
      // nearest face and carry the normal component of the boat motion.
      if(!o.craft||o.craft.wreck||person(o)||p.y>o.hi+.198||p.y<o.lo-.198)continue
      const x=p.x-o.x,z=p.z-o.z
      const a=x*o.c-z*o.s,b=x*o.s+z*o.c
      const r=o.round?.231:.348
      const l=o.w+r-abs(a),m=o.d+r-abs(b)
      if(l<=0||m<=0)continue
      const y=o.hi+.198-p.y
      const keel=p.y-o.lo+.198
      if(keel<min(y,l,m)){
        p.y-=min(keel,t*3.65)
        s.brakingWork+=.5*max(0,s.vy)**2
        s.vy=min(0,s.vy)
      }else if(y<min(l,m)){
        p.y+=min(y,t*3.65)
        s.brakingWork+=.5*min(0,s.vy)**2
        s.vy=max(0,s.vy)
      }else{
        const u=l<m?(a<0?-1:1):0,v=l>=m?(b<0?-1:1):0
        const nx=u*o.c+v*o.s,nz=v*o.c-u*o.s
        const shift=min(t*4.036,min(m,l)+.006)
        p.x+=nx*shift;p.z+=nz*shift
        strike(s,{nx,ny:0,nz},o,max(.0001,dt),input.steer,list)
      }
    }
    // The force step integrated gravity over the full flight arc.
    // After an impulse only the part up to contact was travelled.
    // Include the change of height over the rest of this same step
    // in the surface work, just as for a landing below.
    s.brakingWork+=9.81*(freeY-p.y)
    const floor=support(list,p.x,p.y,p.z)
    const ceiling=264
    if(!floor&&p.y<=.236&&s.entryPitch)immerse(s)
    const bottom=s.waterRun&&!floor?bed:max(floor+(floor?.277:.236),s.knock?.sill||0)
    if(p.y<=bottom){
      if(s.vy<-.78&&floor===0&&!s.waterRun&&!s.knock?.sill){
        s.splash=clamp(-s.vy*.183)
        s.brakingWork+=.5*(s.vx**2+s.vz**2)*(1-(1-.12*s.splash)**2)
        s.vx*=1-.12*s.splash;s.vz*=1-.12*s.splash
      }
      s.brakingWork+=.5*min(0,s.vy)**2+9.81*(p.y-bottom)
      p.y=bottom;s.vy=max(0,s.vy)
    }
    if(p.y>ceiling){
      s.brakingWork+=.5*s.vy**2+9.81*(p.y-ceiling)
      p.y=ceiling;s.vy=min(0,s.vy)
    }
    if(stroke){
      const travelled=max(0,stroke*(p.y-gripY))
      s.slideTotal+=travelled;s.wallMetres+=travelled
    }
    s.under=0
    for(const o of bridges)if(o.crossing&&p.y<o.lo&&p.x>o.x0-.42&&p.x<o.x1+.42&&p.z>o.z0-.42&&p.z<o.z1+.42){
      s.under=1;break
    }
    s.resting=!s.wallChoice&&!s.waterRun&&p.y<bottom+.065&&hypot(s.vx,s.vz)<6.4
    if(s.resting&&s.knock){
      anchor=0
      // Use the heading that the next Space press will actually fly.
      s.track=s.knock.heading
    }else if(s.resting){
      // On the surface the feet can turn and push off. Horizontal
      // friction dissipates the remaining energy of an aborted glide.
      const speed=hypot(s.vx,s.vz)
      anchor=damp(anchor,-(input.steer||0)*1.71,7,t)
      const yaw=(speed>.44?atan2(-s.vx,-s.vz):s.yaw)+anchor*t
      const next=max(0,speed-(s.beating?0:1.72)*t)
      s.brakingWork+=.5*(speed*speed-next*next)
      if(speed<=.44){
        s.yaw+=anchor*t;s.track=s.yaw
      }
      s.vx=-sin(yaw)*next;s.vz=-cos(yaw)*next
    }
    s.floor=floor
    attitude(s,t,floor)
    surface(s,t)
    if(s.instinct)keelWash(s,t,dt,moving,list)
    if(s.waterRun)wakeFish(s,lake)
    else if(s.instinct)skimFish(s,lake,list,dt)
  }
  function fly(s,t,input,wind){
    const {p}=s
    const floor=support(list,p.x,p.y,p.z)
    if(s.instinct)prepare(s,t,input,floor,list,city.boats)
    if(s.instinct){
      rooms.read(s,input,t,eyes.terrain)
      focusInput(s,input,t,floor)
      hawk.aim(s,input,t)
      openTalons(s,input,t)
      if(!s.slide&&!s.knock&&!s.wallChoice)readWall(s,t,input,floor,eyes.terrain)
    }
    if(s.waterRun)swim(s,t,input,list,dt)
    else{
      if(s.instinct){
        if(input.plunge&&!s.diveLock&&!input.stoop)input={...input,stoop:true}
        eyes.command(s,t,dt,input,floor)
        settleBrush(s,input)
      }
      integrate(s,t,input,floor,wind)
      if(s.instinct&&!fallStep(s,t,input)&&!slideStep(s,t,input,list))pressWall(s,t,input,moving,dt)
    }
    solve(s,t,input)
    if(s.instinct){
      readStone(s,input,list)
      guardWrist(s,list)
      traceStep(s,t)
      rooms.trace(s,t)
      judgeTurn(s,t)
      traceArcade(s,t,city.coveredWalks)
    }
    const square=city.greatMarket
    s.market=square?clamp((24-hypot(max(0,abs(p.x-square.x)-42),max(0,abs(p.z-square.z)-51),p.y-2))/16):0
    for(const [x,z] of city.markets||[])s.market=max(s.market,clamp((46-hypot(x-p.x,z-p.z,p.y-2))/22))
  }
  // Cheap camera preview in the same moving contact frames. Follow a
  // tangent after a graze, rather than forecasting straight into a wall.
  function forecast(p,s,duration){
    let x=s.p.x,y=s.p.y,z=s.p.z,step=duration
    p.instinct=s.instinct;p.waterRun=s.waterRun;p.ceiling=s.ceiling
    p.vx=s.vx;p.vy=s.vy;p.vz=s.vz
    for(let j=0;j<4;j++){
      const dx=p.vx*step,dy=p.vy*step,dz=p.vz*step,motion=step/max(.001,dt)
      hit.at=1
      let other=null
      for(const o of list){
        if(soft(o)||person(o))continue
        test.at=hit.at
        if(!intersect(test,o,x,y,z,dx,dy,dz,.376,.212,motion)||test.interior)continue
        if(test.nx*(dx-o.dx*motion)+test.ny*dy+test.nz*(dz-o.dz*motion)>=0)continue
        if(o.pile&&city.timber?.splits(o,s,test,p))continue
        other=o;Object.assign(hit,test)
      }
      x+=dx*hit.at;y+=dy*hit.at;z+=dz*hit.at
      if(!other)break
      step*=1-hit.at
      x+=.003*hit.nx;y+=.003*hit.ny;z+=.003*hit.nz
      p.x=x;p.y=y;p.z=z
      strike(p,hit,other,max(dt,.001),-s.turn,list,true,y)
    }
    p.x=x;p.y=max(s.waterRun||s.entryPitch?bed:.236,y);p.z=z
  }
  function ray(p,dx,dy,dz,r=.178,inner=0){
    let f=1
    for(const o of list){
      if(soft(o)||person(o))continue
      test.at=f
      if(intersect(test,o,p.x,p.y,p.z,dx,dy,dz,r,r)&&!test.interior){
        if(test.at<inner&&o.round&&o.w<.354&&o.kind!=='paddler')continue
        f=min(f,test.at)
      }
    }
    return f
  }
  function poseContact(s,t){
    flex.apply(s,eagle,list,t)
    feathers.update(s,t>0&&s.instinct)
    if(!s.instinct)return
    const before=s.brushCount
    trees.finish(s,rig,leaves,eagle.palette)
    wares.finish(s,rig,dislodge)
    downstroke(s,rig,list,stir)
    if(s.waterDrive)shedWater(s,eagle.talons)
    if(s.target||s.carry)hawk.feet(s,eagle,t)
    if(s.fishCatch||s.angling)takeFish(s,eagle,t)
    if(s.brushCount!==before)s.speed=hypot(s.vx,s.vy,s.vz)
  }
  return {gather,fly,ray,reset,list,rig,forecast,flex:poseContact}
}
