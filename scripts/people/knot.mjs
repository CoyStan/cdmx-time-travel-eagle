// The corners of the mantle meet over the clavicle. Each folded length
// changes from a gathered roll inside the knot to broad, pleated cloth
// under its own weight. Dimensions on the guides are millimetres.
import {Vector3,CatmullRomCurve3} from 'three'
import {surf} from '../../src/native/materials.js'
import {smooth,linear} from '../../src/native/math.js'
const {sin,cos,min,max,sign,abs,PI,pow}=Math
const tau=2*PI
const flatten=(x,e)=>sign(x)*pow(abs(x),e)
export function fasten(g,at,side,dye,front){
  const origin=new Vector3(...at)
  const guide=[
    [[29,-13,-26],[17,6,-13],[-5,13,-11],[-20,5,1],[-14,-10,14],[2,-16,18],[15,-7,11],[20,7,12],[13,18,20],[-2,11,28],[-11,-7,34],[-14,-29,39],[-20,-54,49],[-22,-78,54]],
    [[-52,-33,1],[-34,-13,-3],[-16,3,3],[-7,13,14],[7,15,24],[17,6,19],[10,-4,14],[-3,-5,13],[-8,1,18],[2,5,26],[20,-3,36],[34,-17,38],[44,-36,36],[51,-51,32]]
  ]
  for(const [strand,path] of guide.entries()){
    const curve=new CatmullRomCurve3(path.map(([x,y,z])=>{
      const fall=front?1:1.123
      return new Vector3(.001*x*side,.001*y*fall,.001*(z+(front?7:0))).add(origin)
    }))
    const bands=20,rows=42
    // Transport the width backward from the hanging selvedge. Never
    // rebuild the frame from world up along a vertical piece of cloth.
    let axis=new Vector3(side,0,.12)
    const pose=[]
    for(let i=rows;i>=0;i--){
      const u=i/rows,v=curve.getTangentAt(u)
      axis=axis.addScaledVector(v,-axis.dot(v)).normalize()
      const roll=.62*sin(u*6.8+strand)+1.03*sin(9.27*u+1.28)*(1.-u)
      const x=axis.clone().applyAxisAngle(v,roll)
      pose[i]={at:curve.getPointAt(u),x,y:new Vector3().crossVectors(v,x),v}
    }
    const linen=linear(strand?0xf7e4bc:0xfff6dd)
    function sample(u,i){
      const {at,x,y,v}=pose[i]
      const t=i/rows,a=tau*u
      const loose=smooth(.66,.99,t)
      const width=.0114+.0022*cos(4.45*t+strand)+loose*(strand?.0069:.01)
      const depth=(.0071+.0009*sin(8.14*t+strand*3))*(1.-.76*loose)*(1.-.998*smooth(.968,1.,t))
      const warp=flatten(cos(a),.853)
      const ridges=sin(warp*7.67+t*2.7)+.461*sin(warp*13.87-3.166*t)
      const fold=(.00117+.001729*loose)*ridges
      const hem=loose*loose*(.00372*warp+.00151*cos(5.19*warp+strand))
      const curl=flatten(sin(a),.719)*depth+fold
      const p=at.clone().addScaledVector(x,width*warp).addScaledVector(y,curl).addScaledVector(v,hem)
      const stripe=abs(warp)>.887
      const c=linen.map((f,k)=>f*(stripe?[.61,.411,.269][k]:1.)*(.942+.066*ridges+.031*cos(tau*t*2.6+a)))
      // Repeat only a small area of the weaving. The border follows
      // the real cut edge as the corner opens out of the knot.
      return [p.toArray(),c,2,dye,[.367+.047*warp,.231+t*.765]]
    }
    g.cloth(bands,rows,(u,t)=>sample(u,Math.round(t*rows)),1,true,surf.loom)
    for(let j=0;j<11;j++){
      const st=.023+j*.045
      const p=new Vector3(...sample(st,rows)[0])
      const x=pose[rows].x
      const reach=.0037+.0027*sin(j*5.971+strand)
      const points=[p.toArray(),p.clone().addScaledVector(x,-.0006).add(new Vector3(0,-reach*.57,.0006)).toArray(),
        p.clone().addScaledVector(x,.00096*sin(3*j)).add(new Vector3(0,-reach,-.0006)).toArray()]
      g.strand(points,.00061,linen,2,3,3,dye,surf.loom)
    }
  }
}
