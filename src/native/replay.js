import {lineSubject,lineAngle,lineView,lineRate} from './line-view.js'
import {pluckAngle,pluckView} from './pluck-view.js'
import {recording} from './recording.js'
import {followPack} from './parcels.js'
import {gustAim} from './gust-view.js'
import {impactName,impactValue,impactAngle,impactView} from './impact-view.js'
import {position} from './traffic.js'
import {smooth} from './math.js'
import {intersect,traffic} from './clearance.js'

const $=id=>document.getElementById(id)
const {min,max,sin,cos,abs,hypot}=Math
const rank={window:8.81,push:6.92,corner:7.13,wall:4.11,snatch:10.64,capsize:11,overboard:9,kneel:7,sit:7,stumble:5,reel:5,hairpin:5,breach:5,rock:4,brace:4,vault:3,skip:3,thread:2,carve:2,graze:2,span:1}
const name={capsize:'Capsize',rock:'Rocking the boat',overboard:'Overboard',kneel:'A close call',sit:'Off balance',stumble:'A missed step',reel:'Rocking the boat',brace:'Duck!',breach:'Through the water'}
const market={shatter:6.31,cloth:4.39,garland:4.13,scatter:3.9,pluck:3.48,rattle:2,petals:4.24,herbs:3.96}
const display={shatter:'Broken pottery',cloth:'Through the cloth',garland:'On a string',scatter:'Loose wares',pluck:'Just a touch',rattle:'A glancing blow',
  petals:'Petal sweep',herbs:'Herbs aloft'}
const value=e=>e.blossom!=null?10.71:e.dropped?8.31:e.site===undefined?rank[e.kind]||impactValue(e):market[e.kind]
const water=e=>e.kind==='breach'||e.kind==='skip'
const turning=e=>e?.kind==='hairpin'||e?.kind==='corner'
const close=e=>!!e&&(lineSubject(e)||e.actor!==undefined||e.craft!==undefined||water(e)||turning(e)||e.site!==undefined||!!impactValue(e))

function select(events,end){
  let focus,high=0
  for(const e of events){
    const weight=value(e)
    if(!weight||end-e.at>7.97)continue
    const priority=weight-(end-e.at)*.49+(e.precise?1:0)
    if(priority>=high){high=priority;focus=e}
  }
  return focus
}

// One moment per action. An impact with a rack can release many small
// objects in a fraction of a second. Deliberately separate a later dive
// or another stall, even if the first smash had a higher priority.
export function highlights(events,favorite){
  const result=[null]
  for(const e of events){
    if(!value(e)||!close(e))continue
    const last=result.at(-1)
    const same=last&&e.at-last.at<.321&&(
      e.site!==undefined&&e.site===last.site||
      e.craft!==undefined&&e.craft===last.craft||
      e.actor!==undefined&&e.actor===last.actor||
      e.kind==='push'&&last.kind==='wall'&&last.side===e.side||
      e.kind===last.kind&&impactValue(e)&&impactValue(last))
    if(!same)result.push(e)
    else if(e===favorite||last!==favorite&&value(e)>=value(last))result[result.length-1]=e
  }
  return result
}

