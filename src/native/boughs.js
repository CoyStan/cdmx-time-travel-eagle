// Read the generated branch rings and leaf sprays while sculpt geometry
// is still on the CPU. One skeleton per species, shared by every instance.
// This keeps forks on the same side of the tree as the visible timber.
import {STRIDE,surf} from './materials.js'
import {crownStrength,crownWind,windPoint} from './foliage.js'
import {leafPattern,leaflets,stripBox,placeStrip,sweptBox} from './leaflets.js'
const {min,max,hypot,sqrt}=Math
const unit=x=>max(0,min(1,x))

// Sample the scalloped edge of each net straight off the ropes. A bird
// skimming underneath the weights should never be caught by the empty air.
export function netProfiles(pack,raw){
  const data=new DataView(raw.buffer,raw.byteOffset,raw.byteLength)
  return [0,1,2].map(pattern=>{
    const m=pack.models['trade_pier'+pattern]
    if(!m)return null
    const edge=new Float32Array(40).fill(Infinity)
    const side=pattern===1?-1:1
    for(let i=m.v*STRIDE;i<(m.v+m.nv)*STRIDE;i+=STRIDE){
      if(raw[i+27]!==surf.plain&&raw[i+27]!==surf.timber)continue
      const x=data.getFloat32(i,true),y=data.getFloat32(i+4,true),z=data.getFloat32(i+8,true)
      if(side*x<2.46||y>4.56-.186*z)continue
      const col=Math.floor((z+1.5)*10)
      if(col>=0&&col<edge.length)edge[col]=min(edge[col],y)
    }
    return edge.some(Number.isFinite)?edge:null
  })
}
export function netReaches(o,x,y,z,r){
  if(!o.edge)return true
  const u=(x-o.x)*o.s+(z-o.z)*o.c+.491
  const start=max(0,Math.floor((u+1.5-r)*10))
  const end=min(o.edge.length,Math.ceil((u+1.5+r)*10))
  for(let i=start;i<end;i++)if(o.edge[i]<y+r)return true
  return false
}

export function treeTemplates(pack,raw){
  const data=new DataView(raw.buffer,raw.byteOffset,raw.byteLength)
  function center(start,n){
    let x=0,y=0,z=0,flex=0
    for(let i=start;i<start+n;i++){
      const j=i*STRIDE
      x+=data.getFloat32(j,true);y+=data.getFloat32(j+4,true);z+=data.getFloat32(j+8,true)
      flex+=unit(data.getInt8(j+15)/127)
    }
    return [x/n,y/n,z/n,flex/n]
  }
  function length(a,b){return hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])}
  function edge(i,n){
    const p=center(i,n)
    p.edges=Array.from({length:n},(_,k)=>center(i+k,1))
    return p
  }
  return [14,17,14,17,24,14].map((limbs,i)=>{
    const wood=pack.models['crown'+i+0]
    const leaf=pack.models['crown'+i+2]
    const detail=pack.models['crown'+i+3]
    // The trunk has 11 sides, the arms five plus a repeated first
    // vertex on each UV seam. Fall back to the broad crown on new art.
    const start=12*(5+Math.floor(limbs/2))
    if(!wood||wood.nv!==start+limbs*24||!leaf||leaf.nv%6||!detail||detail.nv<8)return null
    // The fine shoots have either a single face across the leaf or
    // two, joined by a raised midrib. Read the UV row in the asset.
    // Both layouts can have a total count divisible by eight.
    const column=j=>data.getFloat32((detail.v+j)*STRIDE+20,true)
    const width=column(2)===column(0)?3:2
    if(detail.nv%(4*width)||detail.nv!==leaf.nv/6*8*width)return null
    const points=[]
    for(let j=wood.v+start;j<wood.v+wood.nv;j+=24){
      let root=center(j,5)
      for(let t=1;t<4;t++){
        const tip=center(j+t*6,5)
        const radius=length(center(j+(t-1)*6,1),root)
        points.push({root,tip,radius:radius*.79,wood:true,strength:crownStrength[0]})
        root=tip
      }
    }
    // The rounded envelope culls distant sprays. Final contact uses
    // the individual triangles and opaque parts of the plant pattern.
    for(const [layer,n,columns] of [[leaf,6,2],[detail,4*width,width]]){
      for(let j=layer.v;j<layer.v+layer.nv;j+=n){
        const root=edge(j,columns),tip=edge(j+n-columns,columns)
        const radius=length(root.edges[0],root)*.71
        const u=data.getFloat32(j*STRIDE+16,true),v=data.getFloat32(j*STRIDE+20,true)
        const tile=Math.floor(u*4)+4*Math.floor(v*4)
        const strip=Array.from({length:n},(_,k)=>center(j+k,1))
        const pattern=tile>=0&&tile<16?leafPattern(tile,n):null
        points.push({root,tip,radius,wood:false,strip,box:stripBox(strip),pattern,strength:crownStrength[layer===leaf?2:3]})
      }
    }
    return {points,arms:points.filter(p=>p.wood),w:max(-detail.min[0],detail.max[0]),d:max(-detail.min[2],detail.max[2]),
      lo:min(leaf.min[1],detail.min[1]),hi:max(leaf.max[1],detail.max[1])}
  })
}

