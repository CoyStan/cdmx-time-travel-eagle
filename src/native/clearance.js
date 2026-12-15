// Detailed collision space for the free pilot and lens. The tour has a
// separate height map, with generous clearance for its guided line.
import {beam} from './stroke.js'
import {burden} from './loads.js'
import {random,smooth} from './math.js'
const {floor,cos,sin,max,min,sqrt,abs,PI}=Math
// Only real upright masonry and timber jetty faces. A waterline
// pier can have the very same edge as a house on the bank.
export const railFace=o=>o.kind==='wall'||o.kind==='quay'||o.kind==='pier'
export const mooring=o=>o.kind==='post'&&(o.pile||o.round)&&o.w<.183&&o.d<.183&&
  o.w>.046&&o.d>.046&&abs(o.w-o.d)<.018&&o.lo<2.48&&!o.leanX
const key=(x,z)=>x+z*4096
const size=8
function shape(x,y,z,w,h,d,kind,angle=0,round=false){
  const c=cos(angle),s=sin(angle)
  const ox=abs(c)*w+abs(s)*d,oz=abs(c)*d+abs(s)*w
  return {x,z,lo:y,hi:y+h,w,d,c,s,kind,round,
    x0:x-ox,x1:x+ox,z0:z-oz,z1:z+oz,stamp:0,dx:0,dz:0}
}

export function cover(){
  const cells=new Map()
  let stamp=0
  function add(a){
    for(let x=floor(a.x0/size);x<=floor(a.x1/size);x++){
      for(let z=floor(a.z0/size);z<=floor(a.z1/size);z++){
        const id=key(x,z)
        const list=cells.get(id)
        if(list)list.push(a)
        else cells.set(id,[a])
      }
    }
    return a
  }
  function bounds(x,z,X,Z,h,kind='wall'){
    return add(shape((x+X)*.5,-8,(z+Z)*.5,abs(X-x)*.5,h+8,abs(Z-z)*.5,kind))
  }
  function block(x,y,z,w,h,d,angle=0,kind='wall'){
    return add(shape(x,y,z,w*.5,h,d*.5,kind,angle))
  }
  function hip(x,y,z,w,h,d,angle,style,field){
    // Same hip profile as the bound reed layers. Include the underside,
    // so a climbing bird beside a wall can catch a projecting eave.
    const base=y-.088*h
    const profile=(a,b,W,D)=>{
      const hood=shape(a,base,b,.5*W*1.047,h*1.228,.5*D*1.078,'reed',angle)
      hood.leanX=W*(.5235-[.299,.379,.119][style])/(hood.hi-base)
      hood.leanZ=D*(.539-[.047,.054,.047][style])/(hood.hi-base)
      return hood
    }
    const hood=add(profile(x,z,w,d))
    // Match the tied apex of the fitted reed bundles. The near mesh
    // uses half lengths [2.8,3.6,1] plus a turned end of 181 mm
    // per ten metres of eave. Stop inside the folded end rafter.
    const half=.1*w*([2.8,3.6,1][style]+.124)
    if(half>1.43){
      const {c,s}=hood
      hood.ridge={x:x-c*half,y:hood.hi-.022*h,z:z+s*half,u:c,w:-s,length:2*half}
    }
    // Keep the free-air pressure footprint tied to the original house
    // plan. Only the fitted eaves participate in sweeps and landings.
    if(field)hood.air=profile(...field)
  }
  function post(x,y,z,r,h,kind='post'){
    return add(shape(x,y,z,r,h,r,kind,0,true))
  }
  function tree(x,y,z,height,r,detail){
    // Same taper, lean and phyllotaxy seed as scenery/canopy.mjs.
    if(!detail){
      post(x,y,z,.028*height,height*.754,'trunk')
      add(shape(x,y+height*.32,z,r,.68*height,r,'leaves',0,true))
      return
    }
    const [t,yaw,w,h,d,crown,wind]=detail
    const rng=random(1571+4424*t)
    const bottom=[.267,.215,.318,.294,.184,.307][t]
    const leanX=rng()*.18-.09,leanZ=rng()*.136-.059
    const rad=[.031,.022,.029,.019,.051,.029][t]*max(w,d)
    const width=[.339,.178,.308,.193,.372,.327][t]
    for(let i=0;i<5;i++){
      const u=i*.149+.0745
      const a=w*(leanX*u+.012*sin(u*11.6+t)*sin(u*PI))
      const b=d*(leanZ*u+.015*sin(u*13+t*2)*sin(u*PI))
      const xx=x+cos(yaw)*a+sin(yaw)*b,zz=z-sin(yaw)*a+cos(yaw)*b
      post(xx,y+i*.149*h,zz,rad*(1.05-.94*u),.151*h,'trunk')
      if(i===3){
        const low=bottom+(t===1||t===3?.075:.035)
        // The neighbourhood planner uses this footprint to place people
        // and goods. Leave it intact when the canopy art changes.
        const top=add(shape(xx,y+low*h,zz,width*w,(1.01-low)*h,width*d,'leaves',yaw,true))
        if(crown){
          const bounds=shape(x,y+crown.lo*h,z,crown.w*w,(crown.hi-crown.lo)*h,crown.d*d,'leaves',yaw,true)
          top.grove={x,y,z,w,h,d,type:t,wind,shape:crown,bounds}
        }
      }
    }
  }
  function query(out,x,y,z,r,down=r,up=r){
    out.length=0
    const mark=++stamp
    const x0=x-r,x1=x+r,z0=z-r,z1=z+r,lo=y-down,hi=y+up
    for(let i=floor(x0/size);i<=floor(x1/size);i++)
      for(let j=floor(z0/size);j<=floor(z1/size);j++){
        const items=cells.get(key(i,j))
        if(items)for(const o of items){
          if(o.stamp===mark||o.lo>hi||o.hi<lo||o.x0>x1||o.z0>z1||o.x1<x0||o.z1<z0)continue
          o.stamp=mark
          out.push(o)
        }
      }
    return out
  }
  return {bounds,block,hip,tree,post,query}
}

