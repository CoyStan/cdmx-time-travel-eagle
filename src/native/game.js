import {arrival} from '../rift/arrival.js'
import './new-flight.js'
import {compilerInterrupted,recoveryURL,portableURL} from './surface-launch.js'
import './swoop.css'
import './guide.css'
import {flightPad} from './gamepad.js'
import {flightKeys} from './flight-keys.js'
import {padHints} from './pad-hints.js'
import {flightGuide} from './flight-guide.js'
import {markSprig} from './mark-sprig.js'
import {favours} from './favours.js'
import {trade} from './traffic.js'
import {survey} from './survey.js'
import {graphics} from './device.js'
import {beginTransfer,endTransfer,geometry,textures} from './assets.js'
import {prepareRenderer,renderer} from './engine.js'
import {instances,LIVE} from './scene.js'
import {windfall} from './windfall.js'
import {buildIsland,playerModels} from './island.js'
import {Camera} from './math.js'
import {raptor} from './raptor.js'
import {flight,heights,clamp} from '../flight.js'
import {photoMode} from '../photo.js'
import {navigation} from '../navigation.js'
import {rifts,gates} from '../rift/space.js'
import {soundscape} from '../rift/sound.js'
import {showcase} from '../rift/tour.js'
import {inFlight} from '../rift/hud.js'
import '../rift/style.css'
import {instruments} from './instruments.js'
import {playback} from './replay.js'
import {focusClock,frameDelta} from './focus.js'
import {freeSites,glideDeparture} from './sites.js'
import {routeGuide,waiting} from './route-guide.js'
import {glance} from './glance.js'
import {stickAxis,skimAction,brakeAction,tuckAction} from './thumb.js'
import {resumeFlight,resumeNeighbours} from './relaunch.js'

