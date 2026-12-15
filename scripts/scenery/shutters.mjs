// A rolled shade and a hanging string of maize. The textile is gathered
// over a cane, with two actual rope loops and separate frayed edges.
import {workshop,tau,lerp,offset} from './workshop.mjs'
import {role,surf as S} from '../../src/native/materials.js'
import {simplify} from '../people/wardrobe.mjs'
import {cob,chile} from './goods.mjs'
const {sin,cos,max,min,PI,abs}=Math
const twine=[0xdaa875,0xe7c987,0xd6b386,0xb6884d]
function blind(style){
  const g=workshop(8617+670*style)
  const {r,pick}=g
  const umber=0x805532
  const w=2.417,over=style===2?.72:.32
  const plait=style===0
  const dye=plait?S.plait:S.brocade
  const sag=t=>over+.083*sin(t*PI)+.103*(t-.5)+.013*sin(22*t)
  const tone=plait?0xe4bb78:0xfff8ea
  const uv=(u,v)=>plait?[u*1.67,.256+.237*v]:[u*.741,(style+.022+.961*v)*.25]
  g.beam([-w*.571,.006,.043],[w*.558,-.019,.04],.053,S.timber,umber)
  g.sheet(64,19,(u,v)=>{
    const f=sin(u*31.62+v*1.347)
    const crease=.028*sin(u*67+f)+.029*f
    const z=-.011-.066*sin(PI*v)-.027*cos(5*u)+crease*sin(PI*v)
    const p=[(u-.5)*w,-sag(u)*v+.014,z]
    return [p,uv(u,v*.716),.91+.106*f,undefined,sin(PI*v)*.166,1]
  },dye,tone,true)
  // The cloth wraps round the roller as well as hanging from it.
  const at=(u,v,rad)=>{
    const a=tau*v
    return [(u-.5)*w,sin(a)*rad-sag(u),.076+cos(a)*rad]
  }
  g.sheet(51,14,(u,v)=>{
    const radius=(.082+.011*sin(46*u+5*v)+.008*sin(17*u+2*v))
    return [at(u,v,radius),uv(u,.706+.259*v),.853+.171*cos(tau*v),undefined,.029,1]
  },dye,tone)
  g.tube(Array.from({length:27},(_,i)=>[...at(i/24-.038,.5,0),.064]),11,S.timber,umber,{end:true})
  for(const x of [.11,.893]){
    const u=(x-.5)*w
    for(let j=-1;j<=1;j++){
      const loop=[]
      for(const side of [-1,1]){
        const h=sag(x)
        for(let i=0;i<9;i++){
          const f=i/8
          const t=PI*(f+(side===1?0:1))
          const id=side===1?.071:.113
          const z=(side===1?.034:.076)+id*cos(t)
          const a=(side===1?0:-h)+id*sin(t)
          loop.push([u+j*.022+.006*cos(t),a,z,.013])
        }
      }
      loop.push(loop[0])
      g.tube(loop,5,S.plait,pick(twine))
    }
    for(let j=0;j<3;j++){
      const n=(j-1)
      const p=at(x,-.239,.095)
      const b=offset(p,[.016*n,-.113,.013])
      const q=offset(b,[r(-.069,.084),r(-.152,-.062),.012])
      g.tube([[...p,.016],[...b,.012],[...q,.008]],4,S.plait,pick(twine))
    }
  }
  return g.finish()
}
function strands(style){
  const g=workshop(51691+style)
  const {r,pick}=g
  const N=style?5:7
  const at=u=>[(u-.5)*2.39,-.223*sin(u*PI),.086*sin(PI*u)]
  g.tube(Array.from({length:25},(_,j)=>[...at(j/24),.014]),6,S.plait,0xe0b882)
  for(let j=0;j<N;j++){
    const pt=at((j+r(.212,.73))/N)
    const low=offset(pt,[r(-.029,.037),r(-.083,-.263),.026])
    g.beam(pt,low,.0067,S.plait,pick(twine),4)
    if(!style){
      for(let i=0;i<4;i++){
        const p=lerp(pt,low,.718+i*.086)
        const a=tau*(i*.26+j*.611)
        cob(g,p,[.424*cos(a),-1,.488*sin(a)],r(.191,.317),.036,pick([0xf9d883,0xc38131,0xcf9e4f,0xe2ae41]),i<2)
      }
    }else{
      for(let i=0;i<24;i++){
        const p=offset(low,[.008*i,-.02*i,0])
        const a=2.41*i+j
        chile(g,p,[cos(a),-.277-.056*i,sin(a)],r(.109,.201),pick([0xbb2a10,0xe43d13,0xd64815,0x922117]))
      }
    }
  }
  return g.finish()
}
export function shutters(mesh){
  for(const [name,fn,n] of [['blind',blind,3],['strand',strands,2]]){
    for(let j=0;j<n;j++){
      const g=fn(j)
      for(let k=0;k<2;k++)mesh('arcade_'+name+j+k,k?simplify(g,811):g,S.plain,role.awning)
    }
  }
}