// Closest approach between a swept point and a finite branch segment.
// Includes the endcaps and degenerates to point/line at zero velocity.
export function nearBranch(q,x,y,z,dx,dy,dz,extra,out){
  const a=x-q.x,b=y-q.y,c=z-q.z
  const u=q.u,v=q.v,w=q.w
  const r=q.radius+extra
  const dd=dx*dx+dy*dy+dz*dz
  const ab=a*u+b*v+c*w
  const ac=a*dx+b*dy+c*dz
  const bc=u*dx+v*dy+w*dz
  const det=q.dd*dd-bc*bc
  let t=det>1e-12?unit((bc*ab-q.dd*ac)/det):0
  const h=(ab+t*bc)/q.dd
  if(h<0||h>1||det<=1e-12)t=unit((unit(h)*bc-ac)/max(dd,1e-12))
  const u0=unit((ab+t*bc)/q.dd)
  const i=a+dx*t-u*u0,j=b+dy*t-v*u0,k=c+dz*t-w*u0
  const d=i*i+j*j+k*k
  if(d>r*r)return false
  if(out){
    out.x=q.x+u0*u;out.y=q.y+u0*v;out.z=q.z+u0*w
    out.along=t;out.depth=1-sqrt(d)/r
  }
  return true
}

// First entry on the near half of the swept capsule. Distance to a
// segment is convex along the sweep, including both rounded ends.
// Keep this refinement for actual hits only. Save the velocity normal
// to the branch, so a fast skim along a bough transfers little energy.
export function branchEntry(out,q,x,y,z,dx,dy,dz,radius,dt){
  const a=x-q.x,b=y-q.y,c=z-q.z
  const root=(a*q.u+b*q.v+c*q.w)/q.dd
  const slope=(dx*q.u+dy*q.v+dz*q.w)/q.dd
  const r2=(q.radius+radius)**2
  let lo=0,hi=out.along,t=0
  for(let j=0;j<10;j++){
    const f=unit(root+slope*t)
    const u=a+dx*t-q.u*f,v=b+dy*t-q.v*f,w=c+dz*t-q.w*f
    if(u*u+v*v+w*w<=r2)hi=t
    else lo=t
    if(!hi)break
    t=(lo+hi)*.5
  }
  const at=unit(root+slope*hi)
  let u=a+dx*hi-q.u*at,v=b+dy*hi-q.v*at,w=c+dz*hi-q.w*at
  if(u*u+v*v+w*w<1e-12){u=-dx;v=-dy;w=-dz}
  const inv=1/max(1e-7,sqrt(u*u+v*v+w*w))
  out.entry=hi
  out.nx=u*inv;out.ny=v*inv;out.nz=w*inv
  out.closing=max(0,-(out.nx*dx+out.ny*dy+out.nz*dz))/dt
  out.relative=hypot(dx,dy,dz)/dt
  out.thickness=q.radius
  return out
}