// Find a vantage in the actual street. A wrong side of a quay or an
// awning directly behind the lens spoils an otherwise good close pass.
function angleFor(e,ground,point){
  if(e.site!==undefined)return marketAngle(e,ground)
  if(impactValue(e))return impactAngle(e,ground,point)
  if(turning(e))return turnAngle(e,ground)
  if(water(e))return {ground,objects:[],hit:{},side:0}
  if(e.kind==='capsize'){
    // Start from the incoming side, with the eagle in front of the
    // load. Test room for the whole arc around either end of the boat.
    const objects=[],hit={}
    ground.cover.query(objects,e.x,1.2,e.z,11)
    let best=-1,sign=1
    for(const end of [1,-1]){
      let room=1
      for(let j=0;j<=12;j++){
        const angle=e.heading+(end===1?0:Math.PI)+end*e.side*(-.913+2.12*j/12)
        for(const o of objects){
          if(o.kind==='leaves'||o.kind==='cloth')continue
          hit.at=room
          if(intersect(hit,o,e.x,.77,e.z,6.63*sin(angle),1.54,6.63*cos(angle),.27,.27)&&!hit.interior)
            room=min(room,hit.at)
        }
      }
      if(room>best){best=room;sign=end}
    }
    return {ground,objects,hit,sign,radius:6.29*min(1,max(.57,best))}
  }
  const boat=e.craft!==undefined,side=e.side||1
  const x=boat?e.x:e.anchorX,z=boat?e.z:e.anchorZ
  const y=boat?.9:e.floor+.77
  const radius=boat?(e.actor!==undefined?4.16:6.28):e.dropped?3.91:3.62
  const list=[],out={}
  ground.cover.query(list,x,y,z,8)
  let best=-Infinity,angle=0,arm=1
  const candidates=boat?[1.1,1.49,.85,1.84,2.17]:e.dropped?[1.96,2.43,1.52,1.18,-2.14,-1.65,2.86,.55,-.69]:
    [.81,1.25,.37,1.64,0,-.4,-.88,-1.23,-1.64,2.2,-2.2]
  for(const a of candidates){
    const yaw=e.heading+a*side
    const dx=sin(yaw)*radius,dz=cos(yaw)*radius
    let room=1
    for(const o of list){
      if(o.kind==='leaves'||o.kind==='cloth')continue
      out.at=room
      if(intersect(out,o,x,y,z,dx,e.dropped?1.161:.54,dz,.191,.191)&&!out.interior)room=out.at
    }
    const value=room-.079*abs(a-candidates[0])
    if(value>best){best=value;angle=yaw;arm=max(.41,room)}
  }
  return {angle,radius:arm*radius,ground,list,out}
}

// Bring the lens level with the body at each crossing. Seen from the
// opposite side of the water, grazing-angle reflections can hide the
// whole bird for a few frames. Ease in early to avoid a vertical snap.
export function waterBoom(y,phase){
  return (.358-.637*phase+.182*smooth(.9,3.8,y))*smooth(.012,1.78,abs(y))
}

// A water replay follows the moving exit arc, including the part under
// the surface. Pick a clear side once, then shorten against a passing
// hull or foundation. Never rotate a stationary camera through the bank.
function waterView(e,frame,camera,s,time,orbit){
  const {p}=s
  const {ground,objects,hit}=frame
  ground.cover.query(objects,p.x,p.y,p.z,6)
  for(const b of s.replay.boats)position(b,time-b.delay)
  traffic(objects,p,s.replay,0,9,false)
  const skip=e.kind==='skip'
  const phase=skip?smooth(-.293,.64,s.elapsed-e.start):smooth(-.26,.58,s.elapsed-e.at)
  const bloom=e.blossom!=null
  const opening=bloom?smooth(-.104,.35,s.elapsed-e.torn):0
  // Arc behind the wing after the fan of petals has opened. Staying
  // side on as the bird skims again can put a passing bow in front.
  const chase=bloom?smooth(.273,.938,s.elapsed-e.torn):0
  // Keep the lens on the dry side of the surface for a skip. Swing
  // out to see daylight under the talons and the wake left behind.
  const height=bloom?.642+.125*phase+.728*chase:skip?.427-.313*phase:waterBoom(p.y,phase)
  function room(side,place=false){
    const yaw=s.yaw+side*(bloom?1.423-.518*opening+.691*phase-1.297*chase:skip?1.087+.867*phase:1.16+.324*phase)+orbit
    const distance=bloom?2.94+1.24*opening:3.935
    const dx=distance*sin(yaw),dz=distance*cos(yaw)
    let arm=1
    for(const o of objects){
      if(o.kind==='leaves'||o.kind==='cloth'||o.yielding)continue
      hit.at=arm
      if(intersect(hit,o,p.x,p.y,p.z,dx,height,dz,.139,.158)&&!hit.interior)arm=min(arm,hit.at)
    }
    if(place)camera.position.set(p.x+arm*dx,p.y+height*arm,p.z+arm*dz)
    return arm
  }
  if(!frame.side)frame.side=room(-1)>=room(1)?-1:1
  const gap=room(frame.side,true)
  const lead=bloom?(-.016-.05*opening+.089*chase)*gap:skip?.009*gap:min(.044,.031*gap)
  camera.lookAt({x:p.x+lead*s.vx,y:p.y+.076+.56*lead*s.vy,z:p.z+lead*s.vz})
  camera.fov=44+11*(1-gap)+5.4*phase+(skip?max(0,1.38-camera.aspect)*14:0)
}

