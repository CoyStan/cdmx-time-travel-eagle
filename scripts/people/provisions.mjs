import {bolts} from './bolts.mjs'
import {workshop,tau} from '../scenery/workshop.mjs'
import {basket,ceramic,ring} from '../scenery/vessels.mjs'
import {produce} from '../scenery/goods.mjs'
import {smooth} from '../../src/native/math.js'
import {surf as S} from '../../src/native/materials.js'
const {sin,cos,abs}=Math

// The shoulder blades bear the frame. The forehead strap and two cords
// are weighted between the carrier's head and the load.
export function provisions(w,B,type){
  const g=workshop(14432+type*315)
  // The pack indexer watches triangle boundaries without changing the
  // build or the random stream used by the character sculpt.
  if(w.parcel)g.load=name=>w.parcel(g,name)
  const h=B[0].y+.038,z=-.311,head=B[4]
  const cord=0xd4ad6f
  const yoke=(a,b,r=.017)=>g.beam(a,b,r,S.timber,g.pick([0xd5a169,0xac7946,0xd9a778]))
  const line=(path,r=.0053,tint=cord)=>g.tube(path.map(a=>[...a,r]),6,S.plait,tint,{repeat:.191})
  if(type===0){
    const point=[0,h,z-.033]
    basket(g,point,.218,.417,true)
    produce(g,point,.214,.422,1)
    w.parcel?.(g)
    for(let i=0;i<3;i++)ring(g,point,.187+.012*i,.0047,g.pick([cord,0xa34926,0x824b2d]),{y:.11+.116*i})
  }else{
    for(const side of [-1,1]){
      const x=side*.173
      yoke([x,h-.037,z+.154],[x*1.17,h+.733,z+.137])
      yoke([x,h+.009,z+.163],[x,h-.015,z-.173])
      yoke([x,h+.066,z-.145],[x*1.17,h+.696,z+.132],.012)
    }
    for(const y of [0,.37,.663])yoke([-.237,h+y,z+.144],[.234,h+y,z+.148],.018)
    for(let i=0;i<7;i++)yoke([-.203,h-.016,z+.091-.039*i],[.196,h-.016,z+.099-.039*i],.016)
    if(type===1){
      ceramic(g,[-.085,h,z-.006],.139,.278,2,1,2)
      ceramic(g,[.124,h,z-.021],.095,.192,3,2,0)
      for(let i=0;i<3;i++)yoke([-.214,h+.289,z+.091-.091*i],[.216,h+.29,z+.091-.093*i],.013)
      for(let i=0;i<4;i++){
        const y=h+.303+.029*i
        const r=.163+.016*i
        w.parcel?.(g,'bowl',i)
        ceramic(g,[0,y,z],r,.086,4,3,0)
      }
      w.parcel?.(g,'ties')
    }else{
      bolts(w,h,z)
    }
    if(type===1)for(let i=0;i<2;i++){
      const x=.112*(1-i*2)
      line([[x,h+.125,z+.188],[x,h-.056,z+.11],[x,h-.049,z-.171],[x,h+.241,z-.181],
        [x,h+.515,z-.178],[x,h+.584,z-.129],[x,h+.593,z+.115],[x,h+.421,z+.174],[x,h+.116,z+.188]],.008)
    }
    w.parcel?.(g)
    if(type===1)for(let i=0;i<6;i++){
      const a=i*.048+.17
      line([[-.179,h+a,z+.15],[-.213,h+a,z],[-.13,h+a,z-.17],[.12,h+a,z-.173],[.212,h+a,z],[.183,h+a,z+.15]],.0037)
    }
  }
  w.three(g.finish(),S.plain,0xffffff,2)
  const H=head.y+.079
  w.cloth(44,7,(u,t)=>{
    const a=(u-.5)*4.71,k=.0009*sin(t*11+a*1.85)
    const hx=(.082+k)*sin(a)
    const hz=head.z+.006+(.102+k)*cos(a)
    return [[hx,H+.029*t-.011*abs(a)+.002*cos(19*u),hz],0xe4bf87,4,.061,[u*2.61,.011+t*.153]]
  },1,false,S.loom)
  for(const s of [-1,1]){
    const points=[[s*.071,H-.012,head.z-.022],[s*.111,H-.045,-.071],[s*.146,H-.105,-.143],
      [s*.205,h+.388,z+.074],[s*.187,h+.112,z-.022]]
    const weights=p=>{const v=smooth(-.246,.011,p.z);return [[2,1-v],[4,v]]}
    for(const q of [-1,1])w.strand(points.map(v=>[v[0],v[1]+.004*q,v[2]]),.0053,q>0?0xe5bc77:0x99704a,weights,17)
    w.ball(s*.071,H-.012,head.z-.023,.012,.014,.013,0xb28751,4,9)
  }
}
