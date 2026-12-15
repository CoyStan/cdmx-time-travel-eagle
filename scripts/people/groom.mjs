// Original hair guides for each fitted head. A continuous pigmented cap
// follows the flow of the comb. Over it sit clumped locks, strays, bindings
// and tubular plaits. Only the cap and the major volumes need survive LOD.
import {Vector3,CatmullRomCurve3} from 'three'
import {smooth,random,linear} from '../../src/native/math.js'
import {surf} from '../../src/native/materials.js'
import {scalp} from './scalp.mjs'
import {coordinates} from './filaments.mjs'
const {sin,cos,hypot,PI,min,max,abs,floor,pow}=Math
const TAU=PI*2
const V=(...p)=>new Vector3(...p)
const mix=(a,b,t)=>a+(b-a)*t
const lighten=(rgb,q)=>rgb.map(c=>c*q)
const palette=[0x201917,0x1e1817,0x2c2927,0x1b1615,0x221916,0x231f1f,
  0x221918,0x191515,0x20191a,0x261f19,0x302e2c,0x282222,0x201814].map(linear)
export function groom(w,body,style){
  const {kind,woman,age}=style
  const {comb,head,seed,sweep,gather,arc}=scalp(body,style)
  const dark=palette[kind]
  const r=random(250873+kind*31931)
  const R=(a,b)=>mix(a,b,r())
  const part=kind===9||kind===3
  const colour=(a,amount=1)=>{
    const grey=smooth(.38,.84,age)
    const salt=.183*grey*(1.4-cos(2*a))
    const varied=1.+.14*cos(a*5.6+seed)+.155*cos(21*a-1.23+seed)+salt
    return lighten(dark,varied*amount)
  }
  // On the cap U follows the length of a strand.
  w.cloth(96,19,(u,v)=>{
    const a=TAU*(u-.5)
    const q=.014+v*.986
    const tint=colour(a,.566+.212*sin(PI*v)+.089*cos(a*33+v*6.4))
    return [comb(a,q).toArray(),tint,4,0,[q+2.,u]]
  },1,true,surf.tress)
  function sheet(cols,rows,points,shade,slot,flow=false,weight=4){
    w.cloth(cols,rows,(u,t)=>{
      const p=points(u,t)
      const gain=.803+.284*sin(t*PI)+.093*cos(6.11*u)
      return [p.toArray(),lighten(shade,gain),typeof weight==='function'?weight(p,t):weight,0,
        coordinates(slot,u,flow?t:1.-t)]
    },1,false,surf.hair)
  }
  // Dense combed undercoat. Span in angle ensures the width naturally
  // tapers as each lock merges into a binding or into the crown.
  const count=56
  for(let i=0;i<count;i++){
    const a0=(i+r()*.4)*TAU/count-PI
    const bend=R(-.043,.044),span=R(.261,.379)
    const length=R(.796,1.071)
    const fall=woman?R(-.017,.027):R(-.081,.014)
    const high=R(1.8,4.83)
    const tuck=R(.411,1.29)
    sheet(3,14,(u,t)=>{
      const q=mix(fall,length,t)
      const k=u-.5
      const a=a0+span*k+bend*sin(t*6+seed)+sweep*.025*t
      const raised=sin(PI*t)*(high+1.6*sin(4.16*u)+.64*cos(11*t))
      return comb(a,q,raised+tuck-.79*abs(k))
    },colour(a0,R(1.831,3.26)),floor(r()*4),gather>.96)
  }
  // Shorter edge layers sweep across the comb. Lighter streaks cluster
  // along the temples and follow the same geometry as the dark locks.
  for(let i=0;i<106;i++){
    const a0=R(-PI,PI)
    const stray=i%3!==0
    const gray=smooth(.471,.74,age)*(.18+.37*smooth(.84,1.69,arc(a0)))
    const salt=r()<gray
    const shade=salt?[.328,.301,.279]:colour(a0,R(1.52,3.19))
    const t0=i%3===0?R(.147,.53):R(-.062,.027)
    const len=R(.275,.683),span=R(.102,.227)
    const high=R(2.6,8.4)+(stray?R(1.,6.):0.)
    const side=R(-.188,.169),step=R(.11,2.17)
    const slot=4+floor(r()*4)+(stray?4:0)
    sheet(2,8,(u,t)=>{
      const q=mix(t0,min(.989,t0+len),t)
      const a=a0+span*(u-.5)+side*t+.031*cos(t*5.38+step)
      const raised=(high+.86*cos(6.4*u)+.67*sin(10.8*t))*pow(sin(t*PI),.76)
      return comb(a,q,raised+.192)
    },shade,slot,woman)
  }
  // Baby hairs. Thin swept edges extend below the dense root layer.
  for(let i=0;i<108;i++){
    const a=TAU*((i+r()*.716)/108-.5)
    const long=i%5===0
    const top=R(.071,.226)
    const drop=R(-.059,.007)*(long?1.53:1.)
    const width=R(.096,.213)
    const bias=R(-.073,.076)-.114*sweep
    const amplitude=R(1.6,3.59)
    const t=long?8:floor(R(4,8))
    sheet(2,7,(u,f)=>{
      const s=mix(drop,top,f),x=a+width*(u-.5)+bias*(1-f)
      const rise=amplitude*(.31+.701*sin(f*PI))
      return comb(x,s,rise)
    },colour(a,R(1.22,2.19)),t)
  }
  // Individual fine curves around the temple, crown and silhouette.
  // The loose ends have a separate material coordinate for motion.
  // Negative U also keeps them out of distant simplifications.
  const fine=random(13061+kind*191)
  const f=(a,b)=>mix(a,b,fine())
  for(let j=0;j<113;j++){
    const temple=j%3===0
    const loose=j%3===1
    const a=temple?(j%2===0?1:-1)*f(.793,1.222):f(-PI,PI)
    const s=loose?f(.077,.681):f(.002,.062)
    const end=loose?min(.989,s+f(.177,.432)):f(-.027,-.112)*(woman&&!temple?.657:1)
    const wind=f(-.167,.209)+sweep*.081
    const curl=f(-.081,.074)
    const lift=loose?f(6.1,14.2):f(1.88,6.15)
    const free=loose?f(4.28,12.1):f(.46,3.01)
    const width=f(.000142,.000318)
    const angle=f(.0,TAU)
    const silver=fine()<smooth(.332,.77,age)*(temple?.523:.287)
    const tint=silver?lighten([.262,.234,.207],f(.61,1.143)):colour(a,f(.772,2.037))
    w.cloth(1,loose?8:6,(u,t)=>{
      const lobe=sin(t*PI)
      const q=a+t*wind+curl*lobe+.011*t*cos(9.*t+angle)
      const rise=lobe*lift+t*free-1.47*(1-t)
      const offset=width*(u-.5)*(1.-.87*t*t)
      const normal=V(cos(q+.33),.44*cos(angle+q),-sin(q+.33))
      const p=comb(q,mix(s,end,t),rise).addScaledVector(normal,offset)
      return [p.toArray(),tint,4,0,[t-3.1,u]]
    },1,false,surf.tress)
  }
  // A separate longitudinal sweep over the temple on the longer cuts.
  if(part||kind===4){
    const hand=kind===4?-1:1
    for(let i=0;i<19;i++){
      const k=R(.052,.95)
      const length=R(1.19,1.96),fall=R(-.11,.051)
      const width=R(.076,.237),height=(kind===9?12:7)+R(-1.51,3.54)
      const a0=R(.031,.328)
      sheet(3,12,(u,t)=>{
        const a=hand*(a0-length*t*.91)
        const q=.06+k*.241+.223*sin(PI*t)+width*(u-.5)+t*fall
        const raised=(height*cos(.94*(u-.5))+1.47*cos(t*13.))*sin(PI*t)
        return comb(a,q,raised+1.11)
      },colour(a0,R(1.89,3.24)),floor(r()*8),true)
    }
  }
  const relative=(x,y,z)=>V(x,y,z).multiplyScalar(.001).add(head)
  const tie=kind===5?0x963d29:kind===8?0xa8643f:kind===12?0x893727:kind===2?0x543929:0x51332a
  // Strand centre as a function of length. Use a parallel-transport
  // frame through bends so the weave remains continuous round the head.
  function plait(nodes,radius,turns,steps,color=dark,weight=4){
    const path=new CatmullRomCurve3(nodes)
    const F=path.computeFrenetFrames(steps,false)
    const pts=path.getSpacedPoints(steps)
    // Trace an eight around the other two strands. The centre crossing
    // reverses depth at each pass. A circular winding leaves a hole
    // down the length of the braid.
    const tilt=(i)=>.19*sin(7.1*i/steps)+.234*i/steps
    const axis=(i,b)=>F[b?'binormals':'normals'][i].clone().applyAxisAngle(F.tangents[i],tilt(i))
    const guides=[]
    for(let j=0;j<3;j++){
      const values=pts.map((p,i)=>{
        const t=i/steps,rot=t*turns*TAU+j*TAU/3+.187*sin(9.19*t+kind)
        const spread=1.-.679*smooth(.924,1.,t)
        return p.clone().addScaledVector(axis(i,false),radius*.877*spread*sin(rot))
          .addScaledVector(axis(i,true),radius*.489*spread*sin(rot*2)).toArray()
      })
      guides.push(values.map(q=>V(...q)))
      w.lock(values,radius*.634,lighten(color,.841+.26*j),weight,steps*2,9)
    }
    return (u,twine,thick=1)=>{
      const idx=floor(u*steps)
      const q=pts[idx]
      const n=axis(idx,false),b=axis(idx,true),t=F.tangents[idx]
      const length=path.getLength()
      const shell=(a,z,k=1)=>{
        // A taut binding follows the outside of the three locks. Blend
        // their support points in each radial direction, including the
        // narrowing of all three tips under the final pair of turns.
        const dir=n.clone().multiplyScalar(cos(a)).addScaledVector(b,sin(a))
        const dz=z+.00068*sin(a+.417)
        const x=min(.997,max(.003,idx/steps+dz/length))
        const j=floor(steps*x)
        const p=V()
        let w=0
        for(const strand of guides){
          const d=strand[j].clone().lerp(strand[j+1],x*steps-j).sub(q)
          d.addScaledVector(t,-d.dot(t))
          const gain=Math.exp(5.6*dir.dot(d)/radius)
          p.addScaledVector(d,gain);w+=gain
        }
        const taper=1.-.79*max(0,(x-.889)*9.)**2
        return p.multiplyScalar(1/w).add(q).addScaledVector(dir,radius*.617*taper*k).addScaledVector(t,dz)
      }
      w.cloth(26,5,(a,v)=>{
        const z=(v-.5)*twine*.00423*thick
        const p=shell(a*TAU,z,.963+.037*sin(v*PI)+.021*sin(a*TAU*4+.4*v))
        return [p.toArray(),tie,typeof weight==='function'?weight(p):weight,0,[a,.291+.271*v]]
      },1,true,surf.loom)
      for(let j=0;j<twine;j++){
        const poly=Array.from({length:23},(_,i)=>{
          const a=i*TAU/22+.031*j
          const z=(j-(twine-1)/2)*.00407*thick+.00072*cos(a*2.-j)
          return shell(a,z,1.+.021*cos(4*a)).toArray()
        })
        w.strand(poly,.00226*thick,j%3===1?0xaf8947:tie,weight,22,6,0,surf.loom)
      }
    }
  }
  if(kind===1||kind===11){
    const long=kind===1
    const weight=p=>{
      const mix=smooth(head.y+.03,head.y-.21,p.y)
      return [[4,1.-mix*.881],[2,mix*.881]]
    }
    const ribbon=plait([comb(0,1,-11),relative(0,71,-136),relative(-8,12,-165),
      relative(-9,-68,-178),relative(13,long?-147:-103,long?-208:-185),
      relative(long?8:-6,long?-249:-129,long?-239:-219)],long?.0221:.0176,long?5.7:3.7,63,dark,weight)
    ribbon(.071,3);ribbon(.952,3,.84)
  }
  if(kind===2||kind===6||kind===10||kind===3){
    const hb=kind===6?28:kind===3?36:kind===10?32:41
    const pin=comb(PI,1,4)
    const root=pin.clone().add(V(kind===10?.007:-.004,.003,-.007))
    const rx=hb*.001,ry=rx*(kind===2?.841:kind===3?.589:.69)
    w.ball(...root.toArray(),rx*.881,ry*.849,rx*.762,lighten(dark,.587),4,17,0,surf.tress)
    for(let i=0;i<10;i++){
      const angle=(i+R(-.137,.15))/10*TAU
      const winding=R(2.31,3.427)
      const rad=R(.182,.275)
      const pitch=R(.836,1.084)
      const knots=Array.from({length:24},(_,j)=>{
        const t=j/23,a=angle+t*winding+.064*sin(12*t+.571*i)
        const envelope=sin(PI*t)*(.943+.062*sin(11.38*t+.783*i))
        const rise=ry*(.031-pitch*cos(PI*t))
        return root.clone().add(V(rx*envelope*sin(a)+.311*rise,rise,rx*.821*envelope*cos(a)-.071*rise)).toArray()
      })
      w.lock(knots,rx*rad,lighten(dark,R(.733,1.47)),4,23,7)
    }
    for(let j=0;j<2;j++){
      const loop=Array.from({length:29},(_,i)=>{
        const a=i*TAU/28
        const y=-ry*.428+.00441*j+.00241*cos(a+.9*j)
        return root.clone().add(V(rx*1.014*sin(a)+.311*y,y,rx*.884*cos(a)-.068*y)).toArray()
      })
      w.strand(loop,.0036,j?tie:0x9f7444,4,26,7,0,surf.loom)
    }
  }
  if(kind===8||kind===5||kind===12){
    // Raised ends held in place with a coloured band, wound from nape
    // to temple. Vary length, angle and width between individuals.
    const high=kind===12?161:kind===5?154:125
    for(const s of [-1,1]){
      const path=[relative(s*6,27,-86),relative(s*24,41,-105),
        relative(s*77,53,-70),relative(s*86,71,2),relative(s*71,88,55),
        relative(s*53,108,76),relative(s*(kind===8?8:39),high,kind===8?74:93)]
      const band=plait(path,kind===8?.01191:.01416,kind===8?4.27:3.76,57)
      band(.861,4)
      if(kind!==8)band(.943,2,.768)
    }
    const p=relative(0,34,-96)
    w.ball(...p.toArray(),.032,.036,.022,dark,4,19,0,surf.tress)
  }
}