// A recessed work space is open under its lintel. Keep the side faces
// uninterrupted for a long glancing blow, and the original top and rear
// extent for overflight. Local +z points out towards the street.
export function workBay(space,loc,yaw,{base,u=0,front,width,depth,height,offset,span,reveal,sill,head}){
  const left=offset-span*.5,right=offset+span*.5
  const rear=front-depth,back=front-reveal
  const wall=(x0,x1,y0,y1,z0,z1)=>{
    const [x,z]=loc(u+.5*(x0+x1),.5*(z0+z1))
    return space.block(x,base+y0,z,x1-x0,y1-y0,z1-z0,yaw)
  }
  wall(-width*.5,left,0,height,rear,front)
  wall(right,width*.5,0,height,rear,front)
  const inner=wall(left,right,0,height,rear,back)
  inner.reveal=reveal
  if(sill>0)wall(left,right,0,sill,back,front)
  const lintel=wall(left,right,head,height,back,front)
  lintel.lintel=true
  return lintel
}

export function addCrossings(space,city){
  for(const b of city.bridges||[]){
    const {x,z,span,rot,edge=0}=b,a=rot?PI*.5:0
    const deck=space.block(x,2.655,z,span,.825,3.68+edge*2,a,'bridge')
    deck.crossing=b
    for(const i of [-1,1])for(const j of [-1,1]){
      const side=i*span*.391,v=j*(1.51+edge)
      space.post(x+(rot?v:side),-4.7,z+(rot?side:v),.243,9.04)
      if(b.spout)space.post(x+b.spout-1.71+j*1.36,-4.7,z+i*6.526,.263,8.65)
    }
    if(b.spout){
      space.block(x+b.spout-1.71,2.736,z,3.33,1.184,16.36,0,'flume').crossing=b
    }
  }
  for(const flag of city.standards||[]){
    const {x,z,base,top,y,size:k,c,s}=flag
    space.post(x,base,z,k*.141,top-base)
    space.block(x,y-.125*k,z,2.31*k,.196*k,.15*k,Math.atan2(s,c),'post')
    for(let i=0;i<5;i++){
      const t=(i+.5)/5
      const u=t*.87*k,v=.12+t*.95*k
      space.block(x+c*u+s*v,y-(i+1)*1.102*k,z-s*u+c*v,(1.91+.32*t)*k,1.17*k,.241+.817*t,Math.atan2(s,c),'cloth')
    }
  }
}

