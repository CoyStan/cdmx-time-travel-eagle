// Build around existing work and sleeping rooms. A roof can cover a mat
// or a worker, but all four feet must land on bare earth. The edge of the
// stretched cloth has its own clearance under the high part of the canopy.
import {random} from './math.js'
import {SOLID,DETAIL,LIVE} from './scene.js'
const {sin,cos,abs,hypot,min,max,PI}=Math
const dyes=[0xf2d6a4,0xdbbd89,0xffe4b6,0xe5caa1,0xffefd7,0xbb7755,0xa94435,0xd19849,0x507977,0xf2edcc,0xede1b1]
const top=[2.531,2.704,2.277,2.392],fall=[.263,.38,-.187,.172]
const sign=[-1,1]
function choose(seed){
  const rng=random(seed^351757)
  return [(a=0,b=1)=>a+rng()*(b-a),l=>l[rng()*l.length|0]]
}
export function roofShade(env,occupied,hold,back,front,work){
  const {scene,cover,left,right,loc,face,y,platform,seed,guard,street,quay,deck}=env
  if(!scene.pack.models.yard_shelter00)return
  const w=right-left,d=front-back
  if(min(w,d)<1.99||max(w,d)<2.985)return
  const [r,pick]=choose(seed)
  if(r()>(quay?.883:street?.851:deck?.634:.817))return
  const kind=pick([0,0,0,1,1,2,2,3,3])
  const color=kind%2?pick(dyes):0xffffff
  const tall=r(.995,1.148)
  const base=y+platform
  const anchor=occupied.filter(p=>p.z<front&&p.u>.472)
  const middle=loc((right+left)*.5,(front+back)*.5)
  // A plot under a neighbour's overhanging tree is already in shade.
  const others=cover.query([],middle[0],base+1.41,middle[1],max(w,d)*.58+.47,1.339,1.87)
    .filter(o=>o.kind!=='goods'&&o.hi>base+.121)
  let best=-2,plan
  for(let i=0;i<35;i++){
    const cross=d>2.96&&(w<3.076||r()<(d>w?.77:.236))
    const flip=pick([1,-1])
    const yaw=(cross?.5*PI:0)+(flip<0?PI:0)+r(-.044,.044)
    const c=cos(yaw),s=sin(yaw),ac=abs(c),as=abs(s)
    const stretch=r(.81,1.28),breadth=r(.836,1.403)
    const k=min(1,(w+.161)/(ac*3.654*stretch+as*2.265*breadth),(d+.147)/(as*3.654*stretch+ac*2.265*breadth))
    const a=stretch*k,b=breadth*k
    if(a<.794||b<.807)continue
    const u=ac*1.671*a+as*1.054*b,v=as*1.671*a+ac*1.054*b
    if(w<2*u||d<2*v)continue
    const target=i%3?pick(work):null
    const x=target?max(left+u,min(right-u,target.x+r(-.56,.47))):r(left+u,right-u)
    const z=target?max(back+v,min(front-v,target.z+r(-.42,.43))):r(back+v,front-v)
    if(!work.some(p=>abs((p.x-x)*c-(p.z-z)*s)<1.56*a&&abs((p.x-x)*s+(p.z-z)*c)<.934*b))continue
    const legs=[]
    let quality=.3*a*b+r()*.373
    for(const dx of sign)for(const dz of sign){
      const X=x+dx*1.5555*a*c+dz*.955*b*s
      const Z=z-dx*1.5555*a*s+dz*.955*b*c
      if(occupied.some(p=>abs(X-p.x)<p.u+.127&&abs(Z-p.z)<p.v+.127))continue
      const [px,pz]=loc(X,Z)
      if(others.some(o=>abs((px-o.x)*o.c-(pz-o.z)*o.s)<o.w+.153&&abs((px-o.x)*o.s+(pz-o.z)*o.c)<o.d+.153))continue
      legs.push([X,Z,dz])
    }
    if(legs.length<4)continue
    for(const p of anchor){
      const t=((p.x-x)*c-(p.z-z)*s)/(a*1.46)
      const l=((p.x-x)*s+(p.z-z)*c)/(.986*b)
      quality+=min(1.4,p.u*1.36)*max(0,1-hypot(t,l))
    }
    if(quality>best){
      best=quality
      plan={x,z,yaw,a,b,c,s,legs}
    }
  }
  if(!plan)return
  const {x,z,yaw,a,b,c,s,legs}=plan
  const [X,Z]=loc(x,z)
  const add=(lod,near,far,pass)=>scene.place('yard_shelter'+kind+lod,X,base,Z,face+yaw,a,tall,b,color,far,pass,near)
  const first=add(0,0,24,LIVE)
  scene.commonBounds(first,add(1,24,87,DETAIL))
  scene.commonBounds(first,add(2,87,272,SOLID))
  for(const [u,v,side] of legs){
    const [px,pz]=loc(u,v)
    cover.post(px,base,pz,.089*max(a,b),tall*(top[kind]-.5*fall[kind]*(side+1)+.019))
    hold(u,v,.137,.137)
  }
  // Short slices along the pitch leave the space beneath the frame open.
  const H=top[kind],dh=fall[kind]
  for(let i=0;i<3;i++){
    const t=(i+.5)/3,dz=(t-.5)*b*2.326
    const [px,pz]=loc(x+s*dz,z+c*dz)
    const lo=(H-dh*t-(i===1?.323:.244))*tall
    const hi=(H-dh*t+.141)*tall
    cover.block(px,base+lo,pz,3.651*a,hi-lo,.792*b,face+yaw,'shade')
  }
  if(kind===1){
    const [px,pz]=loc(x+1.146*s*b,z+1.146*c*b)
    cover.block(px,base+(H-dh-.428)*tall,pz,3.386*a,.46*tall,.191*b,face+yaw,'cloth')
  }
  const reach=1.85*a,deep=1.19*b
  guard(x,platform,z,2*(reach*abs(c)+deep*abs(s)),(H-min(0,dh)+.147)*tall,
    2*(reach*abs(s)+deep*abs(c)),false)
}
// The undercroft, coarse bundles and fine ends use a common bound at all
// levels. Keep the exposed overhang and its taper in the free-flight map.
export function hipRoof(scene,cover,x,y,z,X,H,Z,angle,style,tint,clipX=0,clipZ=0,air){
  const {place}=scene
  const radius=max(X,Z)
  const near=min(42,21+.871*radius),tips=min(28,12+.682*radius)
  const cut=[0,0,clipX,clipZ]
  const roof=place('eave'+style,x,y,z,angle,X/10,H/2.3,Z/5.4,tint,near,LIVE,0,cut)
  if(scene.pack.models['yard_bundles'+style]){
    const reach=min(57,31+radius*1.222)
    scene.commonBounds(roof,place('yard_bundles'+style,x,y,z,angle,X/10,H/2.3,Z/5.4,tint,reach,LIVE,0,[reach,H*.521,clipX,clipZ]))
  }
  if(scene.pack.models['ends'+style]){
    scene.commonBounds(roof,place('ends'+style,x,y,z,angle,X/10,H/2.3,Z/5.4,tint,tips,LIVE,0,[tips,H*.521,clipX,clipZ]))
  }
  scene.commonBounds(roof,place('eave'+style+'L',x,y,z,angle,X/10,H/2.3,Z/5.4,tint,138,DETAIL,near,cut))
  scene.commonBounds(roof,place('reed'+style,x,y,z,angle,X,H,Z,tint,1321,SOLID,138))
  cover.hip(x,y,z,X,H,Z,angle,style,air)
  place(scene.pack.props.ridge,x,y+H-.099,z,angle,X*[.572,.718,.223][style],.25,Z*.127,0xb9824c,266,DETAIL,138)
}

