// Local wall response. These are the renderer’s normal physical flake and
// sunlit volume records. No camera-space cues, hit tests or extra draws.
import {random} from './math.js'
const {min,max,hypot,abs,sin,cos}=Math
export function chipLoad(e){
  if(!e?.fixed||e.submerged||e.y<.1||e.wet&&e.y<.613||abs(e.ny)>.47||!(e.force>.05))return 0
  if(!['wall','stone','wood','post','trestle','rail','bridge','trunk'].includes(e.surface))return 0
  if(e.kind==='scuff')return e.kick||e.push||abs(e.force-.78)<.001?2:1
  if(e.kind==='strike'&&e.closing>1.4)return e.grade==='hard'||e.closing>=10.75?3:4
  if(e.kind==='wing'&&e.closing>.74)return 5
  return 0
}
export function trailLink(a,b){
  if(a?.kind!=='scuff'||b?.kind!=='scuff'||chipLoad(a)!==1||!b.fixed||
    b.at<=a.at||b.at-a.at>.146||a.nx*b.nx+a.nz*b.nz<.988||a.side!==b.side)return false
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
  const d=hypot(x,y,z)
  // Two shopfronts may be in exactly the same plane with an open
  // doorway in between. A short time interval alone cannot join them.
  if(a.ahead!=null&&b.behind!=null&&
    x*a.tx+z*a.tz>a.ahead+b.behind+.012)return false
  return d>.028&&d<3.86&&abs(a.nx*x+a.nz*z)<.105&&
    x*a.vx+z*a.vz>.62*hypot(a.vx,a.vz)*d
}
// Reconstruct backwards between *measured* successive wrist positions.
// Each grain has a distinct birth time so the ribbon carries momentum
// even under a slow-motion replay. Never seed across a change of face.
export function spall(dst,start,slots,offset,e,at,prev){
  const kind=chipLoad(e)
  if(!kind)return 0
  const norm=hypot(e.nx,e.nz)
  if(!(norm>.78&&norm<1.23)||!Number.isFinite(e.vx+e.vy+e.vz+e.x+e.y+e.z+at))return 0
  const nx=e.nx/norm,nz=e.nz/norm
  const kick=kind===2,hard=kind===3,wing=kind===5
  const wood=e.surface!=='wall'&&e.surface!=='stone'
  const along=nz*e.vx-nx*e.vz
  const speed=abs(along)
  const tangent=along<0?-1:1
  const tx=nz*tangent,tz=-nx*tangent
  const link=kind<=2&&trailLink(prev,e)
  const run=link?hypot(e.x-prev.x,e.z-prev.z):0
  const r=random(211807+(e.id||0)*4831)
  const load=hard?min(1.2,.55+e.closing*.033):kick?.91:wing?.17:min(.8,.17+e.force*.65)
  const chips=hard?49:kick?26:wing?3:Math.round(7+run*6+load*8)
  const powder=hard?9:kick?3:wing?0:run>1.1?2:1
  const n=min(slots,chips+powder)
  for(let j=0;j<n;j++){
    const k=start+((offset+j)%slots)*12,fine=j>=chips
    const a=6.283185*r(),c=cos(a),s=sin(a)
    const peak=hard||kick&&j<12
    const t=link&&!peak?(fine?(j-chips+.38)/powder:r()):0
    const dist=peak?.014+(hard?.172:.102)*r():.008+.044*r()
    const bloom=hard?.84:kick?.53:.27
    const dir=load*(.764+4.49*r())*c
    // Chunks carry the normal impulse back toward the free shoulder.
    // Fines peel later, blown more slowly along the wall.
    const out=.26+load*(.52+4.93*r()**2)+(hard?(fine?1.28:min(5,.26*e.closing))*(.37+.83*r()):0)
    const stream=(fine?.069:.095+.36*r()**2)*min(speed,34)+dir*(hard?1.45:1)
    const up=.092+e.vy*.15+s*(.68+3.78*load)*r()+bloom*r()
    const bias=.015+.044*r()
    dst[k]=e.x+(link?(prev.x-e.x)*t:0)+nx*bias+tx*c*dist
    dst[k+1]=e.y+(link?(prev.y-e.y)*t:0)+s*dist-(fine?.036:0)
    dst[k+2]=e.z+(link?(prev.z-e.z)*t:0)+nz*bias+tz*c*dist
    dst[k+3]=at-(link?(e.at-prev.at)*t:0)+(peak?.049:.016)*r()**3
    dst[k+4]=tx*stream+nx*out
    dst[k+5]=fine?max(.13,up*.5):up
    dst[k+6]=tz*stream+nz*out
    dst[k+7]=fine?.24+.15*load+r()*.14:.36+.25*load+.27*r()
    dst[k+8]=fine?(hard?.072:0)+.056+load*(.057+.076*r()):(.005+.008*load+(.011+load*.031)*r()**3)*(wood?1.88:hard?.91+.221*r():1)
    dst[k+9]=fine?(wood?.66:hard?1.62:1)*(.125+load*(.162+.265*r())):.77+.23*r()
    dst[k+10]=r()
    dst[k+11]=fine?6:wood?5:9
  }
  return n
}
// Low-pressure wake over a sill. Only loose ambient fines lift. There
// is no scratch, collision, score or kick if the hand missed the wall.
export function eddy(dst,start,slots,offset,state,at,dt){
  const q=state?.wallAim,p=state?.p
  if(!q||!p||state.wall||q.wet||state.replay||state.lastPush&&state.elapsed-state.lastPush.at<.18||
    q.solid?.kind!=='wall'||!(q.skin>.68&&q.skin<1.39&&q.first<=0&&q.end>.12)||
    !(p.y>q.solid.lo&&p.y<q.solid.hi)||!(dt>0&&dt<.12))return 0
  const tick=Math.floor(state.elapsed*19)
  if(tick===Math.floor((state.elapsed-dt)*19))return 0
  const adv=state.vx*q.tx+state.vz*q.tz
  if(!(adv>11&&adv<55)||!Number.isFinite(p.x+p.y+p.z+q.nx+q.nz))return 0
  const r=random(935813+tick*173)
  const n=min(3,slots)
  for(let i=0;i<n;i++){
    const k=start+((offset+i)%slots)*12
    const gap=q.skin-.039-.09*r()
    dst[k]=p.x-q.nx*gap
    dst[k+1]=p.y-.18+r()*.25
    dst[k+2]=p.z-q.nz*gap
    dst[k+3]=at
    dst[k+4]=q.tx*adv*.106+q.nx*.78
    dst[k+5]=r()*.76
    dst[k+6]=q.tz*adv*.106+q.nz*.78
    dst[k+7]=.28
    dst[k+8]=.004+.006*r()
    dst[k+9]=.47
    dst[k+10]=r()
    dst[k+11]=9
  }
  return n
}
