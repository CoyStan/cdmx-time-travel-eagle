// Small fragments torn away by a real wing contact. Integrate the
// translation in metres. Motion of a curled leaf around its centre of
// mass is evaluated on the GPU in the two consecutive wind samples.
import {random,smooth} from './math.js'
const {sin,cos,hypot,abs,sqrt,min,max,round}=Math
const limit=48
export function windfall(scene,city,ground,mask){
  const active=[],stats={released:0,active:0}
  const present=scene.pack.models.windfall1
  if(present)for(const n of [0,1])scene.reserve('windfall'+n,limit)
  let touched,last=-1,clock=-1
  function burst(q){
    const r=random(Math.imul(round(371*q.x),195779)^Math.imul(round(173*q.z),35671)^round(q.at*4351))
    const speed=hypot(q.vx,q.vz)
    const x=q.vx/max(1,speed),z=q.vz/max(1,speed)
    let narrow=false,d2=25
    for(const [px,y,pz,h,type] of city.trees){
      const d=(q.x-px)**2+(q.z-pz)**2
      if(d>d2||y+h*1.17<q.y||y+h*.15>q.y)continue
      if(type===4)continue
      narrow=type===1||type===3
      d2=d
    }
    const count=round(2+min(7,speed*.251)+r()*2)
    for(let i=0;i<count&&active.length<limit;i++){
      const side=(r()-.5)*1.36+.32*q.side,along=(r()-.241)*.753
      const px=q.x+along*x-side*z,pz=q.z+along*z+side*x
      const py=q.y+(r()-.43)*.69
      const scale=.519+r()*.59
      const air=(.031+r()*.213)*speed
      const across=(r()-.5)*3.14+side*1.96
      const red=.91+r()*.84
      const spin=r()*6.283
      active.push({name:'windfall'+(narrow?1:0),x:px,y:py,z:pz,vx:x*air-z*across,vy:1.117+r()*2.01+.089*q.vy,vz:z*air+x*across,
        scale,spin,yaw:r()*6.28,color:[red,.947+.287*r(),.81+.55*r()],t:0,life:1.44+.74*r(),motion:[0,0,0,spin]})
      stats.released++
    }
  }
  function update(time,dt,s){
    if(!present)return
    if(s.elapsed<last||time<clock||time-clock>.219){
      active.length=0;touched=null
      stats.released=0
    }
    last=s.elapsed;clock=time
    if(s.lastBrush!==touched){
      const q=touched=s.lastBrush
      if(q?.kind==='leaves'&&abs(q.at-last)<.093)burst(q)
    }
    for(let i=active.length-1;i>=0;i--){
      const a=active[i],x=a.x,y=a.y,z=a.z
      const count=Math.ceil(dt*120)
      for(let step=0;step<count;step++){
        const h=dt/count
        const phase=a.spin+10.17*a.t
        const cross=sin(phase)*.571+sin(phase*.714)*.336
        const u=a.vx-.75-.672*cross,v=a.vz-.31+.595*cos(phase)
        const fall=a.vy-.192*sin(phase)
        const drag=(.921+1.42*cross*cross)*hypot(u,fall,v)/sqrt(a.scale)
        // The curl couples forward drag into a small alternating lift.
        const scale=1/(1+h*drag)
        a.vx-=h*drag*u*scale
        a.vz-=h*drag*v*scale
        a.vy+=h*(-9.81-drag*fall*scale+cross*.29*(abs(u)+abs(v)))
        a.x+=a.vx*h;a.y+=a.vy*h;a.z+=a.vz*h;a.t+=h
      }
      const clearance=a.y-ground.at(a.x,a.z)
      if(a.t>=a.life||clearance<.008){
        active.splice(i,1)
        continue
      }
      const k=a.scale*(1-smooth(a.life-.46,a.life,a.t))*smooth(.003,.083,clearance)
      const m=a.motion
      m[0]=x-a.x;m[1]=y-a.y;m[2]=z-a.z
      m[3]=a.spin+10.17*a.t
      if(k>.003)scene.place(a.name,a.x,a.y,a.z,a.yaw,k,k,k,a.color,68,mask,0,m)
    }
    stats.active=active.length
  }
  return {update,stats}
}