function gapAt(t,p,ax,ay,az,vx,vy,vz,ux,uy,uz){
  const a=ax+t*vx,b=ay+t*vy,c=az+t*vz
  const u=p.u+t*ux,v=p.v+t*uy,w=p.w+t*uz
  const h=unit((a*u+b*v+c*w)/max(1e-12,u*u+v*v+w*w))
  return (a-h*u)**2+(b-h*v)**2+(c-h*w)**2
}
function capEntry(x,y,z,vx,vy,vz,limit){
  const a=vx*vx+vy*vy+vz*vz,b=x*vx+y*vy+z*vz
  const c=x*x+y*y+z*z-limit
  const disc=b*b-a*c
  if(b>=0||disc<0)return 2
  return c/(sqrt(disc)-b)
}
// Slide along the segment while it is rotating to estimate penetration.
// Only after a confirmed hit. Bracket the closest pass before refining.
function penetration(out,t,d,size,p,ax,ay,az,vx,vy,vz,ux,uy,uz){
  const step=(1-t)*.125
  let at=t
  for(let k=1;k<=8;k++){
    const f=t+k*step
    const r=gapAt(f,p,ax,ay,az,vx,vy,vz,ux,uy,uz)
    if(r<d){d=r;at=f}
  }
  let lo=max(t,at-step),hi=min(1,at+step)
  const phi=.61803398875
  let u=hi-(hi-lo)*phi,v=lo+(hi-lo)*phi
  let a=gapAt(u,p,ax,ay,az,vx,vy,vz,ux,uy,uz)
  let b=gapAt(v,p,ax,ay,az,vx,vy,vz,ux,uy,uz)
  for(let i=0;i<15;i++){
    if(a<=b){
      hi=v;v=u;b=a;u=hi-(hi-lo)*phi
      a=gapAt(u,p,ax,ay,az,vx,vy,vz,ux,uy,uz)
    }else{
      lo=u;u=v;a=b;v=lo+(hi-lo)*phi
      b=gapAt(v,p,ax,ay,az,vx,vy,vz,ux,uy,uz)
    }
  }
  out.depth=max(0,1-sqrt(min(a,b,d))/size)
  out.along=d<=min(a,b)?at:a<b?u:v
}