// Keep the top of a yielding shoulder identical for the sight line
// and the actual collision. The body still has to travel down to duck.
export function stature(a){
  const low=a.job===5||a.job===6
  const h=(low?1.09-.29*a.disturbance:1.663-(.34+.238*a.behavior)*a.disturbance)*a.size
  // Unladen walkers can bend both knees and hide behind an arm.
  // Match the extra fold of the pelvis and ribs in actors.wgsl.
  const walking=a.job===0&&!a.deal&&!a.preparing&&a.kind!==0&&a.kind!==6&&a.kind!==7
  const early=a.response?1-smooth(.021,.291,a.response.age):1
  const duck=walking?smooth(.125,.64,a.motion?.[3]||0)*smooth(.224,.741,abs(a.flinch||0)*early)*
    smooth(.457,.883,a.disturbance):0
  return (duck?max(.889*a.size,h-.322*duck*a.size):h)*(1-.58*(a.response?.down||0))
}

// A standing walker carries the shoulders wider than the legs. Keep
// the broad cylinder for the body and its early warning. The fine wing
// sweep and the compliant vanes use the narrower lower silhouette.
export function legRelief(o,height){
  if(!o.actor||o.load||!(o.actor.job<5)||!o.actor.size)return 0
  const h=(height-o.lo)/o.actor.size
  return min(o.w,o.d)*.339*smooth(.94,.46,h)
}

