// Continuous contact against a triangle whose three vertices can all
// move differently over the force step. Work in metres relative to the
// probe. Barycentric weights identify the same material point at both
// ends of the step, even across a fold in a length of cloth.
const {min,max,sqrt}=Math
const clamp=t=>max(0,min(1,t))

function nearest(ray,ax,ay,az,bx,by,bz,cx,cy,cz){
  const x=bx-ax,y=by-ay,z=bz-az
  const p=cx-ax,q=cy-ay,r=cz-az
  const a=x*x+y*y+z*z,b=x*p+y*q+z*r,c=p*p+q*q+r*r
  const d=-ax*x-ay*y-az*z,e=-ax*p-ay*q-az*r
  const area=a*c-b*b
  if(area>1e-20){
    const u=(d*c-b*e)/area,v=(a*e-b*d)/area
    if(u>=0&&v>=0&&u+v<=1){ray.u=u;ray.v=v;return}
  }
  // A collapsed triangle and the folded edges of a ribbon are still
  // hittable. Include all three edge segments and their endpoints.
  const t=clamp(d/max(1e-21,a)),k=clamp(e/max(1e-21,c))
  const h=clamp((e-d+a-b)/max(1e-21,a+c-2*b))
  const ab=(ax+t*x)**2+(ay+t*y)**2+(az+t*z)**2
  const ac=(ax+k*p)**2+(ay+k*q)**2+(az+k*r)**2
  const bc=(bx+h*(cx-bx))**2+(by+h*(cy-by))**2+(bz+h*(cz-bz))**2
  if(bc<=min(ab,ac)){ray.u=1-h;ray.v=h}
  else if(ab<=ac){ray.u=t;ray.v=0}
  else{ray.u=0;ray.v=k}
}

// No part of the triangle can touch the sphere while every corner is
// on the far side of its separating plane. Move to the earliest instant
// any one of them crosses that plane and find the new closest point.
function plane(a,v,d){
  return v<0?(a-d)/-v:Infinity
}
export function movingFace(ray,x,y,z,previous,current,i,j,k){
  const ux=previous[i],uy=previous[i+1],uz=previous[i+2]
  const vx=previous[j],vy=previous[j+1],vz=previous[j+2]
  const wx=previous[k],wy=previous[k+1],wz=previous[k+2]
  const ex=current[i],ey=current[i+1],ez=current[i+2]
  const fx=current[j],fy=current[j+1],fz=current[j+2]
  const gx=current[k],gy=current[k+1],gz=current[k+2]
  if(min(ux,vx,wx,ex,fx,gx)>x+ray.x1||max(ux,vx,wx,ex,fx,gx)<x+ray.x0||
     min(uy,vy,wy,ey,fy,gy)>y+ray.y1||max(uy,vy,wy,ey,fy,gy)<y+ray.y0||
     min(uz,vz,wz,ez,fz,gz)>z+ray.z1||max(uz,vz,wz,ez,fz,gz)<z+ray.z0)return
  const {dx,dy,dz,r}=ray
  const au=ex-ux-dx,av=ey-uy-dy,aw=ez-uz-dz
  const bu=fx-vx-dx,bv=fy-vy-dy,bw=fz-vz-dz
  const cu=gx-wx-dx,cv=gy-wy-dy,cw=gz-wz-dz
  let t=0
  for(let n=0;n<=28;n++){
    const ax=ux+au*t-x,ay=uy+av*t-y,az=uz+aw*t-z
    const bx=vx+bu*t-x,by=vy+bv*t-y,bz=vz+bw*t-z
    const cx=wx+cu*t-x,cy=wy+cv*t-y,cz=wz+cw*t-z
    nearest(ray,ax,ay,az,bx,by,bz,cx,cy,cz)
    const b=ray.u,c=ray.v,a=1-b-c
    const p=a*ax+b*bx+c*cx,q=a*ay+b*by+c*cy,s=a*az+b*bz+c*cz
    const d=sqrt(p*p+q*q+s*s)
    if(d<=r+1e-8){
      const rx=a*au+b*bu+c*cu,ry=a*av+b*bv+c*cv,rz=a*aw+b*bw+c*cw
      const v=sqrt(rx*rx+ry*ry+rz*rz)
      if(v<1e-10)return
      const nx=d>1e-9?-p/d:rx/v,ny=d>1e-9?-q/d:ry/v,nz=d>1e-9?-s/d:rz/v
      const speed=nx*rx+ny*ry+nz*rz
      if(speed<1e-9||t===ray.t&&speed<=ray.approach)return
      ray.approach=speed;ray.t=t
      ray.nx=nx;ray.ny=ny;ray.nz=nz
      ray.hx=p+dx*t;ray.hy=q+dy*t;ray.hz=s+dz*t
      ray.mx=dx+rx;ray.my=dy+ry;ray.mz=dz+rz
      ray.triangle=ray.index
      return
    }
    t+=min(plane(ax*p+ay*q+az*s,au*p+av*q+aw*s,d*r),
      plane(bx*p+by*q+bz*s,bu*p+bv*q+bw*s,d*r),
      plane(cx*p+cy*q+cz*s,cu*p+cv*q+cw*s,d*r))
    if(t>ray.t+1e-10)return
    t=min(ray.t,t)
  }
}