// Sweep against both poses of the segment. At the closest point on the
// old pose, a plane normal to the separation vector holds the whole
// branch on its far side. No hit is possible until at least one endpoint
// reaches the margin. Advance to that instant, then refine the plane.
// This also handles an unloaded twig springing back onto a stationary tip.
export function movingEntry(out,q,old,x,y,z,dx,dy,dz,radius,dt){
  const ax=x-old.x,ay=y-old.y,az=z-old.z
  const vx=dx-(q.x-old.x),vy=dy-(q.y-old.y),vz=dz-(q.z-old.z)
  const ux=q.u-old.u,uy=q.v-old.v,uz=q.w-old.w
  const size=radius+q.radius,limit=(size+1e-8)**2
  let t=0
  for(let j=0;j<=10;j++){
    const u=old.u+t*ux,v=old.v+t*uy,w=old.w+t*uz
    let a=ax+t*vx,b=ay+t*vy,c=az+t*vz
    const h=unit((a*u+b*v+c*w)/max(1e-12,u*u+v*v+w*w))
    a-=h*u;b-=h*v;c-=h*w
    const d=a*a+b*b+c*c
    if(d<=limit){
      const rx=vx-h*ux,ry=vy-h*uy,rz=vz-h*uz
      // Keep the normal at first contact. Attach the spring to that
      // material point in its displayed pose at the end of the step.
      penetration(out,t,d,size,old,ax,ay,az,vx,vy,vz,ux,uy,uz)
      out.entry=t
      out.x=q.x+h*q.u;out.y=q.y+h*q.v;out.z=q.z+h*q.w
      if(d<1e-12){a=-rx;b=-ry;c=-rz}
      const inv=1/max(1e-7,sqrt(a*a+b*b+c*c))
      out.nx=a*inv;out.ny=b*inv;out.nz=c*inv
      out.closing=max(0,-(rx*out.nx+ry*out.ny+rz*out.nz))/dt
      out.relative=hypot(rx,ry,rz)/dt
      out.thickness=q.radius
      return true
    }
    const advance=max(0,a*ux+b*uy+c*uz)-(a*vx+b*vy+c*vz)
    if(advance<=0)return false
    if(j===9){
      // At a grazing angle the remote end can approach the plane much
      // faster than the point beside the feather. Bracket that shallow
      // minimum directly and bisect on its near side.
      penetration(out,t,d,size,old,ax,ay,az,vx,vy,vz,ux,uy,uz)
      // A rotating tip can enter and leave before a second contact
      // farther up the same branch. Keep that first rounded crossing.
      const root=capEntry(ax,ay,az,vx,vy,vz,size*size)
      const tip=capEntry(ax-old.u,ay-old.v,az-old.w,vx-ux,vy-uy,vz-uz,size*size)
      let hi=min(out.along,root,tip)
      if(gapAt(hi,old,ax,ay,az,vx,vy,vz,ux,uy,uz)>limit)return false
      for(let k=0;k<19;k++){
        const mid=(t+hi)*.5
        if(gapAt(mid,old,ax,ay,az,vx,vy,vz,ux,uy,uz)<=limit)hi=mid
        else t=mid
      }
      t=hi
      continue
    }
    t+=(d-size*sqrt(d))/advance
    if(t>1.000001)return false
    t=min(1,t)
  }
  return false
}