// Look over the arc of the turn. Choose a shoulder with a clear view
// of the entry, the apex and the release. All three points are samples
// of the actual flight, independent of the waterway or the gate layout.
function turnArm(frame,x,y,z,angle){
  const {ground,objects,hit,radius,rise}=frame
  ground.cover.query(objects,x,y,z,radius+1)
  const dx=radius*sin(angle),dz=radius*cos(angle)
  let arm=1
  for(const o of objects){
    if(o.kind==='leaves'||o.kind==='cloth'||o.yielding)continue
    hit.at=arm
    if(intersect(hit,o,x,y,z,dx,rise,dz,.19,.19)&&!hit.interior)arm=hit.at
  }
  return arm
}
function turnAngle(e,ground){
  const size=min(1.32,max(.86,(e.width??e.metres*.63)/10))
  const frame={ground,objects:[],hit:{},radius:5.14*size,rise:4.54*size}
  let best=-Infinity,angle=0,rise=frame.rise
  for(const height of [4.54,6.83,2.17]){
    frame.rise=height*size
    for(const offset of [.27,-.32,1.08,-1.18,1.76,-1.85,2.69,-2.68,Math.PI]){
      const h=e.heading+offset*e.side
      const free=min(turnArm(frame,...e.entry,h-.26*e.side),turnArm(frame,...e.apex,h),turnArm(frame,e.x,e.y,e.z,h+.26*e.side))
      const score=free-.026*abs(height-4.54)-.031*abs(offset-.27)
      if(score>best){best=score;angle=h;rise=frame.rise}
    }
  }
  return Object.assign(frame,{angle,rise})
}
function turnView(e,frame,camera,s,orbit){
  const {p}=s
  const phase=smooth(e.start-.21,e.at+.13,s.elapsed)
  const h=frame.angle+orbit+e.side*(.638*phase-.319)
  const arm=turnArm(frame,p.x,p.y,p.z,h)
  const lead=.048*arm
  camera.position.set(p.x+arm*frame.radius*sin(h),p.y+arm*frame.rise,p.z+arm*frame.radius*cos(h))
  camera.lookAt({x:p.x+lead*s.vx,y:p.y+lead*s.vy,z:p.z+lead*s.vz})
  camera.fov=45.1+16*(1-arm)+max(0,1.38-camera.aspect)*14
}

// The useful view of a struck pot is across the flight path, clear of
// the posts, the front edge of the trestle and the hanging goods. Score
// the whole pan so the camera doesn't change sides as the eagle leaves.
function marketRay(e,frame,angle,t){
  const {objects,hit}=frame
  const r=frame.radius*(1.195-.195*smooth(0,.39,t))
  const angleNow=angle+frame.sign*(.365*t-.176)
  const lift=frame.lift+.174*sin(3.142*t)
  const dx=sin(angleNow)*r,dz=cos(angleNow)*r
  const x=e.x,y=e.y+.084,z=e.z
  let arm=1
  for(const o of objects){
    if(o.kind==='cloth'||o.kind==='leaves'||o.yielding)continue
    hit.at=arm
    if(intersect(hit,o,x,y,z,dx,lift,dz,.165,.151)&&!hit.interior)arm=min(arm,hit.at)
  }
  return {arm,x:x+dx*arm,y:y+lift*arm,z:z+dz*arm}
}

