import {webglGates} from './webgl-gates.js'
import * as T from 'three'
import {atmosphere} from './atmosphere.js'
import {createCity} from './city.js'
import {shrines} from './shrines.js'
import {homes} from './homes.js'
import {groves} from './groves.js'
import {createPrecinct} from './precinct.js'
import {createLife} from './life.js'
import {createEagle} from './eagle.js'
import {film} from './finish.js'
import {assistedFlight as flight,heights,clamp} from './flight.js'
import {effects} from './effects.js'
import {createAudio} from './audio.js'
import {photoMode} from './photo.js'
import {navigation} from './navigation.js'
import {director,launch} from './tour.js'

const $=id=>document.getElementById(id)
const canvas=$('world')
const renderer = new T.WebGLRenderer({canvas,powerPreference:'high-performance'})
const scene=new T.Scene(),camera=new T.PerspectiveCamera(52,1,.12,9700)
const surface=atmosphere(scene,renderer)
const ground=heights()
const city=createCity(scene,ground.add)
shrines(scene,city,ground.add)
const updateHomes=homes(scene,city.houses,ground.add,city)
const wind=groves(scene,city)
const temple=createPrecinct(scene,ground.add)
const life=createLife(scene,city)
const eagle=createEagle()
scene.add(eagle.root)
const view=film(renderer,scene,camera)
const pilot=flight(city,ground,camera,eagle)
pilot.reset(...launch)
const {state}=pilot
const {p}=state
const fx=effects(scene,city)
const audio=createAudio()
const debug=window.game={scene,renderer,p,camera,view,city,pilot,ground}
scene.gates=webglGates(scene)
const nav=navigation(scene,pilot,audio,city)
let guide=null
let photo=false,last=0,time=0,counter=0,flying=false,paused=false,muted=false,mode=0,scale=1
const keys=new Set()
const pointer={x:0,y:0,look:0,tilt:0,active:-1}
const controls={steer:0,vertical:0,soar:false,stoop:false,brake:false}
const down=(...codes)=>codes.some(k=>keys.has(k))
const sound=()=>audio.mute(muted||paused||photo||document.hidden)
const lens=photoMode(canvas,camera,eagle,state,()=>{
  city.update(p)
  wind(time,camera.position)
  updateHomes(time,camera.position)
  life(time,camera.position,p,camera)
  temple(time,camera.position)
  view.render(0)
},active=>{
  photo=active
  keys.clear()
  clearStick()
  sound()
  last=performance.now()
})
$('photoStart').onclick=()=>{pause(false);lens.enter()}
const steerKeys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyW','KeyS','KeyD','Space','ShiftLeft','ShiftRight','KeyQ']
function clearStick(){
  pointer.x=pointer.y=pointer.look=pointer.tilt=0;pointer.active=-1
  $('stick').firstChild.style.transform=''
}
function begin(){
  if(paused)return
  audio.enable();sound()
  flying=true
  document.body.className=guide?'flying touring':'flying'
  $('fly').blur()
}
function takeOver(){
  if(!guide)return
  guide=null
  document.body.classList.remove('touring')
  keys.clear();clearStick()
}
function tour(){
  if(guide){takeOver();return}
  pause(false)
  begin()
  mode=0
  nav.free(0)
  guide=director()
  document.body.classList.add('touring')
  $('tour').blur()
}
$('tour').onclick=tour
function pause(open){
  keys.clear();clearStick()
  paused=open
  $('pauseScreen').hidden=!open
  if(open){
    nav.menu()
    $('resume').textContent=flying?'Resume flight':'Take flight'
    $('resume').focus({preventScroll:true})
  }else{
    document.activeElement.blur()
    last=performance.now()
  }
  sound()
}
function activate(action){
  takeOver();pause(false);action();begin()
}
function mute(){
  muted=!muted
  $('sound').firstChild.firstChild.setAttribute('href',muted?'#muted':'#speaker')
  $('sound').title=muted?'Enable sound (M)':'Mute (M)'
  $('sound').setAttribute('aria-label',muted?'Enable sound':'Mute')
  sound()
  if(!muted&&flying)audio.enable()
}
function full(){
  const doc=document.documentElement
  if(document.fullscreenElement)document.exitFullscreen()
  else if(doc.requestFullscreen)doc.requestFullscreen().catch(()=>nav.toast('Fullscreen unavailable'))
  else if(doc.webkitRequestFullscreen)doc.webkitRequestFullscreen()
  else nav.toast('Fullscreen unavailable')
}
function graphics(){
  scale=(scale+1)%3
  $('quality').textContent='Graphics · '+['Balanced','High','Ultra'][scale]
  view.quality([.96,1.5,2][scale])
}
$('fly').onclick=begin
$('sound').onclick=mute
$('expand').onclick=full
$('pause').onclick=$('mapButton').onclick=()=>pause(true)
$('resume').onclick=()=>{pause(false);begin()}
$('close').onclick=()=>pause(false)
$('quality').onclick=graphics
document.querySelectorAll('[data-start]').forEach(b=>b.onclick=()=>activate(()=>nav.free(+b.dataset.start)))
document.querySelectorAll('[data-route]').forEach(b=>b.onclick=()=>activate(()=>nav.setCourse(+b.dataset.route)))
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return
  const k=e.code
  if(photo){e.preventDefault();if(!e.repeat||k.startsWith('Arrow'))lens.key(k);return}
  if(e.repeat&&(k==='Space'||steerKeys.includes(k))){e.preventDefault();return}
  if(e.repeat)return
  if(k==='Escape'||k==='KeyP'||k==='Tab'){
    e.preventDefault();pause(!paused);return
  }
  if(k==='KeyM'){mute();return}
  if(k==='KeyF'){full();return}
  if(k==='KeyG'){tour();return}
  if(paused)return
  if(guide&&(steerKeys.includes(k)||k==='KeyR'||k==='KeyH'||k==='Enter'))takeOver()
  if(k==='KeyV'){lens.enter();return}
  if(k==='KeyH')$('hud').classList.toggle('hidden')
  if(k==='KeyR'){nav.reset();begin()}
  if(k==='KeyC'){
    mode=(mode+1)%3
    nav.toast(['Chase','Wide','Eagle view'][mode],'Camera',1.3)
  }
  if(k==='KeyT'){activate(()=>nav.setCourse(0))}
  if(steerKeys.includes(k)||k==='Enter'){
    e.preventDefault()
    if(!flying){begin();if(k==='Space')return}
    keys.add(k)
    if(k==='Space')pilot.beat()
  }
})
window.addEventListener('keyup',e=>keys.delete(e.code))
window.addEventListener('blur',()=>{keys.clear();clearStick();if(flying&&!photo)pause(true)})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&flying&&!photo)pause(true)
  sound()
})
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{
  if(paused||photo||pointer.active!==-1)return
  if(!flying)begin()
  if(guide)takeOver()
  pointer.active=e.pointerId;pointer.orbit=e.button===2
  pointer.ox=e.clientX;pointer.oy=e.clientY
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
  if(e.pointerId!==pointer.active)return
  const x=e.clientX-pointer.ox,y=e.clientY-pointer.oy
  if(pointer.orbit){
    pointer.look=clamp(-x/innerWidth*6,-Math.PI,Math.PI)
    pointer.tilt=clamp(-y/innerHeight*3,-1.2,1.3)
  }else{
    const d=e.pointerType==='touch'?61:116
    pointer.x=clamp(x/d,-1,1);pointer.y=clamp(-y/d,-1,1)
    $('stick').firstChild.style.transform='translate('+(29*pointer.x)+'px,'+(-29*pointer.y)+'px)'
  }
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(pointer.active===e.pointerId)clearStick()}
for(const [id,k] of [['diveBtn','ShiftLeft'],['flapBtn','Space']]){
  const btn=$(id)
  btn.onpointerdown=e=>{btn.setPointerCapture(e.pointerId);keys.add(k);if(k==='Space')pilot.beat()}
  btn.onpointerup=btn.onpointercancel=btn.onlostpointercapture=()=>keys.delete(k)
}
function inputs(){
  controls.steer=clamp(Number(down('KeyD','ArrowRight'))-Number(down('KeyA','ArrowLeft'))+pointer.x,-1,1)
  controls.vertical=clamp(Number(down('KeyW','ArrowUp'))-Number(down('KeyS','ArrowDown'))+pointer.y,-1,1)
  controls.soar=down('Space');controls.stoop=down('ShiftLeft','ShiftRight')
  controls.brake=down('KeyQ');controls.look=pointer.look;controls.tilt=pointer.tilt
}
renderer.info.autoReset=false

function frame(now){
  requestAnimationFrame(frame)
  const dt=Math.min(.058,Math.max(0,(now-last)/1000))
  last=now
  if(document.hidden||paused)return
  if(photo){lens.frame();return}
  time+=dt
  renderer.info.reset()
  inputs()
  if(guide&&!guide(state,controls)){
    takeOver()
    nav.toast('Free flight','Take the controls')
  }
  if(!flying){
    controls.look=.074*Math.sin(time*.26)+.022
    controls.tilt=.014*Math.sin(time*.49)
  }
  pilot.update(dt,time,controls,flying,mode)
  city.update(p)
  surface(time,camera)
  wind(time,camera.position)
  updateHomes(time,camera.position)
  life(time,camera.position,p,camera)
  temple(time,camera.position)
  fx(time,dt,state)
  nav.update(time,flying&&!guide)
  if(flying)audio.update(dt,state)
  view.render(state.speed)
  if(++counter===2){
    $('loading').style.opacity=0
    setTimeout(()=>$('loading').remove(),850)
  }
  debug.fps=debug.fps?debug.fps*.95+.05/Math.max(dt,.004):60
}
requestAnimationFrame(frame)
