import {workshop,lerp,offset,unit,tau,mix} from './workshop.mjs'
import {surf as S,role} from '../../src/native/materials.js'
import {simplify} from '../people/wardrobe.mjs'
import {basket,ceramic,ring,coil} from './vessels.mjs'
import {cob,chile,produce,bouquet} from './goods.mjs'

const {sin,cos,PI,min,max,sqrt,abs,pow,atan2}=Math
const straw=[0xc99f5d,0xddae6c,0xdcb277,0xb48444,0xd99b5a,0xc28a45]
const cloth=[0xf5e4c4,0xc88f4d,0xbd5a34,0x3b7371,0xd59c64,0x8c3024,0xe9dcbf]
const plain=[0xf1dabc,0xdfc8af,0xbda997,0xd29b7e,0xfde5bd]
const maize=[0xfed481,0xe8ac36,0xf8bc57,0xf4d286,0xecbe71,0xe9e3ae,0xd37637]
const red=[0xd23217,0xa51d0f,0xec5b19,0x882019,0xcb4216,0x922719,0xef9e16]
const matcol=[0xd8ac65,0xc1935a,0xf2c580,0xc7884a,0xd09554,0xf6cd8b,0xbb824f]
export function mat(g,center,width,depth,id=0){
  g.stock?.(null)
  const {pick,tube,sheet}=g
  const kind=id===0?S.plait:S.loom
  const tone=pick(id?cloth:matcol)
  const shape=(u,v)=>{
    const x=.5-u,z=v-.5
    const rim=pow(max(abs(x),abs(z))*2,11)
    const flutter=.021*sin(x*11+z*13)+.016*sin(x*13-z*23)
    const lift=.008*cos(u*9)*sin(v*11)+rim*(.033+flutter)
    return [center[0]+x*width+.011*sin(9*v),center[1]+lift+.015,center[2]+z*depth+.031*x+.017*cos(u*9)]
  }
  sheet(15,9,(u,v)=>[shape(u,v),id?[u,v]:[u*3,v*1.76],.896+.067*cos(u*11)+.04*sin(v*11)],kind,tone)
  for(let j=0;j<4;j++){
    const edge=[]
    for(let i=0;i<15;i++){
      const v=i/14,p=j%2?shape(v,j>>1):shape(j>>1,v)
      edge.push([...p,.011])
    }
    tube(edge,4,S.plait,pick(straw),{repeat:1.86})
  }
}
export function rolls(g,p,h,r,k=0,side=false){
  g.stock?.('mat',p,r,h)
  const {sheet,pick,rng,tube}=g
  const tint=k?pick(cloth):pick(matcol)
  const angle=rng()*tau,s=sin(angle),c=cos(angle)
  const warp=g.r(-.083,.082)
  const point=(a,l,t)=>{
    const x=t*cos(a),z=t*sin(a)
    return !side?offset(p,[x+warp*l,l,z]):offset(p,[l,t*cos(a)+r,t*sin(a)+warp*l])
  }
  sheet(36,6,(u,v)=>{
    const a=u*tau*1.94,rad=(.67+.33*u)*r
    const y=v*h+.007*cos(a*3.1)*v
    return [point(a,y,rad),[u,v*h],.566+.476*u]
  },k?S.loom:S.plait,tint)
  for(let j=0;j<2;j++){
    const height=(.14+j*.728)*h
    const shape=Array.from({length:35},(_,i)=>[...point(tau*i/11,height+.004*i,r*1.006),.009])
    tube(shape,4,S.plain,pick(k?straw:cloth))
  }
}
function store(g,id){
  const {pick,r,chance}=g
  const mid=[-.21,.009,.021]
  mat(g,mid,1.81,1.21,id===4)
  if(id===0){
    for(let j=0;j<4;j++){
      const drift=r(-.022,.025)
      for(let i=0;i<15;i++){
        if(chance(.161))continue
        const x=(i-7)*.093-.189+drift
        const radius=r(.026,.043)
        const z=(j-2)*.237+.041+r(-.029,.027)
        cob(g,[x,.021+radius,z],[r(-.179,.171),r(-.022,.045),1],r(.161,.244),radius,pick(maize),chance(.19))
      }
    }
    const q=[.797,0,-.203]
    basket(g,q,.258,.261,true)
    produce(g,q,.239,.274,1)
    for(let j=0;j<5;j++)cob(g,[.904-j*.091,.048,.271],[r(-.7,.184),.059,.86],.241,.041,pick(maize),chance(.577))
  }
  if(id===1){
    for(let k=0;k<147;k++){
      const a=r(0,tau),v=sqrt(r())
      const x=.74*v*sin(a)-.22,z=.431*v*cos(a)
      const h=r(.023,.032)
      chile(g,[x,.035+h+.061*(1-v*v),z],[r(-1,1),.007,r(-1,1)],r(.123,.213),pick(red))
    }
    ceramic(g,[.821,0,-.237],.193,.186,3,2)
    basket(g,[.907,0,.311],.26,.364,false,true)
  }
  if(id===2){
    for(let j=0;j<4;j++){
      const h=r(.168,.227),scale=r(.149,.19)
      const x=j*.392-.844
      for(let k=0;k<2;k++)ceramic(g,[x,.028,-.392+k*.382],scale,h,pick([1,3,4]),0,0,pick(plain))
    }
    for(let j=0;j<5;j++)ceramic(g,[j*.324-.856,.031,.376],.138,.106,3,0,0,pick(plain))
    ceramic(g,[.82,0,-.21],.281,.461,1,0,2)
    ceramic(g,[.776,0,.286],.213,.18,2,0)
  }
  if(id===3||id===4){
    for(let i=0;i<3;i++)rolls(g,[-.873,.027,-.358+i*.312],r(.981,1.384),.152,id===3,true)
    rolls(g,[-.791,.315,-.256],.856,.133,id===3,true)
    rolls(g,[-.828,.32,.059],1.331,.141,id===3,true)
    for(let k=0;k<4;k++)rolls(g,[.752+.19*(k%2),.009,-.307+.248*(k>>1)],r(.69,1.33),.109,id===4)
    coil(g,[.553,.039,.376],.179,5)
  }
  if(id===5){
    for(const [i,x,z,k] of [[0,-.77,-.21,.214],[1,-.213,-.171,.271],[1,.32,-.16,.236]]){
      const q=[x,.038,z]
      ceramic(g,q,k,k*1.26,i,pick([0,1,3]))
      bouquet(g,offset(q,[0,k*.94,0]),k*2.4,14)
    }
    basket(g,[.82,.011,.082],.31,.297,true)
    for(let i=0;i<6;i++)ceramic(g,[i*.239-.83,.021,.284],.102,.109,3,1)
  }
}
export function hearths(mesh){
  for(let i=0;i<6;i++){
    const g=workshop(73143+303411*i)
    store(g,i)
    const asset=g.finish(),name='trade_mat'+i
    mesh(name,asset,S.plain,role.trade)
    mesh(name+'_mid',simplify(asset,1162),S.plain,role.trade)
    mesh(name+'_small',simplify(asset,214,true),S.plain,role.trade)
  }
}
