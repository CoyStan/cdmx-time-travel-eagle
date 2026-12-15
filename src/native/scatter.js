// Rigid fragments keep their own centre, tint and surface. Record a
// short sequence of ballistic arcs once on impact. The replay can read
// the same bounce at any time, including before a backwards seek.
import {turn,dot} from './pieces.js'
import {support,intersect} from './clearance.js'
import {smooth} from './math.js'
const {min,max,abs,hypot,sin,cos,sqrt,exp,atan2,PI}=Math
const damp=(k,t)=>-Math.expm1(-k*t)/k
const settle=(w,spin,end,b,f,initial=0)=>{
  // Choose the final whole turn once. Choosing it again each frame
  // can flip a tumbling shard as it crosses the back of the circle.
  const final=initial+w*end
  return (initial+w*spin)*(1-f)+f*(final+atan2(sin(b-final),cos(b-final)))
}

// Choose a stable orientation from actual face normals. A tall flake of
// slipped clay settles on its side. Its lowest real corner sits on the
// ground even when the original artist transform has unequal scales.
export function restingShape(site,q,loose){
  const {p,faces}=site.form
  const {w,h,d}=site
  const best={width:Infinity,pitch:0,roll:0,y:0}
  const attempt=(x,y,z)=>{
    const k=hypot(x,y,z)
    if(k<1e-11)return
    const inv=(y<0?-1:1)/k
    const a=x*inv,b=y*inv,c=z*inv
    const offset=a*w*q.x+b*h*q.y+c*d*q.z
    let low=Infinity,high=-Infinity
    for(let i=q.start;i<q.end;i++){
      const j=faces[i]*3,v=p[j]*w*a+p[j+1]*h*b+p[j+2]*d*c-offset
      low=min(low,v);high=max(high,v)
      if(high-low>=best.width)return
    }
    best.width=high-low
    best.pitch=atan2(-c,hypot(a,b))
    best.roll=atan2(a,b)
    best.y=max(.002,-low)
  }
  attempt(0,1,0)
  if(loose){
    attempt(0,0,1);attempt(1,0,0)
    const step=max(1,Math.floor((q.end-q.start)/21))*3
    for(let i=q.start;i<q.end;i+=step){
      const j=3*faces[i],k=3*faces[i+1],l=3*faces[i+2]
      const a=(p[k]-p[j])*w,b=(p[k+1]-p[j+1])*h,c=(p[k+2]-p[j+2])*d
      const x=(p[l]-p[j])*w,y=(p[l+1]-p[j+1])*h,z=(p[l+2]-p[j+2])*d
      attempt(b*z-c*y,c*x-a*z,a*y-b*x)
    }
  }
  return best
}

export function source(site,q){
  const px=site.x+site.c*site.w*q.x+site.s*site.d*q.z
  const py=site.y+site.h*q.y
  const pz=site.z-site.s*site.w*q.x+site.c*site.d*q.z
  return {px,py,pz}
}

function segment(x,y,z,vx,vy,vz,time,drag,spin,rate=1){
  return {x,y,z,vx,vy,vz,time,drag,spin,rate}
}
function arc(p,t){
  const h=t-p.time
  const k=damp(p.drag,h)
  return {x:p.x+k*p.vx,y:p.y+h*(p.vy-4.905*h),z:p.z+k*p.vz}
}

function bounce(q,near,restY,elastic,rng){
  const {arcs}=q,test={}
  let row=arcs[0],flips=0,ricochet=0
  const radius=min(.121,max(.009,restY*.7))
  // Sample the streets under the flight, then solve the crossing of
  // the support plane analytically. A shelf edge can turn a short hop
  // into a long fall into the lake. Timber and masonry deflect a throw.
  for(let t=0;t<4.2;){
    const last=t
    t+=.061
    const a=arc(row,last),b=arc(row,t)
    const floor=support(near,b.x,a.y+.022,b.z)
    const fall=t-row.time
    if(ricochet<3){
      test.at=1
      let nx=0,nz=0
      for(const o of near){
        if(o.hi<=min(a.y,b.y)-radius||o.lo>=max(a.y,b.y)+radius||
          o.x0>max(a.x,b.x)+radius||o.x1<min(a.x,b.x)-radius||
          o.z0>max(a.z,b.z)+radius||o.z1<min(a.z,b.z)-radius)continue
        const best=test.at
        if(!intersect(test,o,a.x,a.y,a.z,b.x-a.x,b.y-a.y,b.z-a.z,radius,radius))continue
        if(test.interior||test.ny||test.nx*row.vx+test.nz*row.vz>-.01){test.at=best;continue}
        nx=test.nx;nz=test.nz
      }
      if(nx||nz){
        const when=last+.061*test.at,dt=when-row.time
        const {x,y,z}=arc(row,when),k=exp(-row.drag*dt)*.77
        const impulse=(row.vx*nx+row.vz*nz)*1.38
        row=segment(x+nx*.002,y,z+nz*.002,k*(row.vx-nx*impulse),row.vy-9.81*dt,
          k*(row.vz-nz*impulse),when,row.drag+.46,row.spin+dt*row.rate,row.rate)
        arcs.push(row)
        t=when;ricochet++
        continue
      }
    }
    if(row.vy-9.81*fall>0||b.y>floor+restY)continue
    const d=sqrt(max(0,row.vy*row.vy+19.62*(row.y-floor-restY)))
    const dt=min(fall,max(.001,(row.vy+d)/9.81)),when=row.time+dt
    const {x,z}=arc(row,when)
    const k=exp(-row.drag*dt)
    const lift=d*elastic
    const spin=row.spin+dt*row.rate
    if(!flips)q.first=when
    flips++
    if(floor<=.03||lift<.46||flips===3){
      q.water=floor<=.03
      q.end=segment(x,floor+restY,z,row.vx*k,row.vy-9.81*dt,row.vz*k,when,
        q.water?6.39:11.7,spin)
      return
    }
    const xz=.47+.18*rng(),turn=(rng()-.5)*.35
    row=segment(x,floor+restY,z,k*(xz*row.vx-turn*row.vz),lift,k*(xz*row.vz+turn*row.vx),
      when,row.drag+.419,spin,1/(1+flips))
    arcs.push(row);t=when
  }
  q.end=segment(row.x,restY,row.z,0,0,0,row.time,10,row.spin)
  q.first??=row.time
}