// Advance nearby craft in their moving frames during the sweep. The hull
// and the person at its stern can be hit separately under the same span.
// Midships breadth and top of each actual load, in the hull frame.
const loadLine=[.84,.78,.742,1.088,.479,.619,.78,.84,1.088]
export function traffic(list,p,city,dt,reach=14,walkers=true){
  if(p.y<8)for(const b of city.boats||[]){
    if(b.wreck)continue
    const extent=b.length>0&&b.width>0&&Number.isFinite(b.deck)?b.length*.5:0
    if(abs(b.x-p.x)>reach+extent||abs(b.z-p.z)>reach+extent)continue
    const k=b.size||1,a=b.a??b.yaw,s=sin(a),c=cos(a)
    const advance=(b.speed||0)*(b.moving??1)*(1-(b.drift||0))*dt
    const theta=(b.spin||0)*(b.moving??1)*(1-(b.drift||0))*dt
    // A wherry or gondola can supply actual dimensions, independent of
    // the canoe kit. Keep the end sections narrow. Their velocity includes
    // angular movement about the centre in addition to forward travel.
    if(extent){
      const depth=b.draft??.38
      for(let i=-1;i<=1;i++){
        const u=extent*.815*i
        const o=shape(b.x+u*s,-depth,b.z+u*c,b.width*(i?.356:.5),
          depth+b.deck,extent*(i?.185:.634),'boat',a)
        o.dx=advance*s+u*(sin(a+theta)-s)
        o.dz=advance*c+u*(cos(a+theta)-c)
        o.rotation=theta;o.bearing=a;o.craft=b
        if(!i)o.keel=0
        list.push(o)
      }
      continue
    }
    const width=beam[b.kind]??.589
    for(let i=0;i<(b.rider?5:4);i++){
      if(i===3&&b.moored)continue
      const rider=i===4?b.rider:null
      const response=rider?.response??(i===3?b.response:null)
      if(response?.down>.46)continue
      const u=(rider?rider.along:i===3?-1.532:i===1?-2.453:i===2?2.453:0)*k
      let v=(rider?rider.across:i===3?.143*(b.flinch||0):0)*k
      let height=rider?.117+1.358*rider.localSize:i===3?1.91-.37*(b.disturbance||0):i===0?(loadLine[b.kind]??1.02):.49
      if(i===0&&b.cargo){
        const f=b.hull?.id===b.cargo.id?smooth(.113,.349,b.tilt?.age||0):1
        height+=(min(height,b.cargo.high)-height)*f
      }
      let r=rider?.275:i===3?.319:i===0?width:.79*width
      let lo=i>=3?.081*k:-.38
      if(i<3&&b.tilt){
        const {roll,pitch,heave,turn}=b.tilt
        // Project the turning cross-section. After the load slips,
        // the inverted bottom is lower than the former pile of goods.
        const high=turn>.28?min(height,i===0?.353:.49):height
        const half=(high+.38/k)*.5,mid=high-half
        const cs=cos(roll),sn=sin(roll)
        const center=heave+cs*mid-sin(pitch)*u/k
        const dy=abs(sn)*r+abs(cs)*half
        v-=sn*mid*k
        r=abs(cs)*r+abs(sn)*half
        lo=(center-dy)*k
        height=center+dy
      }
      const o=shape(b.x+u*s+v*c,lo,b.z+u*c-v*s,r*k,
        height*k-lo-(response?.down||0)*.58,(i===0?1.943:i<3?.651:r)*k,i>=3?'paddler':'boat',a,i>=3)
      o.dx=advance*s+u*(sin(a+theta)-s)+v*(cos(a+theta)-c)
      o.dz=advance*c+u*(cos(a+theta)-c)-v*(sin(a+theta)-s)
      o.rotation=theta;o.bearing=a;o.craft=b
      if(i===0)o.keel=v
      if(response?.noted&&!response.glancing)o.yielding=true
      if(rider)o.passenger=rider
      list.push(o)
    }
  }
  if(!walkers)return
  for(const a of city.nearby||[]){
    if(abs(a.x-p.x)>8||abs(a.z-p.z)>8)continue
    const o=shape(a.drawX,a.y,a.drawZ,.239*a.width,stature(a),.241*a.width,'crowd',a.drawA,true)
    if(a.response&&!a.response.glancing)o.yielding=true
    o.dx=a.flowX*dt;o.dz=a.flowZ*dt
    o.actor=a
    list.push(o)
    const load=burden(a)
    if(load){
      const height=.589*a.size
      const back=shape(load.x,load.high-height,load.z,load.width,height,load.depth,'crowd',load.angle,true)
      back.actor=a;back.load=true
      o.carried=back
      back.dx=o.dx;back.dz=o.dz
      list.push(back)
    }
  }
}

export function support(list,x,y,z){
  let top=0
  for(const surface of list){
    const o=surface.air&&y>surface.hi+.57?surface.air:surface
    if(o.hi<=top||o.lo>y||o.round||o.kind==='cloth'||o.craft)continue
    const u=x-o.x,v=z-o.z
    const a=o.w-abs(u*o.c-v*o.s),b=o.d-abs(u*o.s+v*o.c)
    if(a<-.028||b<-.028)continue
    const h=o.leanX?min(o.hi,o.lo+min(a/o.leanX,b/o.leanZ)):o.hi
    if(h<y+.036)top=max(top,h)
  }
  return top
}

