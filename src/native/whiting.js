// An impulse raises a short trail of fines. Each pocket carries mass,
// slip direction and age. Reconstruct from the real contact log, so a
// replay or a cut gives the same trail without snapshots or a time step.
import {chipLoad,trailLink} from './spall.js'
import {random,smooth} from './math.js'
const {sin,cos,min,max,exp,hypot,abs,sqrt}=Math
export const cloudLimit=112
export const cloudRecords=2*cloudLimit
const clamp=(v,lo,hi)=>max(lo,min(hi,v))
// There are two Particle records per moving ellipsoid. Its material
// coordinates stretch along the shear. Save the support plane for the
// fragment's ray clip, including shots parallel to the scored face.
export function deposits(dst,state,rooms){
  const events=state?.moments
  const now=state?.elapsed
  if(!events?.length||!Number.isFinite(now))return 0
  const limit=min(cloudLimit,Math.floor(dst.length/24))
  let n=0
  for(let j=events.length-1;j>=0&&n<limit;j--){
    const e=events[j]
    if(!e)continue
    const age=now-e.at
    if(!(age>=0&&age<1.55))continue
    const sash=e.kind==='shutter'
    const kind=sash?6:chipLoad(e)
    if(!kind||!Number.isFinite(e.x+e.y+e.z+e.force))continue
    const hard=kind===3,kick=kind===2,trail=kind===1,brush=kind===5
    const dry=e.surface==='street'||e.surface==='wall'||e.surface==='stone'
    const r=random(314051+3119*(e.id||0)+199*kind)
    let nx,nz,dx,dz,along,fu,low,hi,left,right,glass=false,screen=false
    if(sash){
      if(!(e.force>=7.25)||!Number.isFinite(e.closing))continue
      const room=rooms?.find(q=>q.id===e.room)
      if(!room)continue
      glass=room.screenStyle==='glazing'
      screen=room.screenStyle==='partition'
      const slot=e.side>0?room.front:room.back
      if(!slot)continue
      const c=room.c??cos(room.face),s=room.s??sin(room.face)
      const sign=e.closing<0?-1:1
      nx=sign*s;nz=sign*c;dx=c;dz=-s
      const u=e.u||0
      low=room.y+slot.sill+.026-e.y;hi=room.y+slot.head-.026-e.y
      left=-.5*slot.width+.046-u;right=.5*slot.width-.046-u
      if(!(left<right&&low<hi&&Number.isFinite(c+s+left+right+low+hi)))continue
      along=clamp(e.across||0,-24,24)
      fu=clamp(e.up||0,-9,9)
    }else{
      const len=hypot(e.nx,e.nz)
      if(!(len>.78&&len<1.23)||!Number.isFinite(e.vx+e.vy+e.vz))continue
      nx=e.nx/len;nz=e.nz/len;dx=nz;dz=-nx
      along=e.vx*dx+e.vz*dz
      fu=clamp(e.vy,-8,8)
    }
    // Only link real points on the same unbroken face. Stop the powder
    // at a window and restart on the next wall as the wrist actually did.
    let link=null
    if(trail||kick){
      for(let i=j-1;i>=0;i--){
        const a=events[i]
        if(!a||e.at-a.at>.146||a.kind==='strike'||a.kind==='shutter'||a.kind==='push')break
        if(a.kind==='scuff'){
          if(trailLink(a,e))link=a
          break
        }
      }
    }
    const distance=link?hypot(e.x-link.x,e.y-link.y,e.z-link.z):0
    const span=link?e.at-link.at:0
    const segments=link?min(9,Math.ceil(distance/.228)):0
    const plume=glass?7:sash?14:hard?15:kick?8:brush?1:trail?(link?1:3):5
    const force=clamp(hard||sash?abs(e.closing)/19:e.force,.12,1.33)
    const duration=glass?.536:sash?.969:hard?1.34:kick?.78:brush?.27:trail?.483:.73
    if(age>=duration)continue
    for(let i=0;i<plume+segments&&n<limit;i++){
      const drawing=i>=plume
      const comb=trail||drawing
      const fraction=drawing?(i-plume+.34+.32*r())/segments:0
      const seed=5.37+47.6*r()
      const theta=6.2831853*r()
      const lateral=cos(theta),vert=sin(theta)
      const reach=sash?.232+.694*r():hard?.036+.164*r():.033+.044*r()
      let u=sash?clamp(lateral*reach,left,right):drawing?0:reach*lateral
      let v=sash?clamp(vert*reach*.77,low,hi):drawing?0:reach*vert
      // Dust on glazed openings comes from the rails and lead, leaving
      // the pane itself to the fragments still carried by the sash.
      if(glass){
        if(i%3===0)u=clamp(-(e.u||0),left,right)
        else v=low+(hi-low)*(i%3===1?.338:.668)
        if(hypot(u,v)>1.24)continue
      }
      // Break the screen over a finite time. Dust travels through the
      // opening with the splinters. Some stays on the room side of the
      // sill and is visible only as the camera itself passes through.
      const delay=sash?.011+.051*hypot(u,v)+.016*r():drawing?0:hard?.036*r()**2:.011*r()
      const t=age+span*fraction-delay
      const life=duration*(.716+.284*r())
      const high=hard||kick&&!drawing
      const blown=sash?2.17+4.34*r():high?1.24+3.02*r():.32+.677*r()
      const out=blown*sqrt(force)*(sash&&i%5===2?-.419:1.)
      const jet=(sash?.171:drawing?.12+.118*r():.086+.186*r())*along
      const fan=(hard?3.87:glass?1.27:sash?2.13:high?2.14:.664)*(.562+.824*r())*sqrt(force)
      const stream=jet+lateral*fan
      const rise=vert*fan*(sash?.67:1.)+fu*.11+(sash?.02:.135)
      const drag=3.19+2.718*r()
      const spin=(r()-.5)*7.4
      // On a glide the outer fingers cut hairlines. There is no
      // persistent jet. A fresh chip throws a pocket of fines at
      // a weak patch, with gaps where a harder stone held together.
      const chip=comb?smooth(.08,.93,.5+.5*cos(7.357*seed)):1
      const initial=comb?.037+.047*r():hard?.073+.083*r():glass?.042+.032*r():sash?.082+.073*r():kick&&!drawing?.079+.039*r():.051+.054*r()
      const spread=(.433+.293*r())*(comb?.468:glass?.636:sash?.94:hard?1.18:high?.873:.646)
      const factor=.728+.526*r()
      if(t<=0||t>=life)continue
      const decay=exp(-drag*t)
      const carry=(1.-decay)/drag
      const air=t-carry
      const curl=.147*sin(spin*t+theta)*air
      const drift=stream*carry+curl+.37*air*(dx+.4*dz)
      const normal=out*carry+.126*air
      const x=e.x+(link?(link.x-e.x)*fraction:0)+nx*(.023+normal)+dx*(u+drift)
      const y=e.y+(link?(link.y-e.y)*fraction:0)+v+rise*carry-air*(.177+.294*t)
      const z=e.z+(link?(link.z-e.z)*fraction:0)+nz*(.023+normal)+dz*(u+drift)
      const radius=initial+spread*(sqrt(t+.026)-.1612)
      const advance=exp(-1.984*t)
      const elongation=(.046*hypot(stream,rise,out)*advance+.23*radius)*(comb?.578:sash||high?.62:.89)
      const major=max(radius+.003,radius+elongation)
      const speed=stream*decay+.34
      const ax=nx*(decay*out+.12)+dx*speed
      const ay=rise*decay-.22*air
      const az=nz*(decay*out+.12)+dz*speed
      const inv=1./max(.0001,hypot(ax,ay,az))
      const extinction=hard?.466:glass?.024:screen?.331:sash?.312:kick&&!drawing?.55:brush?.135:comb?.094+.471*chip:.636
      const thinning=(initial/radius)**(hard?1.24:1.36)
      const mass=thinning*extinction*factor*sqrt(force)*smooth(0,.019,t)*(1.-smooth(.24,1,t/life))*(dry?1.:.798)
      if(mass<.003)continue
      const at=n++*24
      dst[at]=x;dst[at+1]=y;dst[at+2]=z;dst[at+3]=radius
      dst[at+4]=ax*inv;dst[at+5]=ay*inv;dst[at+6]=az*inv;dst[at+7]=major
      dst[at+8]=sash?0:nx;dst[at+9]=0;dst[at+10]=sash?0:nz
      dst[at+11]=sash?1:.001-nx*e.x-nz*e.z
      dst[at+12]=mass;dst[at+13]=theta+t*spin;dst[at+14]=seed;dst[at+15]=t
      dst[at+16]=comb||kick?.694:glass?.773:dry?.814:.729;dst[at+17]=comb||kick?.522:glass?.802:dry?.673:.426;dst[at+18]=comb||kick?.329:glass?.717:dry?.539:.192;dst[at+19]=kind
      dst[at+20]=x-e.x;dst[at+21]=y-e.y;dst[at+22]=z-e.z;dst[at+23]=t/life
    }
  }
  return n
}
// Existing debris simulation owns the large pieces. Retire only its
// floor-clipped pressure puffs when the vertical layer is active.
export function retireFloorDust(arr,start,slots,offset,count,glazed=false){
  for(let j=0;j<count;j++){
    const i=start+12*((offset+j)%slots)
    const kind=arr[i+11]
    if(kind===6||glazed&&(kind===8||kind===5&&j%4!==1)){
      // Also make it empty at t == 0, when a zero lifetime by
      // itself could still take the release branch and divide by it.
      arr[i+7]=0;arr[i+8]=0;arr[i+11]=0
    }
    else if(glazed&&kind===5)arr[i+8]*=.473
  }
}
