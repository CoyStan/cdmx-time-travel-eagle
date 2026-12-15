// The Poly Haven twig sheet is not a regular five by two grid. These
// charts are the connected alpha islands with a two-texel gutter. The
// last coordinate is the attachment of the petiole at the lower edge.
import * as T from 'three'
import {random} from '../../src/native/math.js'
import {surf} from '../../src/native/materials.js'
export const specimens=[
  [.013,.018,.147,.511,.0566],
  [.162,.018,.339,.394,.2744],
  [.358,.029,.485,.364,.4111],
  [.514,.046,.651,.365,.5957],
  [.691,.018,.818,.416,.75],
  [.014,.627,.184,.999,.0752],
  [.214,.574,.357,.999,.3106],
  [.42,.6,.564,.999,.4932]
]
const {cos,sin,PI,min,max}=Math
const V=(...args)=>new T.Vector3(...args)
const up=V(0,1,0)
export const verticesPerBlade=7
const axis=v=>V().crossVectors(v,Math.abs(v.y)<.95?up:V(1,0,0)).normalize()
// Grow from the same quadratic centres as the coarser spray. The
// rachis, lateral stems and blades flex by their station on the stem.
// Geometry is in tree heights. No random draws on the planning stream.
export function branchlets(type,mesh){
  const r=random(81998+type*937),R=(a,b)=>a+(b-a)*r()
  const narrow=type===1||type===3
  const materials=mesh.layer=[]
  // Pack the petiole centre and wind station in the four signed
  // skinning lanes. Keep all triangles on a blade joined to its stem
  // as they shrink into the medium-range silhouette.
  const buds=mesh.buds=[]
  function add(id,p,n,u,v,col,w,origin,flex){
    materials.push(id)
    buds.push(Math.round(origin.x*16384),Math.round(origin.y*16384),Math.round(origin.z*16384),1+Math.round(flex*16384))
    return mesh.add(p,n,u,1.-v,col,w)
  }
  function stem(row,radius,c){
    const sections=3
    let tangent=axis(row[1].p.clone().sub(row[0].p).normalize())
    const tint=c.map((q,k)=>q*[4.17,2.45,2.33][k])
    const base=mesh.p.length/3
    for(let i=0;i<row.length;i++){
      const {p,w}=row[i],a=i/(row.length-1)
      const v=row[min(row.length-1,i+1)].p.clone().sub(row[max(0,i-1)].p).normalize()
      const cross=V().crossVectors(v,tangent).normalize()
      tangent=V().crossVectors(cross,v)
      for(let k=0;k<sections;k++){
        const angle=2*PI*k/sections
        const n=tangent.clone().multiplyScalar(cos(angle)).addScaledVector(cross,sin(angle))
        add(surf.bark,p.clone().addScaledVector(n,radius*(1-.716*a)),n,k*.078,a*.76,tint,w,p,w)
        if(i>0){
          const h=base+i*sections+k,j=base+i*sections+(k+1)%sections
          mesh.tri.push(h-sections,j-sections,j,h-sections,j,h)
        }
      }
    }
  }
  function leaf(root,dir,breadth,colour,amount,w){
    const sample=Math.floor(8*r())
    const [left,top,right,bottom,start]=specimens[sample]
    const along=dir.length(),forward=dir.clone().normalize()
    const side=V().crossVectors(up,forward)
    if(side.lengthSq()<.0001)side.set(0,0,1)
    side.normalize().applyAxisAngle(forward,R(-.866,.921))
    const dorsal=V().crossVectors(forward,side).normalize()
    const length=breadth/(right-left)
    const curl=along*R(-.119,.203)
    const twist=R(-.539,.61)
    const base=mesh.p.length/3
    const warmth=R(-.147,.111)+(type===5?.115:0)
    const red=R(1.18,1.69)+warmth
    const spring=R(1.155,1.619)
    const blue=R(1.64,2.46)+(narrow?.795:0)
    const tint=[colour[0]*red,colour[1]*spring,colour[2]*blue]
    // Resolve the midrib in silhouette with one additional vertex.
    // The four corners have transparent margins. Both halves therefore
    // meet at the same ridge without cutting off the scanned outline.
    const fold=(narrow?.218:.136)+.067*sin(sample*3.95+root.y*611.)
    const mid=(left+right)*.5
    for(let j=0;j<3;j++){
      const t=j*.5
      const alongStem=root.clone().addScaledVector(dir,t).addScaledVector(dorsal,curl*sin(t*PI))
      const wing=side.clone().applyAxisAngle(forward,twist*t)
      const normal=V().crossVectors(forward,wing).addScaledVector(forward,-curl*PI/along*cos(t*PI)).normalize()
      const rib=start+(mid-start)*t
      for(const u of j===1?[left,rib,right]:[left,right]){
        const offset=(u-rib)*length
        const p=alongStem.clone().addScaledVector(wing,offset)
        p.addScaledVector(normal,-fold*Math.abs(offset)*sin(t*PI))
        const slope=(offset/breadth)*(fold*3.29+.13)
        const n=normal.clone().addScaledVector(wing,slope).normalize()
        const color=tint.map(x=>x*amount*(.784+.341*t)*(u===rib?1.216:.974))
        add(surf.blade,p,n,u,bottom+(top-bottom)*t,color,min(1,w+t*.089),root,w)
      }
    }
    // 2, 3 and 2 vertices on successive rows. All share the original
    // petiole and wind station at collapse, including its last triangle.
    for(const k of [0,1,3,0,3,2,1,4,3,2,3,5,3,6,5,3,4,6])mesh.tri.push(base+k)
  }
  return function spray(start,advance,normal,across,arc,c){
    const span=advance.length(),direction=advance.clone().normalize()
    // Split a spray out of the original tangent plane. Alternate the
    // youngest leaves so the branch reads as a volume in a bank.
    const tilt=R(-.72,.69)
    const lift=normal.clone().applyAxisAngle(direction,tilt)
    const fan=across.clone().applyAxisAngle(direction,tilt)
    const row=[0,.337,.673,1.].map(w=>{
      const p=start.clone().addScaledVector(advance,w).addScaledVector(normal,span*arc*sin(w*PI))
      p.addScaledVector(lift,w*span*R(-.024,.034))
      return {w,p}
    })
    const terminal=R(.959,1.138)
    row[3].p.addScaledVector(advance,terminal-1)
    row[3].p.y-=narrow?R(.006,.027):R(.001,.014)
    stem(row,.000889,c)
    let spin=R(-PI,PI)
    for(let j=0;j<2;j++){
      const foot=row[1+j]
      const vec=fan.clone().multiplyScalar((j===0?1:-1)*span*R(.168,.36))
      vec.addScaledVector(advance,R(.112,.24)).addScaledVector(lift,R(-.41,.38)*span)
      if(narrow)vec.y-=R(.008,.041)
      const tip=foot.p.clone().add(vec)
      const flex=min(1,foot.w+.24)
      stem([foot,{p:tip,w:flex}],.000532,c)
      const tangent=vec.normalize()
      const edge=axis(tangent)
      for(let k=0;k<4;k++){
        const root=foot.p.clone().lerp(tip,(k+1)/4)
        const dir=edge.clone().applyAxisAngle(tangent,spin).addScaledVector(tangent,R(.61,1.65))
        const len=(narrow?R(.011,.025):R(.01,.022))
        const width=len*(narrow?R(.149,.269):R(.387,.594))
        leaf(root,dir.setLength(len),width,c,R(.79,1.269),foot.w+(flex-foot.w)*(k+1)/4)
        spin+=2.39996
      }
    }
    for(let j=0;j<6;j++){
      const root=row[2].p.clone().lerp(row[3].p,(j+1)/6)
      const dir=fan.clone().applyAxisAngle(direction,spin).addScaledVector(direction,R(.391,1.538))
      spin+=2.39996
      dir.y-=narrow?.4:.113
      const len=narrow?R(.014,.029):R(.011,.024)
      const width=len*(narrow?R(.14,.298):R(.38,.571))
      leaf(root,dir.setLength(len),width,c,R(.916,1.51),.673+.327*(j+1)/6)
    }
  }
}
