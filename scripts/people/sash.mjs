// Overlap the two lengths of a twisted band, then fold the loose
// corner down. Hem shadows come from the actual rounded edge. Bone
// weights remain the same along each overlap so it cannot drift free.
import {smooth} from '../../src/native/math.js'
import {surf} from '../../src/native/materials.js'
const {sin,cos,PI,pow,sign,abs,max,min}=Math
const mix=(a,b,t)=>a+t*(b-a)
const round=(x,r)=>sign(x)*pow(abs(x),r)
export function wrap(g,kind,hipY,w,sash){
  const tau=2*PI,phase=kind*1.4741
  const side=kind===3||kind===0||kind===9||kind===10?1:-1
  const width=kind===3?.097:kind===7?.079:kind===6?.112:.093
  const high=hipY+.114
  const tie=.667+.21*sin(phase+1.37)
  const path=(a,t,over=0)=>{
    const x=sin(a),z=cos(a)
    const dip=.016*sin(2.1*x+z*1.67+phase)-.01*max(0,z)**4+.007*t*x+.004*sin(3*a+phase)
    const h=mix(-width-.009,.0,t)+dip
    const twist=20.9*t+1.841*z+.64*sin(a*3+phase)+2.077*x*sin(t*4.+a)
    const thread=.0051*cos(twist)+.0019*cos(2.*twist)+.005*sin(6*a+phase+10.2*t)+.0023*sin(17*a-16*t)
    const recess=.016*smooth(.908,1.,t)
    const layer=thread+over-recess
    const breadth=w+.013+layer-.021*smooth(.064,.863,t)
    const depth=.149+layer-.013*t
    return [breadth*round(x,.741),high+h,.025+depth*round(z,.792),twist]
  }
  const joint=t=>[[0,1.-.48*t],[1,.48*t]]
  g.cloth(72,20,(u,t)=>{
    const a=(u-.5)*tau,[x,y,z,twist]=path(a,t)
    const tint=sash.map(q=>q*(.962+.139*cos(twist)-.112*sin(a)))
    return [[x,y,z],tint,joint(t),.217,[3*u,.147+t*.597]]
  },1,true,surf.loom)
  // A broad diagonal piece crosses the tucked overlap. Return the
  // selvedge under it, keeping the rolled edge in silhouette.
  g.cloth(16,46,(u,t)=>{
    const a=side*mix(-1.76,tie+.197,t)
    const q=u*tau,edge=round(cos(q),.531)
    const flat=round(sin(q),.754)
    const k=.556+.243*sin(t*4.98+phase)+.126*sin(7.1*t+.41)+edge*(.278-.061*cos(t*8.4))
    const slip=smooth(.0,.27,t)*(1.-smooth(.912,.995,t))
    const rise=(.005*flat+.0027*cos(6*edge+9*t+phase)+.014)*slip-.026*(1.-slip)
    const [x,y,z]=path(a,k,rise)
    const c=sash.map(v=>v*(1.141+.133*cos(6.14*edge+phase)+.156*flat-.194*(abs(edge)>.878)))
    return [[x,y,z],c,joint(k),.219,[t*1.173,.238+.156*edge]]
  },1,true,surf.loom)
  if(kind===4||kind===10)return
  const [cx,cy,cz]=path(side*tie,.497,.008)
  const length=kind===3?.132:kind===0?.097:.081
  const fall=kind===7?.069:.041
  for(let j=0;j<2;j++){
    g.cloth(14,19,(u,t)=>{
      const q=tau*u
      const end=smooth(.39,.839,t),fold=sin(PI*t)
      const a=side*(.711+.426*cos(5.84*t+phase))
      const k=round(cos(q),.728),height=round(sin(q),.686)
      const slide=sin(5.37*t+.188)*(j?-.016:.024)+end*(j?-.012:.005)
      const breadth=(.018+.016*end)*k
      const depth=(.009-.006*end)*height+.0033*sin(k*6.1+phase+4*t)-.0021*end*cos(k*8.)
      const lengthwise=slide+breadth*cos(a)+depth*sin(a)
      const outside=.024*fold+.017*end+depth*cos(a)-breadth*sin(a)-.014*(1-smooth(0,.341,t))
      const x=cx+side*(lengthwise*cos(tie)+outside*sin(tie))
      const z=cz+outside*cos(tie)-lengthwise*sin(tie)+.004*sin(16*t+j)
      const y=cy+.024-.02*j+.021*sin(5.93*t+.93*j)+.008*k*cos(4*t)-end*t*(j?fall:length)
      const dye=sash.map(v=>v*(1.189-.13*j+.251*sin(k*3.61+t*5)+.186*height))
      return [[x,y,z],dye,joint(.644*(1.-t)),.223,[.116*k+.53,.281+.253*t]]
    },1,true,surf.loom)
  }
}
