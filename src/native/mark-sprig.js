// A single projected point, after the same city and camera update used by
// the player. No offscreen pointers or see-through marks behind a wall.
import {sprig} from './sprigs.js'
import {smooth} from './math.js'
const {abs,min,max,round}=Math
export function projected(m,p,out={}){
  const {x,y,z}=p
  const w=x*m[3]+y*m[7]+z*m[11]+m[15]
  if(!(w>.27))return
  const u=(x*m[0]+y*m[4]+z*m[8]+m[12])/w
  const v=(x*m[1]+y*m[5]+z*m[9]+m[13])/w
  if(abs(u)>.96||abs(v)>.89)return
  out.u=50+50*u;out.v=50-50*v;out.depth=w
  return out
}
export function markSprig(camera){
  const mark=document.createElement('div'),status=document.createElement('div')
  mark.id='marigold'
  mark.innerHTML='<div><i></i><i></i><i></i><i></i></div><span></span>'
  status.id='reachRead'
  status.setAttribute('role','status')
  document.getElementById('hud').append(mark,status)
  mark.hidden=status.hidden=true
  const label=mark.lastElementChild
  const f={},clip={}
  const touch=matchMedia('(pointer:coarse)').matches
  return (s,on,input)=>{
    const q=s.target??s.prospect
    const locked=!!s.target
    const p=on&&q&&sprig(q.owner,q.boat,f)
    const place=p&&projected(camera.matrix,p,clip)
    const cue=on&&input.snatch&&!q&&!s.carry&&s.elapsed-(s.lastSnatch?.at??-9)>.78
    status.hidden=!cue
    if(cue){
      const hint=s.swoopSpent?'Release to try again':'Aim at a flower bundle'
      if(status.textContent!==hint)status.textContent=hint
    }
    mark.hidden=!place
    if(!place)return
    const {u,v,depth}=place
    // Expand the brackets with perspective, fading in the last hand
    // span so the claws, petals and the actual transfer remain visible.
    const size=locked?max(23,min(109,.41*camera.projection[5]*innerHeight/depth)):18
    const alpha=locked?smooth(.012,.173,q.eta):.79
    mark.classList.toggle('closing',locked)
    mark.style.transform='translate3d('+u+'vw,'+v+'vh,0)'
    mark.style.setProperty('--diameter',size.toFixed(1)+'px')
    mark.style.opacity=String(alpha)
    const value=locked?(q.boat?'Boat':'Carrier')+'  ·  '+max(1,round(q.range))+' m':input?.labels?'RB  ·  Snatch':touch?'Hold snatch':'J  ·  Snatch'
    if(label.textContent!==value)label.textContent=value
  }
}