function marketAngle(e,ground){
  const frame={objects:[],hit:{},radius:e.kind==='herbs'||e.kind==='petals'?2.85:3.51}
  ground.cover.query(frame.objects,e.x,e.y,e.z,7.38)
  const back=Math.atan2(-e.vx,-e.vz)
  let best=-Infinity,view
  for(const side of [e.side||1,-(e.side||1)])for(const span of [1.38,1.72,1.02,2.09,.718,.354,2.52,0,2.974]){
    const angle=back+side*span
    frame.sign=side
    for(const lift of [.648,.33,1.063]){
      frame.lift=lift
      let room=1
      for(let i=0;i<=9;i++)room=min(room,marketRay(e,frame,angle,i/9).arm)
      const score=room-.116*abs(span-1.38)-.066*abs(lift-.648)
      if(score>best){best=score;view={angle,sign:side,lift}}
    }
  }
  return Object.assign(frame,view)
}

function marketView(e,frame,camera,s,orbit){
  const age=s.elapsed-e.at
  const pan=smooth(-.468,1.28,age)
  const aim=marketRay(e,frame,frame.angle+orbit,pan)
  camera.position.set(aim.x,aim.y,aim.z)
  const x=s.p.x-e.x,y=s.p.y-e.y,z=s.p.z-e.z
  const follow=(1-smooth(-.134,.226,age))*min(.79,2.64/max(.01,hypot(x,z)))
  const loose=gustAim(e,frame,s)
  if(loose){
    camera.lookAt({x:loose.x+x*follow,y:loose.y+y*follow,z:loose.z+z*follow})
    camera.fov=44.2+18*(1-aim.arm)+11*(1-smooth(-.21,.334,age))
    return
  }
  const fall=(e.count?.28:0)*smooth(.116,.827,age)
  const burst=smooth(.016,.548,age)
  const lead=burst*(e.count?.026:.006)
  camera.lookAt({x:e.x+x*follow+lead*e.vx,y:e.y+.068+y*follow-fall+.132*sin(burst*3.142),
    z:e.z+z*follow+lead*e.vz})
  camera.fov=50+15*(1-aim.arm)+5.2*(1-smooth(-.24,.096,age))+4.6*burst
}

