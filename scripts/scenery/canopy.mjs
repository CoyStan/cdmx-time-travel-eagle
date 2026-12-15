import * as T from 'three'
import {writeFileSync} from 'node:fs'
import {surf,role} from '../../src/native/materials.js'
import {random,smooth} from '../../src/native/math.js'
import {branchlets} from './leaflets.mjs'
import {herbarium} from './herbarium.mjs'

const {max,min,sin,cos,sqrt,abs,PI,hypot,pow}=Math
const tau=2*PI,phyllotaxis=2.39996323
const V=(...v)=>new T.Vector3(...v)
const up=V(0,1,0)
const side=v=>V().crossVectors(v,abs(v.y)<.96?up:V(1,0,0)).normalize()
const direction=(a,y)=>V(sin(a),y,cos(a)).normalize()
const xyz=p=>[p.x,p.y,p.z]
const times=(col,n)=>col.map(k=>k*n)
class Branches{
  p=[];n=[];st=[];c=[];tri=[];wind=[]
  add(p,n,u,v,tint,w=0){
    const j=this.p.length/3
    this.p.push(p.x,p.y,p.z)
    this.n.push(n.x,n.y,n.z)
    this.st.push(u,v)
    this.c.push(...tint)
    this.wind.push(w)
    return j
  }
  quad(j,width){
    this.tri.push(j-width-1,j-width,j,j-width-1,j,j-1)
  }
  bake(){
    const g=new T.BufferGeometry()
    for(const [name,values,k] of [['position',this.p,3],['normal',this.n,3],['uv',this.st,2],
      ['color',this.c,3],['dye',this.wind,1]])g.setAttribute(name,new T.Float32BufferAttribute(values,k))
    if(this.layer)g.setAttribute('layer',new T.Uint8BufferAttribute(this.layer,1))
    if(this.buds)g.setAttribute('influences',new T.Int16BufferAttribute(this.buds,4))
    g.setIndex(this.tri)
    return g
  }
}
// Tree space has unit height. Secondary stems and the teeth of the crown
// share growth points, which keeps the silhouette coherent as detail streams.
function grow(type){
  const r=random(1571+4424*type),R=(a,b)=>a+(b-a)*r()
  const willow=type===1||type===3
  const cypress=type===4,pear=type===5
  const broad=!willow&&!cypress
  const wood=new Branches(),forks=new Branches(),leaves=new Branches(),detail=new Branches(),tips=new Branches()
  // The second flush narrows onto its own bent twig before culling.
  // Row anchors share the same fixed point and phase on both margins.
  detail.buds=[]
  const trunkFar=new Branches(),crownsFar=new Branches(),stand=new Branches()
  const spray=branchlets(type,tips)
  const graphic=random(939+type*534)
  // Do not advance the sequence used for the parent limbs, broad
  // contact fans or coarser crowns when growing the new secondary wood.
  const annual=random(63137+type*717)
  const shades=willow?[.247,.361,.332]:cypress?[.162,.286,.261]:pear?[.311,.319,.174]:[.226,.338,.251]
  const width=[.358,.166,.325,.196,.398,.356][type]
  const trunk=[.031,.022,.029,.019,.051,.029][type]
  const bottom=[.267,.215,.318,.294,.184,.307][type]
  const knots=willow?17:cypress?24:14
  const step=(1-bottom)/knots
  const count=knots+5
  const leanX=R(-.09,.09),leanZ=R(-.059,.077)
  const top=V(leanX*.88,.94,leanZ*.91)
  function bole(height){
    const x=leanX*height+.012*sin(height*11.6+type)*sin(height*PI)
    return V(x,height,leanZ*height+.015*sin(height*13+type*2)*sin(height*PI))
  }
  function limb(mesh,points,base,end,sides=5,shine=1,root=false){
    let axis=side(points[1].clone().sub(points[0]).normalize())
    let length=R(-1,1)
    const grain=R(.74,1.37)
    const tiles=base>.022?1:min(.84,base*39)
    for(let j=0;j<points.length;j++){
      const t=j/(points.length-1)
      if(j>0)length+=points[j].distanceTo(points[j-1])*4.14
      const p=points[j],tangent=points[min(j+1,points.length-1)].clone().sub(points[max(0,j-1)]).normalize()
      const b=V().crossVectors(tangent,axis).normalize()
      axis=V().crossVectors(b,tangent)
      for(let k=0;k<=sides;k++){
        const v=k/sides,a=v*tau
        const radial=axis.clone().multiplyScalar(cos(a)).addScaledVector(b,sin(a))
        const groove=.119*sin(a*4+t*2.83)+.089*cos(a*3+t*5)
        const rad=(base*pow(1-t,1.18)+end*t)*(1+groove)*(root?1+.64*Math.exp(-max(p.y,0)*18):1)
        const pos=p.clone().addScaledVector(radial,rad)
        const shade=(.94+groove*.86)*shine*(1-.71*Math.exp(-max(0,p.y)*23))
        const idx=mesh.add(pos,radial,v*tiles,length*grain,times([1.47,1.35,1.28],shade))
        if(k&&j)mesh.quad(idx,sides+1)
      }
    }
  }
  const poles=[bole(-.021),bole(.028),bole(.162),bole(bottom)]
  for(let i=1;i<knots;i+=2)poles.push(bole(bottom+i*step))
  poles.push(top)
  limb(wood,poles,trunk,.0034,11,1,true)
  function distantLimb(p,q,r,taper){
    const dir=q.clone().sub(p).normalize(),u=side(dir),v=V().crossVectors(dir,u)
    const sides=taper?3:5
    const k=trunkFar.p.length/3
    for(let i=0;i<sides;i++){
      const a=tau*i/sides
      const n=u.clone().multiplyScalar(cos(a)).addScaledVector(v,sin(a))
      const tint=times([1.17,1.083,.96],.79+.266*graphic())
      trunkFar.add(p.clone().addScaledVector(n,r),n,i/sides,.033,times(tint,.64))
      trunkFar.add(q.clone().addScaledVector(n,r*(taper?.18:.438)),n,i/sides,.917,tint)
      const l=k+2*i,h=k+2*((i+1)%sides)
      trunkFar.tri.push(l,h,h+1,l,h+1,l+1)
    }
  }
  distantLimb(bole(-.035),bole(bottom+.122),trunk*1.17,false)
  distantLimb(bole(bottom+.122),top,trunk*.74,true)
  for(let n=0;n<(cypress?12:7);n++){
    const a=phyllotaxis*n
    const toe=direction(a,0).multiplyScalar(trunk)
    const heel=toe.clone().multiplyScalar(1.45)
    heel.y=.037
    const tip=toe.clone().multiplyScalar(R(2.35,3.7))
    tip.y=-.016
    limb(forks,[bole(R(.081,.185)),heel,tip],trunk*.583,.006,6,.69)
  }
  const tileOffset=willow?4:cypress?8:pear?12:0
  function shoot(layer,origin,tip,w,tile,q,theta,rows=2){
    const newGrowth=layer===detail
    const forward=tip.clone().sub(origin)
    const vigour=annual()
    const fork=annual()*2-1
    const twist=annual()*2-1
    const weight=annual()
    if(newGrowth){
      // Lateral shoots come in pairs with very different exposure.
      // Leaves on the long, heavy ones hang below the terminal bud.
      forward.multiplyScalar(.647+.464*vigour)
      forward.y-=forward.length()*(willow?.37:cypress?.083:.119)*(.378+weight)
      tip=origin.clone().add(forward)
      w*=.546+.374*vigour
    }
    const span=forward.length(),dir=forward.clone().normalize()
    const across=side(dir).applyAxisAngle(dir,theta)
    const normal=V().crossVectors(across,dir).normalize()
    const arc=R(-.259,.138)
    const outside=tip.clone().sub(V(leanX*.61,.625,leanZ*.61))
    outside.y*=willow?.226:.74
    outside.normalize()
    if(normal.dot(outside)<0)normal.negate()
    const baseN=normal.clone().multiplyScalar(.344).addScaledVector(outside,.793)
    const col=times(shades,q)
    if(newGrowth){
      // Older shoots recede to blue green while the young, more
      // translucent leaves are warmer. Keep coherent colour per spray.
      col[0]*=.84+vigour*.291
      col[1]*=.956+vigour*.112
      col[2]*=1.257-.246*vigour
    }
    if(!cypress)spray(origin,forward,normal,across,arc,col)
    const first=layer.p.length/3
    for(let j=0;j<=rows;j++){
      const t=j/rows
      const middle=origin.clone().addScaledVector(forward,t).addScaledVector(normal,span*arc*sin(t*PI))
      const tilt=baseN.clone().addScaledVector(dir,(t-.33)*.49)
      // Separate the two sides around the woody midrib. Roll each
      // half with the shoot's growth instead of presenting a single
      // surface to the camera. The primary fan stays at its old knots.
      const sides=newGrowth?2:1
      const axis=newGrowth?across.clone().applyAxisAngle(dir,(t-.41)*twist*1.02):across
      for(let k=0;k<=sides;k++){
        const age=k/sides,u=age-.5
        const p=middle.clone().addScaledVector(axis,u*w)
        const n=tilt.clone().addScaledVector(axis,u*.58)
        if(newGrowth&&k!==1){
          const lift=(.068+.107*fork)*(.42+.58*sin(t*PI))
          p.addScaledVector(normal,w*lift)
          p.y-=w*(willow?.066:.035)*(.3+.7*t)
          n.addScaledVector(axis,-u*lift*4)
        }
        const i=layer.add(p,n.normalize(),(tile%4+.016+.968*age)*.25,1-(Math.floor(tile/4)+.98-.964*t)*.25,times(col,.61+.61*t),t)
        if(newGrowth)detail.buds.push(Math.round(middle.x*16384),Math.round(middle.y*16384),Math.round(middle.z*16384),1+Math.round(t*16384))
        if(k&&j)layer.quad(i,sides+1)
      }
    }
    if(layer===leaves){
      const standIn=(set,widen,level)=>{
        const center=origin.clone().lerp(tip,.348)
        for(const v of [0,1,rows*2,rows*2+1]){
          const j=first+v
          const pos=V().fromArray(leaves.p,j*3)
          pos.sub(center).multiplyScalar(widen).add(center)
          const normal=V().fromArray(leaves.n,j*3)
          const light=times(leaves.c.slice(j*3,j*3+3),level)
          const k=set.add(pos,normal,leaves.st[j*2],leaves.st[j*2+1],light,leaves.wind[j])
          if(v===rows*2+1)set.quad(k,2)
        }
      }
      standIn(crownsFar,1.041,1.034)
      if(graphic()<.397)standIn(stand,1.492,.978)
    }
  }
  for(let i=0;i<knots;i++){
    const t=i/(knots-1),angle=i*phyllotaxis+R(-.39,.39)
    const y=bottom+t*(.873-bottom)
    const start=bole(y),out=direction(angle,0)
    const breadth=width*R(.59,1.09)*pow(1-t*.919,willow?.34:.513)
    const rake=willow?R(.257,.383):R(.098,.255)
    const reach=start.clone().addScaledVector(out,breadth*.846)
    reach.y=y+(1-t*.72)*rake
    const bend=direction(angle+R(-.79,.65),R(-.12,.35)).multiplyScalar(.24*breadth)
    const arm=start.clone().lerp(reach,.317).addScaledVector(bend,.36)
    const elbow=start.clone().lerp(reach,.678).addScaledVector(bend,.61)
    arm.y-=R(.003,.054);elbow.y-=R(.002,.033)
    const diameter=trunk*R(.315,.634)*(1.-.51*t)
    limb(wood,[start,arm,elbow,reach],diameter,.0027,5,.62)
    distantLimb(start,reach,diameter*1.106,true)
    const shoots=willow?6:cypress?5:7
    for(let h=0;h<shoots;h++){
      const u=(h+.3)/shoots
      const s=h%2?1:-1
      const y=willow?R(.26,2.56):cypress?R(-.16,.68):R(-.19,1.23)
      const origin=arm.clone().lerp(reach,u)
      const spoke=direction(angle+s*R(.43,2.36),y)
      const end=origin.clone().addScaledVector(spoke,R(.052,.128)*(willow?.72:1))
      const midpoint=origin.clone().lerp(end,.49)
      midpoint.y+=R(-.011,.026)
      limb(forks,[origin,midpoint,end],.00419,.00096,3,.71)
      const radius=R(.134,.207)*(willow?.833:1)
      const outer=smooth(width*.07,width*.91,hypot(end.x-leanX*.77,end.z-leanZ*.77))
      const q=R(.68,1.14)*(.55+.41*outer+.31*smooth(.45,.97,end.y))
      const pivot=R(0,PI)
      for(let f=0;f<3;f++){
        const stem=f?end:midpoint
        const delta=direction(angle+R(-1.87,1.87),willow?R(-1.18,2.63):R(-.559,1.4))
        const axis=delta.addScaledVector(spoke,.59).normalize()
        const twig=stem.clone().addScaledVector(axis,radius*R(.79,1.169))
        const tile=tileOffset+Math.floor(r()*4)
        shoot(f===0?leaves:detail,stem,twig,radius*(willow?.91:1.217),tile,q,pivot+f*1.23,f===0?2:3)
        // Preserve the original fork and contact-cloud sequence. The
        // retired terminal tufts used thirteen lots of four draws.
        if(f===2&&!cypress)for(let old=0;old<52;old++)r()
      }
    }
  }
  return [wood,forks,leaves,detail,tips,trunkFar,crownsFar,stand]
}
export function forestLayers(type){return grow(type)}
export async function forest(mesh,paint){
  const map=await herbarium()
  paint(surf.canopy,map,97)
  writeFileSync('public/art/trace_canopy.webp',map.relief.toBuffer('image/webp',97))
  for(let type=0;type<6;type++){
    const layers=grow(type)
    for(const [l,g] of layers.entries()){
      if(!g.tri.length)continue
      mesh('crown'+type+l,g.bake(),l<2||l===5?surf.bark:l===4?surf.blade:surf.canopy,role.canopy)
    }
  }
}
