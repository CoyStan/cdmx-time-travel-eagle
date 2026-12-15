import {V3,Spherical} from './native/math.js'
import {clamp} from './flight.js'

export function photoMode(canvas,camera,eagle,state,paint,onToggle){
  const hud=document.getElementById('hud')
  const panel=document.getElementById('photo')
  const show=document.getElementById('photoBird')
  const target=new V3()
  const offset=new V3()
  const spherical=new Spherical()
  let panorama=false,old,drag=null,invalid=false
  function enter(){
    old={visible:eagle.root.visible,eye:camera.position.clone(),q:camera.rotation.clone(),fov:camera.fov,hidden:hud.classList.contains('hidden')}
    panorama=!old.visible
    target.copy(eagle.root.position)
    if(panorama){
      camera.getWorldDirection(offset)
      offset.negate().multiplyScalar(3.7)
    }else offset.subVectors(camera.position,target)
    spherical.setFromVector3(offset)
    hud.classList.add('hidden')
    panel.hidden=false
    document.getElementById('photoBar').style.opacity=''
    onToggle(true)
    invalid=true
  }
  function exit(){
    panel.hidden=true
    hud.classList.toggle('hidden',old.hidden)
    camera.position.copy(old.eye)
    camera.rotation.copy(old.q)
    camera.fov=old.fov;camera.updateProjectionMatrix()
    eagle.root.visible=old.visible
    drag=null;old=null
    onToggle(false)
  }
  function frame(){
    if(!invalid)return
    invalid=false
    show.textContent=panorama?'Show eagle':'Hide eagle'
    eagle.root.visible=!panorama
    if(panorama){
      camera.position.copy(state.p)
      camera.lookAt(offset.setFromSpherical(spherical).negate().add(state.p))
    }else{
      camera.position.setFromSpherical(spherical).add(target)
      camera.position.y=Math.max(.11,camera.position.y)
      camera.lookAt(target)
    }
    camera.updateProjectionMatrix()
    paint()
  }
  function zoom(change){
    if(panorama)camera.fov=clamp(camera.fov*Math.exp(change),16,94)
    else spherical.radius=clamp(spherical.radius*Math.exp(change),1.16,34)
    invalid=true
  }
  canvas.addEventListener('wheel',event=>{
    if(!old)return
    event.preventDefault()
    zoom(event.deltaY*.0028)
  },{passive:false})
  canvas.addEventListener('pointerdown',e=>{
    if(!old)return
    canvas.setPointerCapture(e.pointerId)
    drag=[e.clientX,e.clientY]
  })
  canvas.addEventListener('pointermove',e=>{
    if(!old||!drag)return
    spherical.theta-=(e.clientX-drag[0])*.0056
    spherical.phi=clamp(spherical.phi-(e.clientY-drag[1])*.0056,.03,Math.PI-.03)
    drag=[e.clientX,e.clientY];invalid=true
  })
  for(const ev of ['pointercancel','lostpointercapture','pointerup'])canvas.addEventListener(ev,()=>drag=null)
  window.addEventListener('resize',()=>invalid=true)
  show.onclick=()=>{panorama=!panorama;camera.fov=old.fov;invalid=true}
  document.getElementById('photoExit').onclick=exit
  document.getElementById('photoSave').onclick=()=>{
    paint()
    canvas.toBlob(blob=>{
      if(!blob)return
      const url=URL.createObjectURL(blob),a=document.createElement('a')
      a.href=url;a.download='Tenochtitlan-'+Date.now()+'.png';a.click()
      setTimeout(()=>URL.revokeObjectURL(url),6000)
    })
  }
  return {enter,frame,key(k){
    if(['KeyV','Escape','Tab'].includes(k))exit()
    if(k==='KeyC')show.click()
    if(k==='KeyH'){
      const style=document.getElementById('photoBar').style
      style.opacity=style.opacity==='0'?'1':'0'
    }
    if(k==='Equal'||k==='Minus')zoom(k==='Minus'?.13:-.13)
    if(k==='ArrowRight'||k==='ArrowLeft')spherical.theta+=k==='ArrowRight'?-.13:.13
    if(k==='ArrowUp'||k==='ArrowDown')spherical.phi=clamp(spherical.phi+(k==='ArrowUp'?.12:-.12),.03,Math.PI-.03)
    invalid=true
  }}
}