export function boughs(){
  const spray=leaflets(),box={}
  const pool=[],out={},tip={},old={},events=new Float32Array(24)
  const leaf={},limb={}
  const body={p:{x:0,y:0,z:0},speed:0}
  const prior={p:{x:0,y:0,z:0},speed:0}
  const start={p:{x:0,y:0,z:0},rig:null}
  let pending=false
  let count=0,offset=0
  function gather(objects,s,dt,time){
    count=0;pending=false
    offset=time-dt-s.elapsed
    const {p}=s,reach=1.73+dt*(s.speed+3)
    const spring=s.lastBrush&&s.elapsed-s.lastBrush.at<.89?1.2:0
    for(const o of objects){
      const box=o.grove?.bounds
      if(!box)continue
      const {x,y,z,w,h,d,type,shape}=o.grove
      // First bound the rest shape. Within a frame a spray may move
      // under the wind, the passing body, or the previous contact.
      const range=reach+.04*max(w,h,d)+.19+spring
      if(box.x0>p.x+range||box.x1<p.x-range||box.z0>p.z+range||box.z1<p.z-range||
        box.lo>p.y+range||box.hi<p.y-range)continue
      const c=o.c,r=o.s
      for(let index=0;index<shape.points.length;index++){
        const piece=shape.points[index]
        const {root:a,tip:b,wood}=piece
        const u=a[0]*w,v=a[2]*d
        const da=(b[0]-a[0])*w,db=(b[2]-a[2])*d
        const q=pool[count]??={}
        q.x=x+c*u+r*v;q.y=y+h*a[1];q.z=z+c*v-r*u
        q.u=c*da+r*db;q.v=h*(b[1]-a[1]);q.w=c*db-r*da
        q.dd=max(.0000001,q.u*q.u+q.v*q.v+q.w*q.w)
        q.radius=piece.radius*(w+d)*.5+(wood?.011:.017)
        if(piece.pattern){
          placeStrip(q,piece.box,o)
          const d=reach+spring
          if(q.x0>p.x+d||q.x1<p.x-d||q.y0>p.y+d||q.y1<p.y-d||q.z0>p.z+d||q.z1<p.z-d)continue
        }else if(!nearBranch(q,p.x,p.y,p.z,0,0,0,range))continue
        q.wood=wood;q.type=type;q.tree=o;q.piece=piece;q.index=index
        count++
      }
    }
  }
  // Record the start of a force step. Once the new palette has been
  // posed and flexed the two ends describe a moving wrist, even in a
  // bank, a rapid tuck or a return stroke that crosses the same twig.
  function begin(s,rig,dt,palette){
    pending=count>0&&!(s.elapsed<s.leafTime&&s.elapsed<s.branchTime)
    if(!pending)return
    if(start.rig?.length!==rig.length)start.rig=new Float32Array(rig.length)
    start.rig.set(rig)
    start.dt=dt
    start.p.x=s.p.x;start.p.y=s.p.y;start.p.z=s.p.z
    prior.p.x=palette?.[12]??s.p.x
    prior.p.y=palette?.[13]??s.p.y
    prior.p.z=palette?.[14]??s.p.z
    prior.speed=s.speed
  }
  function finish(s,rig,report,palette){
    if(!pending)return
    pending=false
    sweep(s,start.rig,report,rig,palette)
  }
  function check(q,side,x,y,z,dx,dy,dz,radius,dt){
    if(!nearBranch(q,x,y,z,dx,dy,dz,radius+q.motion,out))return
    const best=q.wood?limb:leaf
    if(q.motion){
      if(!movingEntry(out,q,old,x,y,z,dx,dy,dz,radius,dt))return
    }else branchEntry(out,q,x,y,z,dx,dy,dz,radius,dt)
    // A spray can take longer to leave than the pause between brushes.
    // A departing feather cannot start a second inward impulse.
    if(out.entry===0&&out.closing<.08)return
    if(out.entry>best.entry+.001)return
    if(out.entry>=best.entry-.001&&out.closing<=best.closing)return
    Object.assign(best,out)
    best.side=side;best.species=q.type;best.index=q.index
    best.probe=best.support=undefined
    best.treeX=q.tree.grove.x;best.treeZ=q.tree.grove.z
  }
  function send(s,kind,q,report){
    report(s,kind,q.side,q.x,q.y,q.z,q.depth,q.species,false,q)
  }
  function sweep(s,rig,report,next=null,palette){
    if(!count)return
    const p=next?start.p:s.p
    const dx=next?s.p.x-p.x:s.dx,dy=next?s.p.y-p.y:s.dy,dz=next?s.p.z-p.z:s.dz
    const dt=max(.00001,(next&&start.dt)||hypot(dx,dy,dz)/max(.1,s.speed))
    if(s.elapsed<s.leafTime&&s.elapsed<s.branchTime)return
    leaf.entry=limb.entry=2
    const n=rig.length
    const time=s.elapsed+offset
    bendHistory(events,0,s,time)
    body.p.x=palette?.[12]??p.x+dx
    body.p.y=palette?.[13]??p.y+dy
    body.p.z=palette?.[14]??p.z+dz
    body.speed=s.speed
    let previous=null,drive=0,then=0,r2=.05
    for(let i=0;i<n;i+=3){
      r2=max(r2,rig[i]*rig[i]+rig[i+1]*rig[i+1]+rig[i+2]*rig[i+2])
      if(next)r2=max(r2,next[i]*next[i]+next[i+1]*next[i+1]+next[i+2]*next[i+2])
    }
    const reach=sqrt(r2)+.103
    if(next)sweptBox(box,p,s.p,rig,next,events,time-dt)
    for(let j=0;j<count;j++){
      const q=pool[j]
      if(q.wood?s.elapsed<s.branchTime:s.elapsed<s.leafTime)continue
      const o=q.tree,piece=q.piece
      if(o!==previous){
        drive=crownWind(o.grove,time)
        if(next)then=crownWind(o.grove,time-dt)
        previous=o
      }
      if(next&&piece.pattern){
        if(q.x0>box.x1||q.x1<box.x0||q.y0>box.y1||q.y1<box.y0||q.z0>box.z1||q.z1<box.z0)continue
        spray(leaf,q,p,dx,dy,dz,rig,next,prior,body,then,drive,time,dt,events)
        continue
      }
      windPoint(q,piece.root,o,drive,time,body,events,piece.strength)
      windPoint(tip,piece.tip,o,drive,time,body,events,piece.strength)
      q.u=tip.x-q.x;q.v=tip.y-q.y;q.w=tip.z-q.z
      q.dd=max(.0000001,q.u*q.u+q.v*q.v+q.w*q.w)
      q.motion=0
      if(next){
        windPoint(old,piece.root,o,then,time-dt,prior,events,piece.strength)
        windPoint(tip,piece.tip,o,then,time-dt,prior,events,piece.strength)
        old.u=tip.x-old.x;old.v=tip.y-old.y;old.w=tip.z-old.z
        const base=(q.x-old.x)**2+(q.y-old.y)**2+(q.z-old.z)**2
        const end=(q.x+q.u-tip.x)**2+(q.y+q.v-tip.y)**2+(q.z+q.w-tip.z)**2
        q.motion=sqrt(max(base,end))
      }
      if(!nearBranch(q,p.x,p.y,p.z,dx,dy,dz,reach+q.motion))continue
      check(q,0,p.x,p.y,p.z,dx,dy,dz,q.wood?.21:.147,dt)
      for(let i=0;i<n;i+=3){
        const x=p.x+rig[i],y=p.y+rig[i+1],z=p.z+rig[i+2]
        const u=next?dx+next[i]-rig[i]:dx,v=next?dy+next[i+1]-rig[i+1]:dy,w=next?dz+next[i+2]-rig[i+2]:dz
        check(q,i<n/2?-1:1,x,y,z,u,v,w,q.wood?.098:.071,dt)
      }
    }
    // A solid limb checks the wing before it reaches the leaves behind
    // it. A spray encountered first can brush the wing on the way in.
    if(leaf.entry<=1&&leaf.entry<=limb.entry)send(s,'leaves',leaf,report)
    if(limb.entry<=1)send(s,'branch',limb,report)
  }
  return {gather,sweep,begin,finish}
}

