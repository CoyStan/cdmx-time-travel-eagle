// A short overblouse sewn from a folded panel. Cut two openings in the
// upper side panels, bind their edges and continue the same curves out
// to each sleeve. Charts 6 and 7 share the border's moving cloth nodes
// with chart 2. Distances in this guide are in metres.
import {smooth,linear} from '../../src/native/math.js'
import {surf} from '../../src/native/materials.js'
import {hang,pleat} from './linen.mjs'

const {PI,sin,cos,pow,abs,min,max,sign,round}=Math
const TAU=2*PI
const rect=(x,e)=>sign(x)*pow(abs(x),e)
const mix=(x,y,k)=>x+(y-x)*k
const clamp=x=>max(-1,min(1,x))
const cubic=(a,b,c,d,t)=>mix(mix(mix(a,b,t),mix(b,c,t),t),mix(mix(b,c,t),mix(c,d,t),t),t)
const cuts={
  // Low edge, lateral spread at shoulder, cuff height, cuff width,
  // neckline width, hue, dye load
  1:[.135,.169,1.137,.071,.071,0xf2e7d2,.417],
  5:[.18,.181,1.104,.077,.076,0xfbeed4,.914],
  8:[.097,.163,1.171,.069,.071,0xffedd0,.657],
  12:[.134,.183,1.146,.072,.076,0xeee0c2,.912]
}
export function huipil(g,body,style){
  const {kind,working}=style
  const B=body.pivots,neck=B[3],base=B[0].y+.119
  const [drop,breadth,cuff,radius,collar,hue,dye]=cuts[kind]
  const pigment=linear(hue)
  const phase=.52*kind
  const cols=80,rows=35,j0=26
  g.lower=false
  const before=g.indices.length
  const start=hang(g,cols,rows,(u,t)=>{
    const a=u*TAU+PI,c=cos(a),s=sin(a)
    const fold=pleat(u,t,phase*6.)+.008*sin(9*a+t*3.2+phase)+.003*cos(a*15-t)
    const side=smooth(.617,.993,abs(s))
    const front=max(0,c),back=max(0,-c)
    const cap=smooth(.863,1.009,t)
    const lap=working?1.-smooth(.02,.465,t):0.
    const bust=smooth(.392,.631,t)*(1.-smooth(.642,.911,t))
    const load=smooth(.1,.611,t)*(1.-smooth(.671,.983,t))
    const recess=side*smooth(.419,.622,t)*(1.-smooth(.629,.819,t))
    const seat=1.-smooth(.111,.484,t)
    const yoke=smooth(.723,.863,t)
    const shoulder=breadth+.005*sin(phase+3.14*t)
    const corner=.017*cos(4*a+phase+.6*t)+.009*sin(7*a+phase-t)
    const width=mix(.211+.005*seat-.022*load+.006*cos(5*t)+.012*lap,shoulder,yoke)
    const w=mix(width+fold*(.638-.224*side)-.038*recess,collar,cap)
    const d=mix(.138+.037*bust*front+.006*back-.014*load+(working?.016:.047)*seat+.057*lap+fold*.872,.073,cap)
    const centre=mix(.045,neck.z+.019,cap)
    const pinch=.004*cos(2.3*phase+17.4*t+5*a)*smooth(.371,.623,t)
    const arc=side*(smooth(.646,.901,t)-smooth(.899,.999,t))
    const line=mix(base-drop,neck.y+.004,t)+corner*(.16+.834*seat)+.047*arc
    const y=line-(.038*front**4+.007*back)*cap+pinch
    const x=rect(s,.768)*w
    const z=centre+rect(c,.893)*d+.032*lap*front-.008*yoke*front
    const attach=.26*cap
    const arm=side*(.047+.082*yoke)*(1.-cap)
    const lower=1.-smooth(.961,1.221,y)
    const hips=max(.917*lap,.829*(1.-smooth(.898,1.079,y)))
    const bind=side>0.&&y>1.134?[[2,1.-arm-attach],[s>0?8:14,arm],[3,attach]]:
      [[0,hips],[1,lower*(1.-hips)],[2,(1.-lower)*(1.-hips)-attach],[3,attach]]
    const stain=1.-seat*.054+.043*fold/.019-.041*load*cos(a*5.+phase)
    return [[x,y,z],pigment.map(v=>v*stain),bind,dye]
  },1,true,.351,2)
  // The cloth solver still needs the full coarse panel. Remove just the
  // original render quads behind each opening after sampling its nodes.
  const end=g.indices.length
  let dst=before
  for(let at=before;at<end;at+=6){
    const cell=(at-before)/6,i=cell%cols,j=Math.floor(cell/cols)
    const gap=(i>=15&&i<25)||(i>=55&&i<65)
    if(gap&&j>=j0-5&&j<j0+5)continue
    for(let k=0;k<6;k++)g.indices[dst++]=g.indices[at+k]
  }
  g.indices.length=dst
  g.trimOrphans=true
  for(const side of [-1,1]){
    const i0=side===1?60:20
    const arm=side===1?8:14,chart=side>0?7:6
    const shoulder=B[arm],elbow=B[arm+1]
    const length=(shoulder.y-cuff)/(shoulder.y-elbow.y)
    const cx=abs(mix(shoulder.x,elbow.x,length)),cz=mix(shoulder.z,elbow.z,length)
    const sectors=40,steps=15
    const rim=u=>{
      const x=clamp(8*abs((u+.25)%1-.5)-2),y=clamp(2-8*abs(u-.5))
      return start+(j0+round(5*y))*(cols+1)+i0+round(5*x)
    }
    const baseId=g.cloth(sectors,steps,(u,t)=>{
      const seam=rim(u)
      const [x0,y0,z0]=g.p.slice(3*seam,3*seam+3)
      const a=u*TAU,s=sin(a),c=cos(a),top=.5-.5*c
      const v=1.-t
      const bump=sin(PI*v)
      const lip=1.-smooth(.0,.052,t)
      const seamFold=.0049*sin(8*a+.613*phase+t*3)+.0029*cos(5*a+2.81*t-side)+.0021*sin(4*a+14*t)
      const gather=(1.-top)*(.0034*cos(6.*a+16*t)+.0041*sin(8*t+3*a+phase))
      const r=radius+seamFold+gather+.006*lip
      const hemX=cx-rect(c,.85)*r
      const hemZ=cz+side*rect(s,.938)*(r+.012)
      const hemY=cuff+.004*c+.011*s-.011*cos(3.*a+phase)+.008*side
      const loose=top**1.21
      const shoulderX=abs(x0)+.081*loose+.021*s*s
      const shoulderY=y0+loose*.012+.006*c
      const elbowX=hemX-.031*loose+.012*cos(a*5-phase)
      const elbowY=hemY+.152*loose+.045*s*s
      const x=side*(cubic(abs(x0),shoulderX,elbowX,hemX,v)-bump*c*(.007+seamFold))
      const y=cubic(y0,shoulderY,elbowY,hemY,v)+bump*(.006*sin(4*a+phase+t*4)-.013*(1.-top))
      const z=mix(z0,hemZ,v)+bump*side*s*(.004+seamFold+gather)
      const tension=.086+.886*smooth(.0,.76,v)+.023*v
      const shade=.965+.04*cos(4*a+phase+side)-.129*lip+.044*sin(13*a+t)
      return [[x,y,z],pigment.map(c=>c*shade),[[2,1.-tension],[arm,tension]],dye,[16*chart+u,t]]
    },1,true,surf.brocade)
    for(let i=0;i<=sectors;i++){
      const a=rim(i/sectors),b=baseId+(sectors+1)*steps+i
      // Preserve the exact quantised skin weights on the UV split.
      for(let k=0;k<4;k++)g.joints[4*b+k]=g.joints[4*a+k]
      for(let k=0;k<3;k++)g.p[3*b+k]=g.p[3*a+k]
      g.seam.push([a,b])
    }
  }
}