export function toss(site,part,hit,rng,near){
  const {kind}=part,{px,py,pz}=source(site,part)
  const clay=kind==='clay',soft=kind==='flower'||kind==='herb'||kind==='cloth'
  const heavy=kind==='basket'||kind==='mat'||kind==='coil'
  const shape=restingShape(site,part,clay||soft||kind==='chile'||kind==='cob'||kind==='mat')
  const reach=hypot(px-hit.x,pz-hit.z,.76*(py-hit.y))
  const direct=.457+.543*exp(-1.86*reach)
  const force=(.36+.64*hit.force)*direct
  const weight=heavy?.677:soft?1.31:1
  const r=rng()*2*PI,scatter=weight*(.78+2.584*rng())*force
  const k=.105*force*min(1,38/max(.1,hypot(hit.vx,hit.vz)))
  const vx=(weight*k*hit.vx+scatter*cos(r))
  const vz=(weight*k*hit.vz+scatter*sin(r))
  const vy=(.529+weight*(.76+2.29*rng()))*force+.52*k*hit.vy
  const drag=soft?1.122:heavy?.247:.144
  const launch=segment(px,py,pz,vx,max(.27,vy),vz,0,drag,0)
  const speed=weight*(8.317+14.721*force)
  const q={part,shape,arcs:[launch],yaw:(rng()-.5)*speed,pitch:(rng()-.5)*speed,
    roll:(rng()-.5)*speed,start:hit.at+.012*rng()+.024*(1-direct),clay,soft}
  bounce(q,near,shape.y,clay?.316:soft?.081:heavy?.201:.428,rng)
  return q
}

// Supply the position and attitude at release when the source itself
// has pitched or rolled. A fragile vessel stops at its first landing.
// Its fragments can then start at the actual pose of the bowl.
export function pitchOut(part,shape,origin,launch,near,rng){
  const {x,y,z,pitch,roll}=origin
  const {start,drag,elastic,vx,vy,vz}=launch
  const q={part,shape,start,pitch0:pitch,roll0:roll,pitch:launch.pitch,
    yaw:launch.yaw,roll:launch.roll,clay:!!launch.clay,brittle:!!launch.brittle,
    arcs:[segment(x,y,z,vx,vy,vz,0,drag,0)]}
  bounce(q,near,shape.y,elastic,rng)
  return q
}

export function writePiece(out,j,site,part,px,py,pz,yaw,pitch,roll){
  turn(out,j,atan2(site.s,site.c)+yaw,pitch,roll,1)
  for(let i=j;i<j+12;i+=4){out[i]*=site.w;out[i+1]*=site.h;out[i+2]*=site.d}
  out[j+3]=px-dot(out,j,part.x,part.y,part.z)
  out[j+7]=py-dot(out,j+4,part.x,part.y,part.z)
  out[j+11]=pz-dot(out,j+8,part.x,part.y,part.z)
  out[j+12]=1
}

export function posePiece(out,j,site,q,time){
  const t=max(0,time-q.start),end=q.end
  const age=t-end.time
  if(q.water&&age>(q.clay?2.4:8.1)){out[j+12]=-1;return}
  let x,y,z,spin
  if(age>=0){
    const slide=damp(end.drag,age)
    x=end.x+slide*end.vx
    z=end.z+slide*end.vz
    y=end.y
    spin=end.spin+.184*slide
    if(q.water){
      y=q.clay?y-1.54*age-.637*age*age:.018+.032*sin(6*age)-smooth(6.5,8.1,age)
    }
  }else{
    let i=q.arcs.length-1
    while(i>0&&q.arcs[i].time>t)i--
    const last=q.arcs[i],pos=arc(last,t)
    x=pos.x;y=pos.y;z=pos.z
    spin=last.spin+(t-last.time)*last.rate
  }
  const f=q.brittle?0:smooth(q.first*.751,end.time+.138,t)
  writePiece(out,j,site,q.part,x,y,z,q.yaw*spin,settle(q.pitch,spin,end.spin,q.shape.pitch,f,q.pitch0),
    settle(q.roll,spin,end.spin,q.shape.roll,f,q.roll0))
}