// Three impulses cover the space behind the wing at flying speed. All
// views get the same timestamps, even if the simulation is in slow motion.
export function bendHistory(frame,start,s,time){
  frame.fill(0,start,start+24)
  const events=s.moments
  if(!events)return
  let k=start
  for(let i=events.length-1;i>=0&&k<start+24;i--){
    const e=events[i],age=s.elapsed-e.at
    if(age>.89)break
    if(e.kind!=='branch'&&e.kind!=='leaves'&&e.kind!=='cloth')continue
    const length=max(.1,hypot(e.vx,e.vy,e.vz))
    const strength=e.force===undefined?.71+.29*e.depth:.21+.79*e.force
    const gain=(e.kind==='cloth'?.77:e.kind==='branch'?.49:.308)*min(1,length/17)*strength
    frame[k]=e.x;frame[k+1]=e.y;frame[k+2]=e.z;frame[k+3]=time-age
    // A tied net swings as one piece. Above two the drive carries
    // speed, so the free hem can follow the wing through a fast pass.
    // Crosswise contact also pushes the branch away from the wing.
    const cross=e.kind==='branch'?.38:.19
    let x=e.vx/length,y=e.vy/length,z=e.vz/length
    if(e.nx!==undefined){
      x-=e.nx*cross;y-=e.ny*cross;z-=e.nz*cross
      const normal=max(.1,hypot(x,y,z))
      x/=normal;y/=normal;z/=normal
    }
    frame[k+4]=x;frame[k+5]=y;frame[k+6]=z;frame[k+7]=e.net?2+length:gain
    k+=8
  }
}
