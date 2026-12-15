// Collision samples for the transparent parts of the crown. The texture
// pattern and rows per card determine barycentric coordinates once per
// species, independent of tree placement and flight.
import {leafMask} from './leaf-mask.js'
import {windPoint} from './foliage.js'
const {max,min,sqrt,floor,abs}=Math
const cache=new Map()
export function stripBox(strip){
  const box=[]
  for(let d=0;d<3;d++){
    const points=strip.map(p=>p[d])
    const a=min(...points),b=max(...points)
    box.push((a+b)*.5,(b-a)*.5)
  }
  return box
}
// Transform the local box once at gather. The margins cover wind
// and the near-field wash. The spring envelope varies with strike time.
export function placeStrip(q,box,o){
  const {w,h,d,x,y,z}=o.grove,{c,s}=o
  const X=x+c*w*box[0]+s*d*box[4],Y=y+h*box[2],Z=z+c*d*box[4]-s*w*box[0]
  const pad=.038*max(w,h,d)+.188
  const U=abs(c)*w*box[1]+abs(s)*d*box[5]+pad,V=h*box[3]+pad,W=abs(s)*w*box[1]+abs(c)*d*box[5]+pad
  q.x0=X-U;q.x1=X+U;q.y0=Y-V;q.y1=Y+V;q.z0=Z-W;q.z1=Z+W
}
export function sweptBox(box,start,end,rig,next,events,then){
  let expand=0
  for(let i=0;i<24&&events[i+7]>0;i+=8){
    const code=events[i+7]
    const drive=code>=2?min(1,(code-2)/17):code
    expand+=1.751*drive*Math.exp(-5.69*max(0,then-events[i+3]-.086))
  }
  let x0=min(start.x,end.x)-.147,y0=min(start.y,end.y)-.147,z0=min(start.z,end.z)-.147
  let x1=max(start.x,end.x)+.147,y1=max(start.y,end.y)+.147,z1=max(start.z,end.z)+.147
  for(let i=0;i<rig.length;i+=3){
    const a=start.x+rig[i],b=start.y+rig[i+1],c=start.z+rig[i+2]
    const u=end.x+next[i],v=end.y+next[i+1],w=end.z+next[i+2]
    x0=min(x0,a-.071,u-.071);y0=min(y0,b-.071,v-.071);z0=min(z0,c-.071,w-.071)
    x1=max(x1,a+.071,u+.071);y1=max(y1,b+.071,v+.071);z1=max(z1,c+.071,w+.071)
  }
  box.x0=x0-expand;box.y0=y0-expand;box.z0=z0-expand
  box.x1=x1+expand;box.y1=y1+expand;box.z1=z1+expand
}

export function leafPattern(tile,n){
  const key=tile+n*16
  if(cache.has(key))return cache.get(key)
  const mask=atob(leafMask[tile])
  const samples=new Float32Array(mask.length*3)
  const columns=n===12?3:2
  for(let i=0,j=0;i<mask.length;i+=2,j+=6){
    const x=(mask.charCodeAt(i)+.5)/256*(columns-1)
    const y=(mask.charCodeAt(i+1)+.5)/256*(n/columns-1)
    const row=floor(y),v=y-row,column=floor(x),u=x-column
    // Follow the diagonal inside either half of the cupped shoot.
    const first=columns*row+column
    samples[j]=first
    samples[j+1]=first+columns+1
    samples[j+2]=first+(u>=v?1:columns)
    samples[j+3]=1-max(u,v)
    samples[j+4]=min(u,v)
    samples[j+5]=abs(u-v)
  }
  cache.set(key,samples)
  return samples
}

// Both tips move during the step. Test the relative sweep against one
// point on an opaque leaflet. The same material point anchors its spring.
export function touchLeaf(out,x,y,z,dx,dy,dz,r,dt){
  const a=dx*dx+dy*dy+dz*dz
  const b=x*dx+y*dy+z*dz
  if(b>=0||a<1e-13)return false
  const c=x*x+y*y+z*z-r*r
  const h=b*b-a*c
  if(h<0)return false
  const t=c>0?c/(sqrt(h)-b):0
  if(t>1||t>out.entry+.001)return false
  const nx=x+dx*t,ny=y+dy*t,nz=z+dz*t
  const inv=1/max(.0000001,sqrt(nx*nx+ny*ny+nz*nz))
  const closing=max(0,-(nx*dx+ny*dy+nz*dz)*inv/dt)
  if((!t&&closing<.08)||(t>=out.entry-.001&&closing<=out.closing))return false
  const f=min(1,-b/a)
  out.depth=1-sqrt(max(0,c+r*r+f*(2*b+f*a)))/r
  out.entry=t;out.along=f
  out.nx=nx*inv;out.ny=ny*inv;out.nz=nz*inv
  out.closing=closing;out.relative=sqrt(a)/dt
  return true
}