// Earliest entry of an expanded ray into a box, vertical cylinder or
// ellipsoid in its own coordinates. Handle both caps, including coming
// up under an awning or the timber beams of a navigable bridge.
export function intersect(out,o,x,y,z,dx,dy,dz,r,ry=r,motion=0){
  const low=o.lo-ry,high=o.hi+ry
  if(y<low&&y+dy<low||y>high&&y+dy>high)return false
  const a=x-o.x,b=z-o.z,c=o.c,s=o.s
  const X=a*c-b*s,Z=a*s+b*c
  const u=dx-motion*o.dx,v=dz-motion*o.dz
  const U=u*c-v*s,V=u*s+v*c
  const w=o.w+r,d=o.d+r
  if(X< -w&&X+U< -w||X>w&&X+U>w||Z< -d&&Z+V< -d||Z>d&&Z+V>d)return false
  let nx=0,ny=0,nz=0
  let start=-1e8,end=1e8
  if(abs(dy)>1e-9){
    start=((dy>0?low:high)-y)/dy
    end=((dy>0?high:low)-y)/dy
    ny=dy>0?-1:1
  }else if(y<low||y>high)return false
  // Short stacked sections of a mooring pile follow its taper.
  // Sweep the actual round end. A square expansion could hit the
  // corner of the box half a body before the side of the timber.
  if(o.round||mooring(o)){
    const canopy=o.kind==='leaves'||o.load
    const f=canopy?2/(high-low):0
    const m=X/w,n=Z/d,h=(y-(low+high)*.5)*f
    const i=U/w,j=V/d,k=dy*f
    const p=m*i+n*j+h*k,q=m*m+n*n+h*h-1,l=i*i+j*j+k*k
    if(l>.000000001){
      const discr=p*p-l*q
      if(discr<0)return false
      const root=sqrt(discr)
      const t=(-p-root)/l
      end=min(end,(root-p)/l)
      if(t>start||canopy){
        start=t
        const wx=(m+t*i)/w,wz=(n+t*j)/d,wy=(h+t*k)*f
        const len=1/max(.00001,sqrt(wx*wx+wy*wy+wz*wz))
        nx=wx*len;nz=wz*len;ny=wy*len
      }
    }else if(q>0)return false
  }else{
    // Even under an eave the swept box must enter through an actual
    // side. Clip to the four vertical faces as well as the hip slopes.
    if(o.leanX)for(let i=0;i<4;i++){
      const slope=i<2?o.leanX:o.leanZ,dir=i%2?1:-1
      const clip=dir*(i<2?X:Z)+(y-o.lo-ry)*slope-(i<2?w:d)
      const along=dir*(i<2?U:V)+dy*slope
      if(abs(along)<1e-9){
        if(clip>0)return false
        continue
      }
      const f=-clip/along
      if(along>0)end=min(end,f)
      else if(f>start){
        start=f
        const scale=1/sqrt(1+slope*slope)
        nx=i<2?dir*scale:0;nz=i<2?0:dir*scale;ny=slope*scale
      }
    }
    if(abs(U)>1e-9){
      const e=((U>0?-w:w)-X)/U
      end=min(end,((U>0?w:-w)-X)/U)
      if(e>start){start=e;nx=U>0?-1:1;ny=nz=0}
    }else if(abs(X)>w)return false
    if(abs(V)>1e-9){
      const e=((V>0?-d:d)-Z)/V
      end=min(end,((V>0?d:-d)-Z)/V)
      if(e>start){start=e;nz=V>0?-1:1;nx=ny=0}
    }else if(abs(Z)>d)return false
  }
  if(end<0||end<start||start>1||start>out.at)return false
  // The four expanded planes give a conservative time. For round sweeps
  // past a masonry corner the radius also has to reach the *same* point
  // on both sides. This includes starting inside the expanded square yet
  // still outside the capsule. The vertical clipping interval is unchanged.
  if(railFace(o)&&!o.round&&!o.leanX&&r>0){
    const t=max(0,start),x0=X+t*U,z0=Z+t*V
    if(abs(x0)>o.w&&abs(z0)>o.d){
      const a=x0-(x0<0?-o.w:o.w),b=z0-(z0<0?-o.d:o.d)
      const q=a*a+b*b-r*r
      if(q>1e-12){
        const proj=a*U+b*V
        if(proj>=0)return false
        const disc=proj*proj-(U*U+V*V)*q
        if(disc<0)return false
        // The first root, rationalised for slow or near-tangent motion.
        // To reach another face this segment must enter the corner disk.
        const delta=q/(sqrt(disc)-proj)
        start=t+delta
        if(start>end||start>1||start>out.at)return false
        nx=(a+delta*U)/r;nz=(b+delta*V)/r;ny=0
      }
    }
  }
  out.at=max(0,start);out.interior=start<-.0001
  out.nx=c*nx+s*nz;out.ny=ny;out.nz=c*nz-s*nx;out.o=o
  return true
}
