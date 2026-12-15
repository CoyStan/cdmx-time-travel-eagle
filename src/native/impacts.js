import {smooth} from './math.js'
import {intersect} from './clearance.js'
const {min,max,abs,hypot}=Math
const clamp=(v,l=0,h=1)=>min(h,max(l,v))

// Point of contact on the solid, in the obstacle's local frame. A
// folded tip can start inside the margin at a corner. The entry of
// an infinite ray might then be metres behind the actual touch.
export function skinFace(o,point,advance=0){
  const {x,y,z}=point,c=o.c,s=o.s
  const dx=x-o.x-o.dx*advance,dz=z-o.z-o.dz*advance
  const a=dx*c-dz*s,b=dx*s+dz*c
  let gap=y-o.hi,u=0,v=0,ny=1
  if(o.lo-y>gap){gap=o.lo-y;ny=-1}
  if(o.round){
    const d=hypot(a/o.w,b/o.d)
    if(d>1e-6){
      const m=a/(o.w*o.w),n=b/(o.d*o.d)
      const r=1/hypot(m,n),dist=(d-1)*d*r
      if(dist>gap){gap=dist;u=m*r;v=n*r;ny=0}
    }
  }else{
    const away=abs(a)-o.w,across=abs(b)-o.d
    if(away>gap){gap=away;u=a<0?-1:1;ny=0}
    if(across>gap){gap=across;u=0;v=b<0?-1:1;ny=0}
    if(o.leanX){
      const i=1/hypot(1,o.leanX),j=1/hypot(1,o.leanZ)
      const h=y-o.lo,xx=(away+o.leanX*h)*i,zz=(across+o.leanZ*h)*j
      if(xx>gap){gap=xx;u=a<0?-i:i;v=0;ny=o.leanX*i}
      if(zz>gap){gap=zz;u=0;v=b<0?-j:j;ny=o.leanZ*j}
    }
  }
  const nx=c*u+s*v,nz=c*v-s*u
  // Clamp along the face too. A round breast can meet a corner
  // while its centre is still beyond both ends of the visible beam.
  let A=a-u*gap,B=b-v*gap
  const Y=clamp(y-ny*gap,o.lo,o.hi)
  if(o.round){
    const k=1/max(1,hypot(A/o.w,B/o.d))
    A*=k;B*=k
  }else{
    const w=max(0,o.w-(o.leanX||0)*(Y-o.lo))
    const d=max(0,o.d-(o.leanZ||0)*(Y-o.lo))
    A=clamp(A,-w,w);B=clamp(B,-d,d)
  }
  return {nx,ny,nz,gap,x:o.x+o.dx*advance+A*c+B*s,y:Y,z:o.z+o.dz*advance+B*c-A*s}
}

// Deflect the incoming normal velocity into a slide and a short push
// away from the wall. Near head-on, let the stick pick the shoulder.
// The push up the face lies in the tangent plane, even for sloped reed.
// All three components spend the same incident kinetic energy budget.
export function bodyLoad(o,normal,x,y,z,steer=0,room=Infinity,wet=false){
  const {nx,ny,nz}=normal
  const speed=hypot(x,y,z)
  const closing=max(0,-(nx*x+ny*y+nz*z))
  const angle=clamp(closing/max(.01,speed))
  const give=o.kind==='reed'||o.kind==='shade'?.66:o.kind==='post'||o.kind==='trunk'||o.kind==='trestle'?.92:1
  const cross=nz*x-nx*z
  const choice=abs(steer)>.12&&abs(cross)<.126*closing
  const side=choice||abs(cross)<.62?(steer<0?-1:1):(cross>0?1:-1)
  const load=smooth(1.4,14,closing)
  const force=give*(.08+.92*load)*(.47+.53*smooth(.07,.78,angle))
  const grade=angle<.21||closing<3.6?'scrape':angle<.677||closing<7.2?'glance':'hard'
  // At low speed the feet have time to plant. Carry more of that
  // impulse down the wall instead of bouncing between opposite faces.
  const plant=smooth(19.7,8.9,speed)
  const friction=wet?1-.127*angle:1-give*angle*(.051+.077*angle)*(1-.42*plant)
  const normalSpeed=wet?closing*.291+min(closing*.307,speed*.11):
    closing*(.068+.382*smooth(.11,.794,angle))*(.72+.28*give)*(1-.27*plant)
  const along=closing*angle*side*(wet?.581:.508+.158*(1-give)+.289*plant)
  // A post under a deck can leave very little headroom. Take the load
  // across the shoulders if the bird is already rising into that gap.
  const lift=(1-smooth(.8,4.21,y))*smooth(.53,2.67,room-.21*max(0,y))
  const upward=clamp(2.71*force+.013*closing,0,min(3.12,.153*closing))*smooth(.23,.84,angle)*lift
  let vx=(x+nx*closing)*friction+nx*normalSpeed+nz*along-ny*nx*upward
  let vy=(y+ny*closing)*friction+ny*normalSpeed+(1-ny*ny)*upward
  let vz=(z+nz*closing)*friction+nz*normalSpeed-nx*along-ny*nz*upward
  const loss=wet?.25*angle*angle:angle*(.054+.319*angle)*(.37+.63*give)*(1-.638*plant)
  const scale=min(1,speed*(1-loss)/max(.0001,hypot(vx,vy,vz)))
  vx*=scale;vy*=scale;vz*=scale
  // Both feet take the load on a square, unbanked hit. Retain the
  // actual slide along the face, with less drive from the shoulder.
  if(!wet&&o.kind==='wall'&&ny===0&&grade==='hard'){
    const weight=smooth(.83,1.61,room)*smooth(.837,.968,angle)*(1-smooth(.056,.63,abs(steer)))
    if(weight){
      const h=hypot(vx,vz),along=nz*vx-nx*vz
      const tangent=along+(clamp(cross*friction,-h,h)-along)*weight*.5
      const out=Math.sqrt(max(0,h*h-tangent*tangent))
      vx=nx*out+nz*tangent
      vz=nz*out-nx*tangent
    }
  }
  return {vx,vy,vz,side,force,grade}
}

