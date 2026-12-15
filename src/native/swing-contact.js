// CPU counterpart of tradeFrame and stallAir in rig.wgsl. Evaluate just
// the vertices in reach of a live probe, with matching wind and downwash.
// Both poses use the actual clock, including any time spent in focus.
import {drape,strandPose,sections} from './hanging.js'
import {movingFace} from './moving-mesh.js'
import {cast} from './swept-mesh.js'
import {dot} from './pieces.js'
import {sideStride} from './feathers.js'
const {max,min,sin,cos,exp}=Math

function point(pose,j,x,y,z,t){
  const a=dot(pose,j,x,y,z)+pose[j+3]
  return t?a+t*(dot(pose,j+40,x,y,z)+pose[j+43]-a):a
}

export function windPoint(out,i,form,site,g,active,pose,offset,time,bird){
  const raw=form.p,k=3*i
  const x=raw[k],y=raw[k+1],z=raw[k+2]
  const a=site.x+site.c*x*site.w+site.s*z*site.d
  const b=site.y+y*site.h
  const c=site.z-site.s*x*site.w+site.c*z*site.d
  let px=a,py=b,pz=c
  if(active){
    const {swing,pivot}=active
    const along=g.kind==='curtain'?(pivot.y-y)/pivot.length:
      g.kind==='cord'?(x-swing.lo)/swing.width:0
    const u=sections*min(1,max(0,along)),row=min(sections-1,Math.floor(u))
    const j=20*(row*2+offset)
    px=point(pose,j,x,y,z,u-row)
    py=point(pose,j+4,x,y,z,u-row)
    pz=point(pose,j+8,x,y,z,u-row)
  }
  const flex=form.flex[i]
  if(flex>.0001&&(!active||g.kind==='curtain')){
    const phase=.754*a+.681*b-1.027*c-1.781*time
    const rise=.371*sin(.169*a+.308*c-.675*time)
    const frequency=.643+.293*cos(phase*.262+time*.176)
    const gust=sin(phase+rise)+.457*sin(phase*2.691+b+rise)+.232*sin(4.236*phase+.36*a)
    const dx=a-bird.x,dy=b-bird.y,dz=c-bird.z
    const wash=exp(-.496*(dx*dx+dy*dy+dz*dz))*min(1,bird.speed/18)*.546
    const flow=gust*frequency+.526+rise
    px+=flex*(.098*flow+dx*wash)
    py+=flex*(.083*flow-.019+dy*wash)
    pz+=flex*(.128*flow+dz*wash)
  }
  out[k]=px;out[k+1]=py;out[k+2]=pz
}

// Scratch space belongs to one pilot. Unused groups do not allocate
// dynamic meshes or run the broad phase for individual moving vertices.
export function swinging(){
  const pose=new Float32Array(20*2*(sections+1)),ray={},oldBird={},nowBird={}
  let size=0,stamp=0,a,b,marked
  function motion(offset,site,group,row,t){
    if(!row||t<min(row.at,row.line?.at??Infinity)||t>=row.until)return
    if(group.kind==='strand')strandPose(pose,20*offset,site,row,t)
    else drape(pose,0,site,row,t,offset)
    return row
  }
  function before(state){
    const {x,y,z}=state.p
    oldBird.x=x;oldBird.y=y;oldBird.z=z;oldBird.speed=state.speed
  }
  function sweep(site,index,row,s,clock,dt,from,to){
    if(row&&!row.relay&&s.elapsed-row.at<.588)return
    const {form}=site,{faces}=form,g=form.groups[index]
    if(form.p.length>size){
      size=form.p.length
      a=new Float64Array(size);b=new Float64Array(size)
      marked=new Uint32Array(size/3)
    }
    const past=motion(0,site,g,row,s.elapsed-dt)
    const next=motion(1,site,g,row,s.elapsed)
    nowBird.x=s.p.x;nowBird.y=s.p.y;nowBird.z=s.p.z;nowBird.speed=s.speed
    let event
    stamp++
    for(const part of g.parts){
      if(row?.items[part.id])continue
      let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
      for(let k=part.start;k<part.end;k++){
        const i=faces[k],j=3*i
        if(marked[i]!==stamp){
          marked[i]=stamp
          windPoint(a,i,form,site,g,past,pose,0,clock-dt,oldBird)
          windPoint(b,i,form,site,g,next,pose,1,clock,nowBird)
        }
        x0=min(x0,a[j],b[j]);x1=max(x1,a[j],b[j])
        y0=min(y0,a[j+1],b[j+1]);y1=max(y1,a[j+1],b[j+1])
        z0=min(z0,a[j+2],b[j+2]);z1=max(z1,a[j+2],b[j+2])
      }
      for(let j=0;j<from.length;j+=3){
        const x=from[j],y=from[j+1],z=from[j+2]
        const wing=j>=9,radius=wing?.031:j===0?.101:j===3?.174:.145
        if(min(x,to[j])>x1+radius||max(x,to[j])<x0-radius||
          min(y,to[j+1])>y1+radius||max(y,to[j+1])<y0-radius||
          min(z,to[j+2])>z1+radius||max(z,to[j+2])<z0-radius)continue
        const dx=to[j]-x,dy=to[j+1]-y,dz=to[j+2]-z
        cast(ray,dx,dy,dz,radius,event?.time??1)
        for(let k=part.start;k<part.end;k+=3){
          ray.index=k
          movingFace(ray,x,y,z,a,b,3*faces[k],3*faces[k+1],3*faces[k+2])
        }
        if(!ray.approach||event&&ray.t===event.time&&ray.approach<=event.closing*dt)continue
        event={site,index,group:g,piece:part.id,material:part.kind,triangle:ray.triangle,
          side:wing?(j<9+sideStride?-1:1):0,probe:j/3,time:ray.t,
          x:x+ray.hx,y:y+ray.hy,z:z+ray.hz,nx:ray.nx,ny:ray.ny,nz:ray.nz,
          vx:(dx-ray.mx)/dt,vy:(dy-ray.my)/dt,vz:(dz-ray.mz)/dt,closing:ray.approach/dt,
          mx:ray.mx/dt,my:ray.my/dt,mz:ray.mz/dt}
      }
    }
    return event
  }
  return {before,sweep}
}