const $=id=>document.getElementById(id)
const canvas=$('world')
const sites=freeSites.slice()
const departures=sites.map(site=>site.start)
const errors=window.flightErrors=[]
const splash=$('loading')
let recovering=false
let level=-1,stageLabel=''
function loading(label,fraction){
  const stage=$('loading'),n=Math.round(100*fraction)
  if(!stage||n<level||(n===level&&label===stageLabel)||errors.length)return
  level=n
  stageLabel=label
  stage.style.setProperty('--completion',fraction)
  $('loadStep').textContent=label
  $('loadPercent').textContent=n+'%'
  $('loadBar').setAttribute('aria-valuenow',n)
}
function fail(e){
  const text=e?.message||String(e)
  if(errors.length>4)return
  errors.push(text);console.error(e)
  const el=splash
  if(el){
    if(!el.isConnected)document.body.append(el)
    el.style.opacity=1
    el.classList.add('failed')
    if(recovering)return
    const message=el.querySelector('small')
    $('loadError').textContent=text
    const retry=recoveryURL(location.href,e)
    if(retry){
      recovering=true
      message.textContent='Graphics startup was interrupted. Retrying in compatibility mode…'
      setTimeout(()=>location.replace(retry),1500)
      return
    }
    message.textContent=compilerInterrupted(e)
      ?'The graphics driver stopped while preparing the scene. Please try again.'
      :text.split('\n')[0].slice(0,250)
    const again=$('loadRetry')
    again.hidden=false
    again.textContent=navigator.gpu?'Retry in compatibility mode':'Reload'
    again.onclick=()=>{
      const next=navigator.gpu?portableURL(location.href):location.href
      if(next===location.href)location.reload()
      else location.replace(next)
    }
  }
}
async function boot(){
 loading('Preparing flight',.01)
 const gpu=await graphics(canvas,fail)
 const {device}=gpu
 const boot={adapter:performance.now()}
 gpu.info.boot=boot
 window.test={gpu,errors}
 device.pushErrorScope('validation')
 prepareRenderer(gpu)
 let network=0,terrain=0,plates=0,received=0,total=0,materials
 let assembling=true
 const launchStats=$('loadBytes')
 function showProgress(){
   if(!assembling||errors.length)return
   const label=terrain<.55?'Raising the city':plates<.85?'Dressing the streets':'Lighting the valley'
   if(total)launchStats.textContent=(received/1e6).toFixed(1)+' / '+Math.ceil(total/1e6)+' MB'
   const fraction=total ? .02+.46*network+.11*terrain+.09*plates : .02+.37*terrain+.29*plates
   loading(label,fraction)
 }
 beginTransfer((bytes,size)=>{
   received=bytes;total=size;network=received/total
 })
 const clockId=typeof setInterval==='function'&&launchStats?setInterval(()=>{
   if(errors.length||!splash.isConnected||level===100){
     clearInterval(clockId)
     return
   }
   if(assembling)showProgress()
   else {
     const compiled=gpu.info.preparation?.pipelines.length||0
     launchStats.textContent=compiled?compiled+' graphics passes ready':'Preparing the first view'
   }
 },130):null
 showProgress()
 const pack=await geometry(gpu,n=>{terrain=n;showProgress()},library=>{
   materials=textures(gpu,library,n=>{plates=n;showProgress()})
   materials.then(()=>{boot.atlases=performance.now()},()=>{})
 })
 boot.geometry=performance.now()
 const maps=await materials
 assembling=false
 endTransfer()
 boot.transfer={received,total}
 boot.materials=performance.now()
 loading('Filling the canals',.69)
 const scene=instances(pack)
 const ground=heights()
 const city=buildIsland(scene,ground)
 const life=trade(scene,city,ground)
 const leaves=windfall(scene,city,ground,LIVE)
 const camera=new Camera()
 const eagle=raptor(pack.models.wings)
 const player=playerModels(scene)
 const flowers=favours(scene,city,eagle)
 const pilot=flight(city,ground,camera,eagle,{instinct:true})
 pilot.reset(...departures[0])
 const {state}=pilot
 state.firstDive=true
 const {p}=state
 const rift=rifts(state,(x,z)=>scene.modern.roof(x,z),(x,z)=>Math.max(ground.at(x,z,true),pack.valley.height(x,z)))
 const music=soundscape()
 const heroes=[]
 const overlay=inFlight(state,rift,heroes)
 if(import.meta.env.DEV)document.querySelector('#byline a:last-child').href='./CREDITS.md'
 const params=new URLSearchParams(location.search)
 const before=p.clone()
 let punch=0
 const silent=()=>music.update(state,paused||photo||document.hidden||!flying)
 window.addEventListener('pointerdown',music.unlock)
 window.addEventListener('keydown',music.unlock)
 const pad=flightPad(),labels=padHints()
 const trials=routeGuide(state,labels)
 const nav=navigation(scene,pilot,null,city,{departures,restart,trials})
 const hud=instruments()
 const lock=markSprig(camera)
 boot.city=performance.now()
 loading('Filling the canals',.76)
 const view=await renderer(gpu,scene,maps,camera,eagle,city,loading)
 boot.renderer=performance.now()
 loading('Opening the sky',.96)
 const debug=window.game={rift,life,leaves,gpu,scene,camera,city,eagle,pilot,p,view,ground,nav,info:gpu.info,ready:false}
 const future=arrival(async progress=>{
   const city=await view.loadModern(progress)
   for(const h of city.heroes)heroes.push({x:h.x,z:h.z,shortName:h.name.split(/,| \(/)[0]})
   boot.modern=performance.now()
 },text=>{
   $('cityProgress').textContent=text
   $('cityProgress').hidden=!text
 })
 const clock=focusClock()
 const look=glance(debug)
 function paint(dt,s=state,at=time,primary){
   scene.reset()
   if(!s.modern){
     life.update(at,dt,camera,s,false,primary)
     scene.damage(s,camera.position,dt)
     flowers(s,camera)
   }
   player(eagle,s.replay||s.modern?[]:scene.gates)
   if(!s.modern)leaves.update(at,dt,s)
   camera.fov+=punch
   view.render(at,dt,s)
   camera.fov-=punch
 }
 const replay=playback(debug,paint,nav.toast,practise)
const custom=sites.length
const coarse=matchMedia('(pointer:coarse)').matches
const book=flightGuide(nav,city,coarse,labels)
let waitingForLaunch=false,launchNotice=false
let guide=null,inspecting=false
let photo=false,last=0,time=0,counter=0,flying=false,paused=false,mode=0,scale=view.controls.quality
$('quality').textContent='Graphics · '+['Balanced','High','Ultra'][scale]
const keys=flightKeys()
const handling=$('handling')
const preference='eagle1519-flight'
const queryMode=new URLSearchParams(location.search).get('flight')
let initialMode=queryMode
if(!initialMode)try{initialMode=localStorage.getItem(preference)}catch{}
function selectFlight(realistic,save=false){
  state.realistic=realistic
  const launch=realistic?glideDeparture:sites[0].start
  if(departures[0]!==launch){
    departures[0]=launch
    if(!flying){
      pilot.reset(...launch)
      state.firstDive=true
    }
  }
  const name=realistic?'realistic':'arcade'
  document.documentElement.classList.toggle('realistic',realistic)
  for(const button of handling.children)
    button.setAttribute('aria-pressed',String(button.dataset.flight===name))
  if(!save)return
  try{localStorage.setItem(preference,name)}catch{}
  if(queryMode){
    const url=new URL(location.href)
    url.searchParams.set('flight',name)
    try{history.replaceState(history.state,'',url)}catch{}
  }
  if(flying&&!paused)nav.toast(realistic?'Realistic':'Arcade','Flight mode',1.4)
}
selectFlight(initialMode==='realistic')
for(const button of handling.children)button.onclick=()=>{
  selectFlight(button.dataset.flight==='realistic',true)
  button.blur()
}
// Distinct physical holds can outlive one another. Captures routinely
// send lostpointercapture after pointerup, sometimes after another press.
const holds=new Map(),grips=new Map()
function hold(k,id,on){
  const {ids,btn}=holds.get(k)
  if(on)ids.add(id)
  else if(!ids.delete(id))return
  btn.classList.toggle('pressed',ids.size>0)
}
const pointer={x:0,y:0,look:0,tilt:0,active:-1}
const controls={steer:0,vertical:0,soar:false,stoop:false,tuck:false,brake:false,plunge:false}
let launchPress=false
const down=(...codes)=>codes.some(k=>keys.has(k)||holds.get(k)?.ids.size||pad.down(k))
const lens=photoMode(canvas,camera,eagle,state,()=>{
  paint(0)
},active=>{
  clock.clear();look.release()
  photo=active;silent()
  clearControls()
  last=performance.now()
})
$('photoStart').onclick=()=>{pause(false);lens.enter()}
const steerKeys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyW','KeyS','KeyD','Space','ShiftLeft','ShiftRight','KeyQ','KeyE','KeyZ','KeyB','KeyF','KeyJ']
function clearStick(){
  pointer.x=pointer.y=pointer.look=pointer.tilt=0;pointer.active=-1
  $('stick').firstChild.style.transform=''
}
function clearControls(keepPad=false){
  if(!keepPad)pad.reset()
  keys.clear()
  grips.clear()
  for(const {btn,ids} of holds.values()){
    ids.clear()
    btn.classList.remove('pressed')
  }
  launchPress=false
  clearStick()
}
function practise(site){
  clearControls()
  sites[custom]=site
  departures[custom]=site.start
  activate(()=>nav.free(custom))
}
// Repeating a line also repeats the traffic and crowd clock. A first
// take-off keeps the boats moving smoothly from the opening view.
function restart(origin,course,place,plunge){
  future.cancel()
  rift.reset();punch=0;overlay.refresh()
  const site=course<0?sites[place]:null
  time=site?.at??3
  clock.restart(site?.pose?.focusRate);look.release()
  life.restart()
  life.update(time,0,camera,state,true)
  pilot.reset(...origin)
  state.firstDive=site?!site.glide:!!plunge
  const lesson=book.start(site?place:-1)
  launchNotice=!!site?.pose
  waitingForLaunch=!!(lesson||site?.pose)
  $('repeatFlight').hidden=!coarse||!waitingForLaunch
  if(site?.pose){
    resumeFlight(state,site,eagle,life.boats)
    pilot.update(0,time,{},true,mode)
  }else pilot.update(.016,time,{},false,mode)
  scene.reset()
  life.update(time,0,camera,state)
  if(site?.approach)resumeNeighbours(site,life)
  view.resetHistory()
  return site?.course
}
// An inherited downstroke can still be pending when the player
// restarts in replay. Only fresh input may release a paused departure.
function requestBeat(){
  waitingForLaunch=false
  pilot.beat()
}
function begin(){
  if(paused)return
  flying=true
  document.body.className=guide?'flying touring':'flying'
  $('fly').blur()
}
function takeOver(keepPad=false){
  if(!guide)return
  guide=null
  document.body.classList.remove('touring')
  clearControls(keepPad)
}
function tour(){
  if(guide){takeOver();if(paused)pause(false);return}
  if(!future.ready)return future.request(tour)
  pause(false)
  begin()
  mode=0
  nav.free(0)
  guide=showcase(state,camera,shift,scene.modern.roof)
  waitingForLaunch=false
  document.body.classList.add('touring')
  $('tour').blur()
}
$('tour').onclick=tour
function shift(id=-1){
  if(paused||photo||replay.active)return
  if(!future.ready)return future.request(()=>shift(id))
  $('notice').classList.remove('show')
  const y=p.y
  rift.shift(id)
  if(p.y!==y){
    eagle.root.position.y+=p.y-y
    camera.position.y+=p.y-y
  }
  view.resetHistory()
  music.rift()
  overlay.burst()
  if(id>=0){
    const [,,,,,past,present]=gates[id]
    nav.toast(state.modern?past+' 1519 → '+present+' 2026':present+' 2026 → '+past+' 1519','Portal '+rift.found.size+'/6',3)
  }
}
function jump(){
  $('eraSwitch').blur()
  if(!flying)begin()
  waitingForLaunch=false
  takeOver()
  shift()
}
$('eraSwitch').onclick=jump
$('previewEra').onclick=function preview(){
  if(flying)return
  if(!future.ready)return future.request(preview)
  shift()
  if(state.modern)pilot.reset(64,31,-65,Math.PI-.19,24)
  else pilot.reset(...departures[0])
}
$('audio').onclick=()=>command('KeyU')

function pause(open){
  if(open){future.cancel();replay.leave()}
  clock.clear();look.release()
  clearControls()
  paused=open;silent()
  $('pauseScreen').hidden=!open
  if(open){
    $('guideHeader').append(handling)
    nav.menu()
    hud.menu()
    book.menu()
    $('resume').textContent=flying?'Resume flight':'Take flight'
    if(labels.keys)book.highlightCurrent()
    else $('resume').focus({preventScroll:true})
  }else{
    if(handling.parentNode===$('guideHeader'))$('repeatFlight').before(handling)
    document.activeElement.blur()
    last=performance.now()
  }
}
function activate(action){
  takeOver();if(paused)pause(false)
  action();begin()
}
function full(){
  const doc=document.documentElement
  if(document.fullscreenElement)document.exitFullscreen()
  else if(doc.requestFullscreen)doc.requestFullscreen().catch(()=>nav.toast('Fullscreen unavailable'))
  else if(doc.webkitRequestFullscreen)doc.webkitRequestFullscreen()
  else nav.toast('Fullscreen unavailable')
}
function quality(){
  scale=(scale+1)%3
  $('quality').textContent='Graphics · '+['Balanced','High','Ultra'][scale]
  view.quality(scale)
}
$('fly').onclick=begin
$('windows').onclick=()=>activate(()=>nav.free(21))
$('openGuide').onclick=$('touchGuide').onclick=()=>pause(true)
$('recall').onclick=()=>replay.toggle(time)
$('expand').onclick=full
$('pause').onclick=$('mapButton').onclick=()=>pause(true)
$('resume').onclick=()=>{pause(false);begin()}
$('close').onclick=()=>pause(false)
$('quality').onclick=quality
document.querySelectorAll('[data-start]').forEach(b=>b.onclick=()=>activate(()=>nav.free(+b.dataset.start)))
$('repeatFlight').onclick=$('again').onclick=$('retry').onclick=()=>activate(nav.reset)
$('next').onclick=()=>activate(()=>nav.setCourse(trials.next))
document.querySelectorAll('[data-route]').forEach(b=>b.onclick=()=>activate(()=>nav.setCourse(+b.dataset.route)))
// Share one set of actions and keep holds on their physical device.
// Hardware polling never fabricates DOM key events.
function command(k,e){
  if(photo){e?.preventDefault();if(!e?.repeat||k.startsWith('Arrow'))lens.key(k);return}
  if(replay.active&&k!=='KeyL'){
    e?.preventDefault()
    if(!e?.repeat||k.startsWith('Arrow'))replay.key(k)
    return
  }
  if(e?.repeat&&(k==='Space'||steerKeys.includes(k))){e?.preventDefault();return}
  if(e?.repeat)return
  if(k==='Escape'||k==='KeyP'||k==='Tab'){
    e?.preventDefault();pause(!paused);return
  }
  if(k==='KeyL'){full();return}
  if(k==='KeyU'){
    const mute=music.toggle()
    $('audio').classList.toggle('off',mute)
    $('audio').setAttribute('aria-pressed',String(!mute))
    silent()
    return
  }
  if(k==='KeyM'){
    if(guide&&!paused)takeOver()
    selectFlight(!state.realistic,true)
    return
  }
  if(k==='KeyG'){tour();return}
  if(paused){
    if(k==='Select'){book.selectCurrent();return}
    if(k==='Quality'){quality();return}
    if(k==='KeyV'&&!e){$('photoStart').click();return}
    if(k.startsWith('Arrow')){e?.preventDefault();book.arrows(k)}
    if(/^Digit[0-9]$/.test(k)&&book.timed){
      e?.preventDefault()
      const at=trials.shortcut(Number(k.slice(-1)))
      if(at>=0)activate(()=>nav.setCourse(at))
    }
    return
  }
  if(k==='Windows'){$('windows').click();return}
  if(k==='KeyX'&&flying&&!guide){replay.toggle(time);return}
  if(guide&&(steerKeys.includes(k)||k==='KeyR'||k==='Enter'))takeOver(!e)
  if(k==='KeyV'){lens.enter();return}
  if(k==='KeyH')$('hud').classList.toggle('hidden')
  if(k==='KeyR'&&!e?.repeat){nav.reset();begin()}
  if(k==='Enter')waitingForLaunch=false
  if(k==='KeyN'&&!e?.repeat&&trials.run?.finish)activate(()=>nav.setCourse(trials.next))
  else if(k==='KeyN'&&!e?.repeat&&book.next>=0)activate(()=>nav.free(book.next))
  if(k==='KeyC'){
    mode=(mode+1)%3
    nav.toast(['Chase','Wide','Eagle view'][mode],'Camera',1.3)
  }
  if(k==='KeyT'){jump();return}
  if(steerKeys.includes(k)||k==='Enter'){
    e?.preventDefault()
    if(!flying){begin();launchPress=k==='Space'}
    if(e)keys.add(k,e.timeStamp)
    if(k==='Space'&&!launchPress)requestBeat()
  }
}
function useKeys(){
  pad.release()
  if(labels.show(false))book.inputDevice()
}
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return
  useKeys()
  command(e.code,e)
})
window.addEventListener('pointerdown',useKeys,true)
let pollPads=!!navigator.getGamepads
function poll(now){
  if(!pollPads)return
  let pads
  try{pads=navigator.getGamepads()}catch{
    // Some embedded pages deny the Gamepad API. The other controls
    // remain available even if the browser revoked it during a hold.
    pollPads=false
  }
  const mode=photo?'photo':replay.active?'replay':paused?'menu':flying?'fly':'home'
  pad.step(now,pads,mode)
  if(labels.show(pad.active))book.inputDevice()
  if(pad.dropped){
    if(mode==='fly'&&!guide)pause(true)
    return
  }
  if(pad.code)command(pad.code)
  else if(guide&&pad.start)takeOver(true)
}
window.addEventListener('keyup',e=>{keys.delete(e.code,e.timeStamp);if(e.code==='Space')launchPress=false})
window.addEventListener('pagehide',nav.saveSkim)
window.addEventListener('blur',()=>{clearControls();if(flying&&!photo)pause(true)})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&flying&&!photo)pause(true)
})
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{
  if(paused||photo||pointer.active!==-1)return
  if(replay.active){replay.down(e);return}
  if(e.button===2){jump();return}
  if(!flying)begin()
  if(guide)takeOver()
  pointer.active=e.pointerId;pointer.orbit=e.button===1
  pointer.ox=e.clientX;pointer.oy=e.clientY
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
  if(replay.active){replay.move(e);return}
  if(e.pointerId!==pointer.active)return
  const x=e.clientX-pointer.ox,y=e.clientY-pointer.oy
  if(pointer.orbit){
    pointer.look=clamp(-x/innerWidth*6,-Math.PI,Math.PI)
    pointer.tilt=clamp(-y/innerHeight*3,-1.2,1.3)
  }else{
    const touch=e.pointerType==='touch'
    pointer.x=touch?stickAxis(x/61,y/61):clamp(x/116,-1,1)
    pointer.y=touch?stickAxis(y/61,x/61):clamp(y/116,-1,1)
    $('stick').firstChild.style.transform='translate('+(29*pointer.x)+'px,'+(29*pointer.y)+'px)'
  }
}
canvas.onpointercancel=canvas.onlostpointercapture=e=>{replay.up(e);if(pointer.active===e.pointerId)clearStick()}
canvas.onpointerup=e=>{
  if(waitingForLaunch&&pointer.active===e.pointerId&&!pointer.orbit&&!pointer.x&&!pointer.y)waitingForLaunch=false
  canvas.onpointercancel(e)
}
for(const [id,k] of [['diveBtn','ShiftLeft'],['flapBtn','Space'],['brakeBtn','KeyQ'],['plungeBtn','KeyF'],
  ['snatchBtn','KeyJ'],['focusBtn','KeyZ'],['tuckBtn','KeyE'],['lookBtn','KeyB']]){
  const btn=$(id),ids=new Set()
  const slide=k==='ShiftLeft'||k==='KeyQ'||k==='KeyE'
  holds.set(k,{btn,ids})
  btn.onpointerdown=e=>{
    if(paused||photo||replay.active||ids.has(e.pointerId))return
    e.preventDefault()
    if(guide)takeOver()
    if(!flying)begin()
    btn.setPointerCapture(e.pointerId)
    hold(k,e.pointerId,true)
    if(slide&&e.pointerType==='touch')grips.set(e.pointerId,{x:e.clientX,y:e.clientY,action:''})
    if(k==='Space')requestBeat()
  }
  if(slide)btn.onpointermove=e=>{
    const id=e.pointerId,grip=grips.get(id)
    if(!grip)return
    const right=e.clientX-grip.x,drop=e.clientY-grip.y
    const next=k==='KeyQ'?brakeAction(right,drop,grip.action):
      k==='KeyE'?tuckAction(right,drop,grip.action):skimAction(right,-drop,grip.action)
    if(next===grip.action)return
    if(grip.action)hold(grip.action,id,false)
    if(next==='Space'&&!down('Space'))requestBeat()
    if(next)hold(next,id,true)
    grip.action=next
  }
  btn.onpointerup=btn.onpointercancel=btn.onlostpointercapture=e=>{
    const grip=slide&&grips.get(e.pointerId)
    if(grip){
      if(grip.action)hold(grip.action,e.pointerId,false)
      grips.delete(e.pointerId)
    }
    hold(k,e.pointerId,false)
  }
}
function inputs(wall,now){
  keys.sample(wall,now,performance.now())
  controls.banks=pointer.x||pad.steer||waitingForLaunch?null:keys.banks
  controls.steer=clamp(keys.steer+pointer.x+pad.steer,-1,1)
  controls.vertical=clamp(keys.vertical+pointer.y+pad.vertical,-1,1)
  controls.soar=down('Space')&&(!launchPress||state.elapsed>.24);controls.stoop=down('ShiftLeft','ShiftRight')
  controls.tuck=down('KeyE')
  controls.plunge=down('KeyF')
  controls.focus=down('KeyZ')
  controls.focusEdges=waitingForLaunch||holds.get('KeyZ')?.ids.size||pad.down('KeyZ')?null:keys.focusEdges
  controls.snatch=down('KeyJ')
  controls.brake=down('KeyQ')
  controls.look=pointer.look||pad.look
  controls.tilt=pointer.tilt||pad.tilt
  controls.labels=labels.keys
}
if(new URLSearchParams(location.search).has('review')){
  debug.replay=replay
  debug.lab=survey(debug,t=>time=t,paint,f=>inspecting=f)
}
const intervals=debug.intervals=[]