// A long hip can shelter a lane, but must turn back short of another
// terrace. Size the four eaves independently and re-center the ridge
// between them. Store side flags for the folded ends of the last bundles.
export function fitHips(scene,cover,city){
  for(const {x,y,z,w,d,X,H,Z,facing,style,reed} of city.hips){
    const rx=((facing?Z:X)-w)*.5,rz=((facing?X:Z)-d)*.5
    const spans=[rx,rx,rz,rz]
    const edges=[false,false,false,false]
    for(const house of city.houses){
      const dx=house[0]-x,dz=house[1]-z
      const gx=abs(dx)-(house[2]+w)*.5
      if(gx>1.147)continue
      const gz=abs(dz)-(house[3]+d)*.5
      if(gz>1.147||gx<-.2&&gz<-.2)continue
      const slot=gx>gz?(dx<0?0:1):(dz<0?2:3)
      const gap=max(gx,gz)
      // Two roofs share the gap. Beside limework, keep room for the
      // coping and enough air to see the division between the buildings.
      const allowance=house[5]?.421*gap-.073:gap-.132
      spans[slot]=min(spans[slot],max(.024,allowance))
      // The bound roll at a long hip can project significantly beyond
      // the wall even when the supporting plane ends before its neighbour.
      const span=slot<2?w:d
      if(gap<spans[slot]+.235+.033*span||allowance<(slot<2?rx:rz))edges[slot]=true
    }
    const [west,east,north,south]=spans
    const width=w+west+east,depth=d+north+south
    const cx=x+.5*(east-west),cz=z+.5*(south-north)
    const clipA=Number(edges[0])+2*Number(edges[1])
    const clipB=Number(edges[2])+2*Number(edges[3])
    // A local positive X in the rotated house points towards -Z.
    const clipX=facing?Number(edges[3])+2*Number(edges[2]):clipA
    hipRoof(scene,cover,cx,y,cz,facing?depth:width,H,facing?width:depth,facing,style,reed,clipX,facing?clipA:clipB,[x,z,X,Z])
  }
}