function look(e,frame,camera,s,time,orbit){
  if(lineSubject(e)){lineView(e,frame,camera,s,orbit);return}
  if(e.kind==='snatch'){pluckView(e,frame,camera,s,orbit);return}
  if(turning(e)){turnView(e,frame,camera,s,orbit);return}
  if(impactValue(e)){impactView(e,frame,camera,s,orbit);return}
  if(e.site!==undefined){marketView(e,frame,camera,s,orbit);return}
  if(water(e)){waterView(e,frame,camera,s,time,orbit);return}
  const fleet=s.replay.actors
  const age=s.elapsed-e.at
  const b=fleet[e.craft],p=fleet[e.actor]
  if(e.kind==='capsize'){
    position(b,time-b.delay)
    const around=smooth(-.29,1.63,age)
    const angle=e.heading+orbit+(frame.sign===1?0:Math.PI)+frame.sign*e.side*(-.917+2.03*around)
    const high=smooth(-.48,.29,age)*(1-smooth(.37,1.52,age))
    const rise=smooth(3.07,4.14,age)
    const lift=1.29+1.67*high+.54*rise
    const r=frame.radius*(.87+.13*around)
    const dx=r*sin(angle),dz=r*cos(angle)
    let room=1
    frame.ground.cover.query(frame.objects,b.x,.74,b.z,9)
    for(const o of frame.objects){
      if(o.kind==='leaves'||o.kind==='cloth')continue
      frame.hit.at=room
      if(intersect(frame.hit,o,b.x,.67,b.z,dx,lift-.67,dz,.194,.194)&&!frame.hit.interior)
        room=min(room,frame.hit.at)
    }
    const eye=camera.position
    eye.set(b.x+room*dx,.67+room*(lift-.67),b.z+room*dz)
    const x=s.p.x-b.x,z=s.p.z-b.z
    const attention=(1-smooth(.024,.483,age))*min(.43,2.82/max(.01,hypot(x,z)))
    camera.lookAt({x:b.x+attention*x,z:b.z+attention*z,y:.414+.241*(1-around)+.207*rise})
    camera.fov=44.7+6.14*high+15.1*(1-room)
    return
  }
  const response=p?.response
  const h=response?.down||0
  let x=e.anchorX,z=e.anchorZ,y=e.floor+1.04-.513*h
  if(b){
    position(b,time-b.delay)
    const along=p?(p.riding?p.along:-1.611)*b.size:0
    const across=p?e.side*b.size*(.225+.52*(response?.unseat||0)):0
    x=b.x+along*sin(b.a)+across*cos(b.a)
    z=b.z+along*cos(b.a)-across*sin(b.a)
    y=p?(p.riding?.89:1.049)-.572*h:e.kind==='capsize'?.68-.31*smooth(.12,.71,age)+.32*smooth(3.23,4.67,age):e.kind==='rock'?.71:1.44
  }
  const travel=smooth(-1.06,2.87,age)
  const angle=frame.angle+orbit+(e.side||1)*(.137*travel-.043)
  if(e.dropped){
    const aim={x,y:y+.115,z}
    const packet=s.parcels?.get(e.actor)
    if(packet)followPack(aim,packet,s.elapsed)
    const arc=smooth(-.11,.655,age)*(1-smooth(1.18,2.49,age))
    const r=frame.radius*(1.07-.07*arc)
    const up=.569+.316*h+.622*arc,dx=r*sin(angle),dz=r*cos(angle)
    const {out,list,ground}=frame
    ground.cover.query(list,aim.x,aim.y,aim.z,7)
    let room=1
    for(const o of list){
      if(o.kind==='leaves'||o.kind==='cloth')continue
      out.at=room
      if(intersect(out,o,aim.x,aim.y,aim.z,dx,up,dz,.181,.181)&&!out.interior)room=min(room,out.at)
    }
    camera.position.set(aim.x+room*dx,aim.y+room*up,aim.z+room*dz)
    camera.lookAt(aim)
    camera.fov=45+2.8*arc+min(22,10*max(0,3.47-r*room))
    return
  }
  const r=frame.radius*(1.26-.26*smooth(-.99,.136,age))
  const above=b?.56+.37*h:.394+.483*h
  camera.position.set(x+r*sin(angle),y+above,z+r*cos(angle))
  camera.lookAt({x,y:y+.18*(1-smooth(-.18,.25,age)),z})
  camera.fov=frame.radius<2.7?59:43
}

