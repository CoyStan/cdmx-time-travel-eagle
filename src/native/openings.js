// Oriented, traversable rooms. A room is only a pair of measured holes
// and the space between them. The ordinary sweeps decide what fits.
import {partReeds} from './cane.js'
import {smooth} from './math.js'
import {intersect,railFace} from './clearance.js'
import {resetWindowStroke,traceExit} from './window-stroke.js'
import {award} from './lines.js'
import {moment} from './encounters.js'

const {abs,min,max,sin,cos,hypot}=Math
const clamp=(v,a=0,b=1)=>max(a,min(b,v))

export function resetOpenings(s){
  s.caneScreens=new Map()
  s.windowPass=s.windowHint=s.threshold=s.resumePass=null
  s.windowFold=s.windowView=s.windowExit=s.windowCount=s.windowLevel=0
  s.lastWindow=null
  resetWindowStroke(s)
}

const centre=(r,o)=>r.y+.5*(o.sill+o.head)-.066
const lateral=(p,r)=>(p.x-r.x)*r.c-(p.z-r.z)*r.s
const axial=(p,r)=>(p.x-r.x)*r.s+(p.z-r.z)*r.c

export function openings(city){
  const all=(city.flyThroughs||[]).map(r=>({...r,c:cos(r.face),s:sin(r.face),half:r.depth*.5}))
  const near=[],before={x:0,y:0,z:0,contacts:0}
  function gather(s){
    if(!all.length)return
    near.length=0
    const reach=clamp(s.speed*1.84,36,69)
    for(const r of all){
      if(s.p.y<r.y-6||s.p.y>r.y+r.height+4)continue
      const bound=reach+r.half+r.width*.5
      if(abs(s.p.x-r.x)<bound&&abs(s.p.z-r.z)<bound)near.push(r)
    }
    if(s.resumePass){
      const a=s.resumePass,r=near.find(q=>q.id===a.room)
      s.resumePass=null
      if(r){
        s.threshold={...a,r}
        // Restore the complete opening for the paused camera and
        // a tap which may arrive before the first new force step.
        read(s,{tuck:s.heldTuck>.48},0)
      }
    }
  }

  // Only reserve the hands for an opening the bird can actually
  // see. A room on the next block can line up with the current
  // velocity during a kick, while a nearer facade needs the feet.
  // Test the line to the near window, ignoring its own jambs.
  const sight={}
  function hidden(list,p,r,dx,dy,dz,gap){
    if(!list||gap<=.54)return false
    for(const o of list){
      if(!railFace(o)||o.round||o.crossing||o.hi-o.lo<.78||o.yielding||o.flyThrough&&o.flyThrough===r.id)continue
      sight.at=1-.29/gap
      if(intersect(sight,o,p.x,p.y,p.z,dx,dy,dz,.076,.067)&&!sight.interior)return true
    }
    return false
  }
  function read(s,input,t,list){
    if(!all.length)return
    const {p}=s,h=s.manual?hypot(s.vx,s.vz):s.speed
    const vx=s.manual?s.vx:-sin(s.yaw)*h,vz=s.manual?s.vz:-cos(s.yaw)*h
    const prior=s.windowPass
    before.x=p.x;before.y=p.y;before.z=p.z
    before.contacts=s.hitCount+s.wingHits+s.touches
    let q=null,watch=0
    s.windowFold=0
    s.windowHint=s.windowPass=null
    s.windowExit=max(0,s.windowExit-t)
    if(!s.entryPitch&&!input.plunge&&!s.waterRun&&!s.resting)for(const r of near){
      const v=axial(p,r),u=lateral(p,r)
      const rate=vx*r.s+vz*r.c
      const side=rate<0?1:-1
      const across=(vx*r.c-vz*r.s)*side
      const along=abs(rate)
      const gap=side*v-r.half
      const left=gap+r.depth
      if(left<0||gap>clamp(h*1.65,32,57))continue
      const inside=gap<=0&&abs(u)<r.width*.5&&p.y>=r.y-.25&&p.y<r.y+r.height
      if(!inside&&(along<max(5,h*.897)||abs(u)>r.width*.5+gap*.36))continue
      const entry=side>0?r.front:r.back,exit=side>0?r.back:r.front
      const eta=gap/max(along,1)
      const start=centre(r,entry),end=centre(r,exit)
      const error=(u-entry.u)*side
      const projected=error+across*max(0,eta)
      const aim=abs(projected)
      // Deliberately fly into a window. No catch behind us, above the
      // lintel, around the corner or facing the wrong side of the wall.
      const height=abs(p.y-start)
      if(!inside&&(height>1.1+min(3.1,gap*.16)||p.y>r.y+r.height+.31||
         aim>entry.width*.5+min(2.56,gap*.21)))continue
      // The gridded plans of two neighbouring workshops can overlap.
      // Keep the physical entry's far frame in sight until we leave it.
      if(q&&q.r===s.threshold?.r&&q.inside)continue
      if(q&&q.gap<gap&&!(inside&&r===s.threshold?.r))continue
      if(!inside&&hidden(list,p,r,vx*eta,start-p.y,vz*eta,gap))continue
      const fit=aim<entry.width*.5-.18+min(.73,.076*gap)
      const guide=inside||fit&&input.tuck&&!input.brake&&abs(input.vertical||0)<.54
      const weight=smooth(18,4,gap)
      const k=smooth(.01,.939,-gap/r.depth)
      const heightLine=start+(end-start)*k
      q={r,side,inside,entry,exit,gap,left,eta,weight,guide,k,along,across,error,aim,heightLine}
    }
    if(q){
      const {inside,guide,gap,left,entry}=q
      if(!inside&&q.eta>.098&&q.eta<1.63&&q.aim<entry.width*.56+.47&&s.impact<.1)s.windowHint=q
      if(guide){
        s.windowPass=q
        s.windowLevel=q.heightLine
        // The player owns the line, including a second opening offset
        // from the first. Only fold the wings as each frame passes.
        const radius=min(abs(gap),left)
        s.windowFold=smooth(max(4.7,h*.326),max(1.45,h*.135),radius)
        watch=q.weight
      }
    }
    if(prior?.inside&&!s.windowPass)s.windowExit=.22
    const goal=max(watch,smooth(.01,.21,s.windowExit))
    s.windowView+=(goal-s.windowView)*-Math.expm1(-(goal>s.windowView?10.6:6.7)*t)
    if(s.windowView<.0001)s.windowView=0
    return s.windowPass
  }

  // Count a passage only after two actual aperture crossings in order.
  // Use interpolated contact points even on very short rooms. Steering
  // away or exiting through a side door cannot earn the second half.
  function trace(s,t){
    if(s.exitDrive)traceExit(s)
    if(!near.length)return
    const {p}=s
    const dx=p.x-before.x,dy=p.y-before.y,dz=p.z-before.z
    const hits=s.hitCount+s.wingHits+s.touches
    // A draught is made by crossing the curtain itself. Count it even
    // if a hurried exit clips a sill or an earlier score is on cooldown.
    for(const r of near){
      const step=dx*r.s+dz*r.c
      if(abs(step)<.001)continue
      const v=axial(p,r)
      partReeds(s,r,v,step,t,dx,dy,dz)
      for(const side of [1,-1]){
        const inset=side*(r.half-.064)
        const a=(v-inset)/step
        if(a<0||a>=1)continue
        const o=side>0?r.front:r.back
        const u=lateral(p,r)-a*(dx*r.c-dz*r.s)-o.u
        const y=p.y-a*dy
        if(abs(u)>o.width*.5||y<r.y+o.sill||y>r.y+o.head)continue
        moment(s,'draught',p.x-a*dx,y,p.z-a*dz,{room:r.id,side,u,
          flow:clamp(step/t,-36,36),lift:clamp(dy/t,-8,8),tuck:s.tuck||0})
      }
    }
    let pass=s.threshold
    if(pass){
      const {r,side}=pass
      const u=lateral(p,r),v=axial(p,r)*side
      if(v>r.half+.04||abs(u)>r.width*.5||p.y>r.y+r.height||p.y<r.y-.2||s.waterRun||
        s.elapsed-pass.at>max(3.6,r.depth/5)){
        s.threshold=null
        return
      }
      pass.fold+=t*s.heldTuck
      pass.minSpeed=min(pass.minSpeed,s.speed)
      if(pass.hits!==hits)pass.clean=false
      if(v> -r.half)return
      s.threshold=null
      const exit=side>0?r.back:r.front
      const d=(dx*r.s+dz*r.c)*side
      if(d>=0)return
      const back=clamp((v+r.half)/d)
      if(!pass.clean||!inWindow(u-back*(dx*r.c-dz*r.s),p.y-back*dy,r,exit)||pass.minSpeed<8.6)return
      const tucked=pass.fold>.51*(s.elapsed-pass.at)
      if(pass.inherited){
        // Releasing the last fold should feel the same. Enter both
        // openings on the new attempt to earn a discovery or score.
        s.lastWindow={room:r.id,pass:pass.at,at:s.elapsed,tucked,contacts:hits,inherited:true}
        return
      }
      s.windowCount++
      const flight={room:r.id,side,pass:pass.at,entry:pass.entry,exit:[p.x-dx*back,p.y-dy*back,p.z-dz*back],
        metres:r.depth,tucked,speed:s.speed,minimum:pass.minSpeed}
      s.lastWindow={...flight,at:s.elapsed,contacts:hits}
      award(s,'window',tucked?'Window thread':'Through the house',tucked?335:215,'room:'+r.id,flight)
      return
    }
    if(s.waterRun||s.speed<8.6||s.impact>.16)return
    for(const r of near){
      const rate=dx*r.s+dz*r.c,side=rate<0?1:-1
      const dist=axial(p,r)*side-r.half
      if(dist>0||dist+abs(rate)<=0)continue
      const q=clamp(-dist/abs(rate))
      const u=lateral(p,r)-q*(dx*r.c-dz*r.s)
      if(!inWindow(u,p.y-q*dy,r,side>0?r.front:r.back))continue
      s.threshold={r,side,entry:[p.x-q*dx,p.y-q*dy,p.z-q*dz],at:s.elapsed-q*t,clean:before.contacts===hits,
        fold:0,minSpeed:s.speed,hits}
      moment(s,'enter',p.x,p.y,p.z,{room:r.id,side})
      break
    }
  }
  return {gather,read,trace}
}

function inWindow(u,y,r,a){
  return abs(u-a.u)<a.width*.5-.366&&y>r.y+a.sill+.18&&y<r.y+a.head-.18
}

// The raised chase boom otherwise meets a lintel that the tucked pilot
// fits through. Lower the eye in advance and keep a little space above
// the nape. The ordinary obstruction search still has the final say.
export function windowAngle(s,length,up){
  if(!s.windowView)return up
  const q=s.windowPass
  const room=q?q.r.y+min(q.entry.head,q.exit.head)-s.p.y:1
  const lift=clamp(room-.27,.04,.536)
  const tilt=Math.asin(min(.95,lift/length))
  return up+s.windowView*(min(tilt,up)-up)
}