// Under a quay the coping can overhang the foundation. A rising
// shoulder caught on the lip can roll out through the open side.
// Preserve the loss of the actual strike. Redirect part of the
// remaining velocity, never move the bird through the stone.
export function bankLoad(o,normal,x,y,z,steer,p,solids){
  const pass=bodyLoad(o,normal,x,y,z,steer,0,true)
  if(normal.ny>-.98||o.round||y<=0)return pass
  const a=p.x-o.x,b=p.z-o.z
  const u=a*o.c-b*o.s,v=a*o.s+b*o.c
  const du=o.w-abs(u),dv=o.d-abs(v)
  // Long stones meet end to end. Prefer the open edge across
  // a narrow coping over a very close joint along the canal.
  const across=o.w*3<o.d?true:o.d*3<o.w?false:du<dv
  const reach=across?du:dv
  if(reach>.37)return pass
  const side=across?(u<0?-1:1):(v<0?-1:1)
  let nx=side*(across?o.c:o.s),nz=side*(across?-o.s:o.c)
  // On steps, the nearest seam may point back into the foundation.
  // Take the rolling direction from that face when it is present.
  let near=2.78
  for(const wall of solids){
    if(wall.kind!=='wall'||wall.lo>p.y-.68||wall.hi<.15||wall.round)continue
    const face=skinFace(wall,p)
    if(face.ny||face.gap<0||face.gap>=near)continue
    near=face.gap;nx=face.nx;nz=face.nz
  }
  const {vx,vy,vz}=pass
  const speed=hypot(vx,vy,vz)
  const toward=nx*vx+nz*vz
  const edge=near<2.78?1:smooth(.37,-.031,reach)
  const kick=edge*max(0,min(.62*speed,max(.31*speed,y*1.04))-toward)
  const a1=vx+nx*kick,c1=vz+nz*kick
  const carry=speed*(1-.19*max(0,-toward/max(.01,speed))**2)
  const scale=min(1.23,carry/max(.001,hypot(a1,vy,c1)))
  pass.vx=a1*scale;pass.vy=vy*scale;pass.vz=c1*scale
  return pass
}