export function playback(game,paint,toast,relaunch){
  const {eagle,camera,pilot,ground,life,view}=game
  const tape=recording(eagle,camera,life)
  const bar=$('replay'),slider=$('seek'),hint=$('recall')
  const touch=matchMedia('(pointer:coarse)').matches
  const practise=$('practise'),race=$('raceLine')
  let line
  let take=null,focus,witness,show,paused,orbit,elapsed,from,to,linger,drag=null,dirty=false
  let lastEvent=0,previous,offer=null,subjects=[],index=0
  function capture(s,time){
    tape.capture(s,time)
    if(previous!==s.moments){previous=s.moments;lastEvent=0;offer=null}
    if((s.moments.at(-1)?.id||0)>lastEvent){
      lastEvent=s.moments.at(-1).id
      offer=select(s.moments,s.elapsed)
    }
    const active=offer&&s.elapsed-offer.at>.38&&s.elapsed-offer.at<(offer.actor!==undefined||offer.kind==='capsize'?6.86:offer.site!==undefined?4.43:2.1)
    hint.hidden=!active&&!(touch&&s.manual&&s.elapsed>.366)
    if(touch)hint.classList.toggle('quiet',!active)
  }
  // While watching a highlight, retry the run-in even if the important
  // contact is past. Pause or drag to take off from a chosen sample.
  function launchTime(){
    if(focus?.kind==='window'&&!paused)return max(take.first,focus.pass-1.224)
    if(turning(focus)&&!paused)return max(take.first,focus.start-.876)
    if(focus?.kind==='skip'&&!paused)return max(take.first,focus.start-.818)
    if(focus&&!paused)return max(take.first,(focus.kind==='breach'?focus.start:focus.at)-1.39)
    // Allow time to change course if the nearest clear frame was
    // right at a gunwale or on the lip of a dive.
    const row=take.ready(elapsed)
    if(row&&elapsed-row.elapsed>.06){
      const t=max(take.first,row.elapsed-.72)
      if(take.ready(t))return t
    }
    return elapsed
  }
  function offerLaunch(){
    const row=take.ready(launchTime())
    practise.hidden=!row
    if(!row)return
    const label=(!paused&&focus)||elapsed-row.elapsed>.06?'Try approach':'Fly from here'
    const span=practise.firstChild
    if(span.textContent!==label)span.textContent=label
  }
  function tryAgain(){
    if(!take)return
    const site=take.launch(launchTime())
    if(!site)return
    leave()
    relaunch(site)
  }
  function raceAgain(){
    if(!take||!line)return
    const site=take.launch(line.first)
    if(!site)return
    site.course=line.course
    leave()
    relaunch(site)
  }
  function title(){
    offerLaunch()
    $('replayView').textContent=show?'Close-up':'Chase'
    $('replayPlay').textContent=paused?'Play':'Pause'
    const carried={maize:'Scattered maize',cloth:'Loose rolls',pottery:'Falling bowls'}
    const turn=focus?.reverse&&focus.kind!=='corner'?(focus.craft!=null?'Keel turn':'Deep turn'):null
    $('replayName').textContent=focus?(turn||(focus.split?'Hull split':null)||carried[focus.carry]||impactName(focus)||name[focus.kind]||display[focus.kind]||focus.label):subjects.length>1?'Full pass':'Last flight'
    $('earlier').hidden=$('later').hidden=subjects.length<2
  }
  function enter(time){
    if(take)return
    const current=tape.open(pilot.state,time)
    if(!current){toast('Fly a little further','Replay',1.4);return}
    take=current
    line=take.line()
    race.hidden=!line
    if(line)race.title='Race your last '+line.course.par.toFixed(2)+' s through '+line.course.gates.length+' gates'
    const favorite=select(take.events,take.end)
    subjects=highlights(take.events,favorite)
    paused=false
    document.body.classList.add('replaying')
    bar.hidden=false
    choose(max(0,subjects.indexOf(favorite)))
  }
  function choose(i){
    if(!take)return
    index=(i+subjects.length)%subjects.length
    focus=subjects[index]
    const goods=focus?.site!==undefined
    show=close(focus)
    witness=lineSubject(focus)?lineAngle(focus,take,ground,game.city):
      focus?.kind==='snatch'?pluckAngle(focus,take,ground,game.city):show?angleFor(focus,ground,take.point):null
    $('replayView').hidden=!show
    const contact=focus?.actor!==undefined||focus?.kind==='capsize'
    from=lineSubject(focus)?witness.from:focus?.kind==='snatch'?max(take.first,focus.at-.675):
      focus?.kind==='breach'?max(take.first,focus.start-.535):
      focus?.kind==='skip'?max(take.first,focus.start-.483):
      turning(focus)?max(take.first,focus.start-.463):
      focus&&impactValue(focus)?max(take.first,focus.at-.532):
      show?max(take.first,focus.at-(contact?1.09:goods?.584:1.35)):take.first
    to=lineSubject(focus)?witness.to:focus?.kind==='snatch'?min(take.end,focus.at+2.046):show?min(take.end,focus.at+(contact?5.13:goods?1.84:focus.kind==='rock'?2.12:.915)):take.end
    orbit=0;linger=0;drag=null
    elapsed=paused?min(to,max(from,focus?.at??elapsed)):from
    slider.min=from;slider.max=to
    title()
    view.resetHistory()
    dirty=true
  }
  function leave(){
    if(!take)return
    take.close()
    take=drag=line=null
    subjects=[];focus=witness=null
    bar.hidden=true;bar.classList.remove('hidden')
    document.body.classList.remove('replaying')
    view.resetHistory()
  }
  function toggle(time){
    if(take)leave()
    else enter(time)
  }
  function frame(dt){
    if(!take)return
    const prev=elapsed,rel=elapsed-(focus?.at??0)
    if(!paused&&!dirty){
      const rate=lineSubject(focus)?lineRate(focus,elapsed):
        focus?.kind==='snatch'?.161+.612*smooth(.092,.566,abs(rel)):
        focus?.kind==='hairpin'?.411+.473*smooth(.39,.91,abs(rel+.55)):
        focus?.kind==='skip'?.311+.52*smooth(.19,.71,abs(rel+.17)):
        focus&&impactValue(focus)?.194+.591*smooth(.104,.612,abs(rel)):
        focus?.site!==undefined?.226+.612*smooth(.109,.987,abs(rel)):
        witness?.32+.57*smooth(.216,1.32,abs(rel)):1
      elapsed=min(to,elapsed+dt*rate)
      if(elapsed===to){
        linger+=dt
        if(linger>.441){leave();return}
      }
    }
    const time=take.read(elapsed)
    if(!focus&&!paused)offerLaunch()
    if(show){eagle.root.visible=true;look(focus,witness,camera,take.s,time,orbit)}
    slider.value=elapsed
    const step=elapsed-prev
    paint(step,take.s,time)
    dirty=false
  }
  function seek(t){
    elapsed=min(to,max(from,t));linger=0;dirty=true
    view.resetHistory()
    paused=true;title()
  }
  function hold(){
    if(paused&&elapsed>=to-.001)seek(from)
    paused=!paused;title()
  }
  function changeCamera(){
    if(!witness)return
    show=!show;title()
    view.resetHistory();dirty=true
  }
  function key(k){
    if(k==='KeyX'||k==='Escape'||k==='Enter')leave()
    if(k==='KeyY')tryAgain()
    if(k==='KeyR')raceAgain()
    if(k==='Space')hold()
    if(k==='KeyH')bar.classList.toggle('hidden')
    if(k==='KeyC')changeCamera()
    if(k==='ArrowUp'||k==='BracketLeft')choose(index-1)
    if(k==='ArrowDown'||k==='BracketRight')choose(index+1)
    if(k==='Home')seek(from)
    if(k==='End')seek(to)
    if(k==='ArrowRight'||k==='ArrowLeft')seek(elapsed+(k==='ArrowLeft'?-.123:.123))
  }
  bar.querySelectorAll('button').forEach(b=>b.onpointerdown=e=>e.preventDefault())
  $('replayExit').onclick=leave
  practise.onclick=tryAgain
  race.onclick=raceAgain
  $('replayPlay').onclick=hold
  $('replayView').onclick=changeCamera
  $('earlier').onclick=()=>choose(index-1)
  $('later').onclick=()=>choose(index+1)
  slider.oninput=()=>seek(+slider.value)
  function down(e){
    if(!show||drag)return
    drag={x:e.clientX,base:orbit,id:e.pointerId}
    e.target.setPointerCapture(e.pointerId)
  }
  function move(e){
    if(drag?.id!==e.pointerId)return
    orbit=drag.base+(e.clientX-drag.x)*5/innerWidth
    dirty=true
  }
  return {capture,toggle,frame,key,down,move,up(e){if(drag?.id===e.pointerId)drag=null},leave,
    get active(){return !!take},get cursor(){return elapsed},get state(){return take?.s},get shot(){return focus}}
}
