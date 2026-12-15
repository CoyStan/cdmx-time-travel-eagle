// Time of first contact between one moving sphere and a static mesh.
// The sphere starts at the origin. Test the face offset in the direction
// of approach, the three edge cylinders and their spherical endpoints.
// This also works for the inner glaze of an open pot.
const {abs,min,max,sqrt,hypot}=Math
const eps=1e-11

function offer(ray,t,hx,hy,hz,nx,ny,nz){
  const amount=-(ray.dx*nx+ray.dy*ny+ray.dz*nz)
  if(amount<=eps||t<0||t>ray.t||t===ray.t&&amount<=ray.approach)return
  ray.t=t
  ray.approach=amount
  ray.hx=hx;ray.hy=hy;ray.hz=hz
  ray.nx=nx;ray.ny=ny;ray.nz=nz
  ray.triangle=ray.index
}

function edge(ray,x,y,z,u,v,w){
  const {dx,dy,dz,r2,dd}=ray
  const a=x*dx+y*dy+z*dz,b=x*x+y*y+z*z-r2
  // Start vertex of the segment. Its end belongs to the next one.
  if(a>eps){
    const disc=a*a-dd*b
    if(disc>=0){
      const t=max(0,(a-sqrt(disc))/dd)
      if(t<=ray.t){
        const nx=t*dx-x,ny=t*dy-y,nz=t*dz-z
        const s=1/max(eps,hypot(nx,ny,nz))
        offer(ray,t,x,y,z,nx*s,ny*s,nz*s)
      }
    }
  }
  const length=u*u+v*v+w*w
  if(length<eps)return
  const start=-(x*u+y*v+z*w)/length,rate=(dx*u+dy*v+dz*w)/length
  const end=start+rate*ray.t
  if(max(start,end)<0||min(start,end)>1)return
  const cx=x+start*u,cy=y+start*v,cz=z+start*w
  const vx=dx-rate*u,vy=dy-rate*v,vz=dz-rate*w
  const speed=vx*vx+vy*vy+vz*vz
  const approach=cx*vx+cy*vy+cz*vz
  if(speed<eps||approach<=eps)return
  const disc=approach*approach-speed*(cx*cx+cy*cy+cz*cz-r2)
  if(disc<0)return
  const t=max(0,(approach-sqrt(disc))/speed),along=start+t*rate
  if(t>ray.t||along<0||along>1)return
  const nx=t*vx-cx,ny=t*vy-cy,nz=t*vz-cz
  const s=1/max(eps,hypot(nx,ny,nz))
  offer(ray,t,x+along*u,y+along*v,z+along*w,nx*s,ny*s,nz*s)
}

export function triangle(ray,ax,ay,az,bx,by,bz,cx,cy,cz){
  if(min(ax,bx,cx)>ray.x1||max(ax,bx,cx)<ray.x0||
     min(ay,by,cy)>ray.y1||max(ay,by,cy)<ray.y0||
     min(az,bz,cz)>ray.z1||max(az,bz,cz)<ray.z0)return
  const ux=bx-ax,uy=by-ay,uz=bz-az
  const vx=cx-ax,vy=cy-ay,vz=cz-az
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
  const square=nx*nx+ny*ny+nz*nz
  const {dx,dy,dz}=ray
  if(square>1e-19){
    const len=sqrt(square),r=len*ray.r
    const h=ax*nx+ay*ny+az*nz,rate=dx*nx+dy*ny+dz*nz
    const last=h-ray.t*rate
    if(min(h,last)>r||max(h,last)<-r)return
    if(rate*h>0){
      const sign=h>0?1:-1
      const t=max(0,(h-sign*r)/rate)
      if(t<=ray.t){
        const x=t*dx-ax,y=t*dy-ay,z=t*dz-az
        const u=(y*vz-z*vy)*nx+(z*vx-x*vz)*ny+(x*vy-y*vx)*nz
        const v=(uy*z-uz*y)*nx+(uz*x-ux*z)*ny+(ux*y-uy*x)*nz
        if(min(u,v)>=0&&u+v<=square){
          const q=(h-t*rate)/square,n=-sign/len
          offer(ray,t,t*dx+nx*q,t*dy+ny*q,t*dz+nz*q,nx*n,ny*n,nz*n)
          return
        }
      }
    }
  }
  edge(ray,ax,ay,az,ux,uy,uz)
  edge(ray,bx,by,bz,cx-bx,cy-by,cz-bz)
  edge(ray,cx,cy,cz,-vx,-vy,-vz)
}

export function cast(ray,dx,dy,dz,r,limit=1){
  ray.dx=dx;ray.dy=dy;ray.dz=dz;ray.dd=dx*dx+dy*dy+dz*dz
  ray.t=limit;ray.r=r;ray.r2=r*r;ray.approach=0
  ray.x0=min(0,dx*limit)-r;ray.x1=max(0,dx*limit)+r
  ray.y0=min(0,dy*limit)-r;ray.y1=max(0,dy*limit)+r
  ray.z0=min(0,dz*limit)-r;ray.z1=max(0,dz*limit)+r
  return ray
}

// Work in rotated world metres. The actual object scales can be very
// different on each axis. A sphere stays a sphere in this frame.
export function hitPart(ray,p,faces,part,site,x,y,z){
  const {w,h,d}=site
  if((part.x-part.w)*w-x>ray.x1+.00011||(part.x+part.w)*w-x<ray.x0-.00011||
     (part.y-part.h)*h-y>ray.y1+.00011||(part.y+part.h)*h-y<ray.y0-.00011||
     (part.z-part.d)*d-z>ray.z1+.00011||(part.z+part.d)*d-z<ray.z0-.00011)return
  for(let j=part.start;j<part.end;j+=3){
    const a=3*faces[j],b=3*faces[j+1],c=3*faces[j+2]
    ray.index=j
    triangle(ray,p[a]*w-x,p[a+1]*h-y,p[a+2]*d-z,p[b]*w-x,p[b+1]*h-y,p[b+2]*d-z,
      p[c]*w-x,p[c+1]*h-y,p[c+2]*d-z)
  }
}