// Two nearby faces can share a single impulse. On contact only, check
// the breast's departure arc over the next shoulder length. Preserve a
// clear deflection exactly. In a corner, allow the second face to take
// the load instead of chattering between two separate normal impulses.
const sample={}
const sectors=[.998,.929,.771,.516,.279,.126,0,-.126,-.279,-.516,-.771,-.929,-.998]
export function braceCorner(pass,hit,o,p,solids,steer){
  if(hit.ny!==0||pass.grade==='scrape')return
  const h=hypot(pass.vx,pass.vz)
  if(h<.12)return
  // After a direct plant against a recessed door, a post just outside
  // the mouth can be a fraction beyond a shoulder length. Let the
  // feet launch through the opening if that post blocks the rebound.
  const doorway=o.reveal&&hit.nx*o.s+hit.nz*o.c>.99&&pass.grade==='hard'
  const shoulder=clamp(h*.205,1.36,3.47)
  const extent=doorway?clamp(h*.297+.67*o.reveal,2.68,5.15):shoulder
  const up=pass.vy*min(.24,extent/h)
  const x=pass.vx/h,z=pass.vz/h
  function free(dx,dz){
    sample.at=1
    for(const wall of solids){
      if(wall===o||wall.craft||wall.actor||wall.kind==='leaves'||wall.kind==='cloth')continue
      const before=sample.at
      if(intersect(sample,wall,p.x,p.y,p.z,extent*dx,up,extent*dz,.385,.212)){
        // Leave the next street to the pilot. The longer reach is for
        // columns at the opening, never the next wall across the lane.
        if(sample.interior||doorway&&sample.at*extent>shoulder&&wall.kind!=='post')sample.at=before
      }
    }
    return sample.at
  }
  const distance=free(x,z)
  if(distance>.914)return
  const nx=hit.nx,nz=hit.nz
  const strength=smooth(.094,.731,distance)
  const alignment=.138+.453*strength+.187*abs(steer||0)
  // A shoulder sliding along the back wall is still inside. Where a
  // crossbar is closing, favour the clear direction out between posts.
  const exit=doorway?.34*smooth(.42,2.42,o.reveal):0
  let best=distance+alignment+exit*(nx*x+nz*z),px=x,pz=z,flip=false
  for(const q of sectors){
    if(q<0&&pass.grade!=='hard'&&distance>.27)break
    const outward=Math.sqrt(1-q*q),along=q*pass.side
    const dx=outward*nx+along*nz,dz=outward*nz-along*nx
    const dot=dx*x+dz*z
    const preference=alignment*dot+exit*outward-(q<0?.139+.186*abs(steer||0):0)
    if(1+preference<best+.028)continue
    const score=free(dx,dz)+preference
    if(score>best+.028){
      best=score;px=dx;pz=dz;flip=q<0
    }
  }
  if(px===x&&pz===z)return
  const outbound=h*(1-.052*(1-x*px-z*pz))
  pass.vx=px*outbound;pass.vz=pz*outbound
  if(flip)pass.side=-pass.side
}

// Releasing and pressing flap as the bird turns out of a collision
// loads one extra powerful downstroke. A continued hold, a scuff or
// a contact with somebody cannot arm it. A dive always takes priority.
export function reboundCue(s){
  const h=s.lastHit
  return !!(h&&h.reserve>0&&s.elapsed-h.at<.596&&s.reboundFrom!==h.id&&
    (!s.waterRun||h.submerged&&!s.waterRun.boost)&&!s.entryPitch&&!s.resting&&h.at>(s.lastTouch?.at??-1))
}
export function reboundStroke(s){
  if(!reboundCue(s))return false
  const h=s.lastHit
  s.reboundFrom=h.id
  s.rebound=h.reserve
  s.reboundUntil=s.elapsed+.535
  s.reboundCount++
  return true
}

// A sliding vane folds, a wrist takes load. Resolve in the rest frame
// of the obstacle. Only the closing part of the impulse can turn the
// bird, so a tangential brush carries it straight on along the face.
export function wingLoad(s,o,point,side,step,advance=0){
  const face=skinFace(o,point,advance),{nx,ny,nz}=face
  const ux=o.dx/step,uz=o.dz/step
  const x=s.vx-ux,y=s.vy,z=s.vz-uz
  const speed=hypot(x,y,z),closing=max(0,-x*nx-y*ny-z*nz)
  const incidence=clamp(closing/max(.001,speed))
  const station=point.station??hypot(point.x-s.p.x,point.y-s.p.y,point.z-s.p.z)
  const arm=smooth(1.22,.43,station)
  const yielding=o.kind==='reed'||o.kind==='shade'
  const force=(.69+.31*arm)*(.06+.94*smooth(.18,15,closing)**.61)*(.53+.47*incidence)*
    (yielding?.72:1)*smooth(.1,5.3,speed)
  const drag=.0032+.053*force*force
  const impulse=closing*(.046+.038*arm)*force
  const a=(x+nx*impulse)*(1-drag),b=(y+ny*impulse)*(1-drag),c=(z+nz*impulse)*(1-drag)
  const after=hypot(a,b,c)
  const energy=.5*(speed*speed-after*after)
  s.vx=a+ux;s.vy=b;s.vz=c+uz
  s.brakingWork+=energy
  s.bankRate=clamp(s.bankRate+side*(.132+1.97*force),-5.12,5.12)
  const check=.278+.711*force
  if(side<0)s.checkLeft=max(s.checkLeft,check)
  else s.checkRight=max(s.checkRight,check)
  if(force>.41){
    s.hitSide=side
    s.impact=max(s.impact,.311*force)
  }
  return {...face,force,closing,station,speed,after,energy,loss:speed?1-after/speed:0,
    vx:x,vy:y,vz:z,side,surface:o.kind}
}