function frame(now){
  requestAnimationFrame(frame)
  const delta=now-last
  const wall=frameDelta(delta)
  last=now
  if(inspecting||document.hidden)return
  if(document.hasFocus())poll(now)
  if(paused)return
  if(photo){lens.frame();return}
  if(replay.active){
    keys.releaseTaps()
    replay.frame(wall)
    // When the last shot ends, submit the first live frame on this tick.
    if(replay.active)return
  }
  const manual=flying&&!guide
  inputs(wall,now)
  if(waitingForLaunch&&(controls.steer||controls.vertical||controls.stoop||
      controls.plunge||controls.snatch||controls.tuck||controls.brake||controls.soar))waitingForLaunch=false
  const ready=manual&&(waitingForLaunch||waiting(trials.run,state,controls))
  const dilation=rift.tick(Math.max(0,delta*.001))
  const dt=(ready?0:manual?clock.step(wall,controls,state):clock.tick(wall,false))*dilation
  punch=state.pulse*12*Math.sin(Math.PI*(1-state.pulse))
  time+=dt
  if(intervals.length>=600)intervals.shift()
  intervals.push(delta)
  before.copy(p)
  const directed=guide
  if(directed){
    const active=guide.frame(Math.min(.25,Math.max(0,delta*.001)))
    pilot.show(dt,time)
    guide.aim()
    if(!active){takeOver();nav.toast('Vuelo libre','Lago de Texcoco')}
  }
  if(!flying){
    controls.look=.074*Math.sin(time*.26)+.022
    controls.tilt=.014*Math.sin(time*.49)
  }
  if(!directed&&!waitingForLaunch)pilot.update(dt,time,controls,flying&&!ready,mode,rift)
  if(manual&&!ready){
    const id=rift.check(before)
    if(id>=0)shift(id)
  }
  overlay.refresh()
  silent()
  state.focusRate=clock.speed
  state.raceTime=state.elapsed+clock.delay
  const correction=Math.abs(controls.steer)>.14||controls.brake||controls.soar||controls.plunge||controls.vertical>.22
  const primary=look.apply(state,dt,manual&&!ready&&down('KeyB'),correction)
  nav.update(time,flying&&!guide&&!waitingForLaunch&&!state.modern)
  if(launchNotice){
    if(waitingForLaunch){
      const retry=labels.keys?'D-pad left to retry':coarse?'↻ to retry':'R to retry'
      nav.toast(labels.keys?'Steer or click the left stick to glide':coarse?'Tap to glide or steer':'Steer or press Enter to glide',(trials.active?'Race':'Practice')+' · '+retry,.61)
    }
    launchNotice=false
  }
  hud.update(state,flying&&!guide,clock.speed,look.mode,controls,trials.run)
  book.update(state,controls,manual,ready,look.mode)
  paint(dt,state,time,primary)
  lock(state,manual&&!ready&&!look.mode,controls)
  look.restore()
  if(flying&&!guide)replay.capture(state,time)
  debug.status={tour:guide?.time,time,mode,flying,paused,photo,guide:!!guide,focus:clock.speed,glance:look.mode}
  if(++counter===2&&!debug.ready&&!errors.length){
    debug.ready=true
    boot.ready=performance.now()
    if(clockId)clearInterval(clockId)
    loading('Ready to fly',1)
    $('loading').style.opacity=0
    if(params.get('hud')==='0')$('hud').classList.add('hidden')
    future.start()
    if(params.get('guided')==='1')tour()
    setTimeout(()=>{if(!errors.length)$('loading')?.remove()},850)
  }
  debug.fps=debug.fps?debug.fps*.95+.05/Math.max(wall,.004):60
}
pilot.update(.016,0,controls,false,0)
// The first playable frame only depends on the starting era.
paint(0)
const bad=await device.popErrorScope()
if(bad)throw Error(bad.message)
await device.queue.onSubmittedWorkDone()
if(gpu.info.display==='buffer'){
  if(clockId)clearInterval(clockId)
  debug.lab.halt()
  await future.start()
  debug.ready=true
  $('loading').remove()
}
last=performance.now()
requestAnimationFrame(frame)
}
boot().catch(fail)