// Cull the moving strip and the feather cloud before fetching individual
// samples. Keep all coordinates relative to the bird at their own time.
export function leaflets(){
  const pos=new Float64Array(12*6),a={},b={}
  const ids=[]
  return function check(out,q,p,dx,dy,dz,rig,next,prior,body,then,drive,time,dt,events){
    const {strip,pattern,strength}=q.piece,o=q.tree
    const x=p.x+dx,y=p.y+dy,z=p.z+dz
    let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
    for(let i=0,j=0;i<strip.length;i++,j+=6){
      windPoint(a,strip[i],o,then,time-dt,prior,events,strength)
      windPoint(b,strip[i],o,drive,time,body,events,strength)
      const u=pos[j]=a.x-p.x,v=pos[j+1]=a.y-p.y,w=pos[j+2]=a.z-p.z
      const l=pos[j+3]=b.x-x,m=pos[j+4]=b.y-y,n=pos[j+5]=b.z-z
      x0=min(x0,u,l);x1=max(x1,u,l)
      y0=min(y0,v,m);y1=max(y1,v,m)
      z0=min(z0,w,n);z1=max(z1,w,n)
    }
    let count=0
    for(let i=-3;i<rig.length;i+=3){
      const r=i<0?.147:.071
      const ax=i<0?0:rig[i],ay=i<0?0:rig[i+1],az=i<0?0:rig[i+2]
      const bx=i<0?0:next[i],by=i<0?0:next[i+1],bz=i<0?0:next[i+2]
      if(max(ax,bx)<x0-r||min(ax,bx)>x1+r||
        max(ay,by)<y0-r||min(ay,by)>y1+r||max(az,bz)<z0-r||min(az,bz)>z1+r)continue
      const v=ids[count++]??={}
      v.side=i<0?0:i<rig.length/2?-1:1;v.id=i/3
      v.x=ax;v.y=ay;v.z=az;v.u=bx-ax;v.v=by-ay;v.w=bz-az
      v.loX=min(ax,bx)-r;v.hiX=max(ax,bx)+r
      v.loY=min(ay,by)-r;v.hiY=max(ay,by)+r
      v.loZ=min(az,bz)-r;v.hiZ=max(az,bz)+r
    }
    if(!count)return
    for(let j=0;j<pattern.length;j+=6){
      const i=pattern[j]*6,k=pattern[j+1]*6,l=pattern[j+2]*6
      const u=pattern[j+3],v=pattern[j+4],w=pattern[j+5]
      const ax=pos[i]*u+pos[k]*v+pos[l]*w,ay=pos[i+1]*u+pos[k+1]*v+pos[l+1]*w,az=pos[i+2]*u+pos[k+2]*v+pos[l+2]*w
      const bx=pos[i+3]*u+pos[k+3]*v+pos[l+3]*w,by=pos[i+4]*u+pos[k+4]*v+pos[l+4]*w,bz=pos[i+5]*u+pos[k+5]*v+pos[l+5]*w
      const x0=min(ax,bx),x1=max(ax,bx),y0=min(ay,by),y1=max(ay,by),z0=min(az,bz),z1=max(az,bz)
      for(let i=0;i<count;i++){
        const a=ids[i]
        if(a.loZ>z1||a.hiZ<z0||a.loX>x1||a.hiX<x0||a.loY>y1||a.hiY<y0)continue
        if(!touchLeaf(out,a.x-ax,a.y-ay,a.z-az,a.u+ax-bx,a.v+ay-by,a.w+az-bz,a.side?.071:.147,dt))continue
        out.x=x+bx;out.y=y+by;out.z=z+bz
        out.side=a.side;out.species=q.type;out.index=q.index
        out.probe=j/6;out.support=a.id
        out.treeX=o.grove.x;out.treeZ=o.grove.z;out.thickness=q.radius
      }
    }
  }
}
