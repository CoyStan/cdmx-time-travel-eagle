// The leftovers of one pitch. Metres in the same frame as trade_bay.
// A folded husk only has six to twelve faces. Its ribs share one anchor
// so it can rock as a whole and settle against the worn stone.
import {workshop,sub,cross,unit,tau} from './workshop.mjs'
import {surf,role} from '../../src/native/materials.js'
const {cos,sin,sqrt,abs}=Math
const straw=[0xb6814c,0xc9a865,0xa2935e,0x987044,0xe5c795,0x9f7939]
const green=[0x755f2e,0x847830,0x8c8a3d,0x5b6226,0x44632d,0x937c3b]
const maize=[0xd39a47,0xe0c370,0xb59f4c,0xc49c5c,0xd3b774,0x9f884d]
const petal=[0xe06d0d,0xf79b1b,0xf2b326,0xcf301f,0xa9311c,0xe9890c]
const thread=[0x995e4e,0x9c7049,0xdebb89,0x8e9877,0x518177,0xc28b43]
const pots=[0x955430,0xb57f5b,0x9b4627,0x995e3a,0xad6b4d]
function pitch(kind,seed){
  const g=workshop(seed)
  const {r,pick,chance}=g
  // UV holds the ground pivot, joints the freedom of motion and a
  // phase per piece. No atlas lookup is needed for the vertex colours.
  function piece(x,z,angle,c,freedom){
    const ca=cos(angle),sa=sin(angle),uv=[x,1-z],phase=r(0,32000)|0
    const position=(u,h,v)=>[x+u*ca+v*sa,h,z-u*sa+v*ca]
    const face=(q,gain=1)=>{
      const n=unit(cross(sub(q[1],q[0]),sub(q[2],q[0])))
      const start=g.point(q[0],n,uv,surf.plain,c,gain,freedom,phase)
      for(let i=1;i<q.length;i++){
        const k=g.point(q[i],n,uv,surf.plain,c,gain*(i===2?1.113:.952),freedom,phase)
        if(i>1)g.index.push(start,k-1,k)
      }
    }
    return [position,face]
  }
  function hull(x,z,w,l,c,turn,thin=false){
    const [p,face]=piece(x,z,turn,c,r(47,115)|0)
    const sag=r(.1,.41)*w,lip=r(.036,.146)*l,shift=r(-.128,.228)
    const cut=thin?.32:r(.011,.357)
    function section(t,size){
      const u=l*t,v=l*t*t*shift
      const h=.001+lip*t*t*t
      const b=w*size*.5
      return [p(u,h+.34*sag*size,v-b),p(u,h,v),p(u,h+sag*size,v+b)]
    }
    const profiles=thin?[[0,.72],[.613,.87],[1,cut]]:[[0,.31],[.238,1],[.71,.633],[1,cut]]
    let last
    for(const [t,span] of profiles){
      const row=section(t,span)
      if(last){
        face([last[0],last[1],row[1],row[0]],.717+t*.117)
        face([last[1],last[2],row[2],row[1]],.848+t*.224)
      }
      last=row
    }
  }
  function chip(x,z,w,l,c,rigid=false){
    const [p,face]=piece(x,z,r(0,tau),c,rigid?0:r(47,126)|0)
    const h=r(.088,.367)*w
    const a=p(0,.001,-.21*w),b=p(.229*l,h+.001,.616*w)
    const u=p(l,.002,-.161*w),v=p(.71*l,h*.819+.003,-.394*w)
    face([a,b,u,v],.813)
    if(rigid)face([u,b,p(l*.615,.001,.411*w)],.42)
  }
  const focus=kind===3?-1.24:kind===1?-1.63:kind===0?.13:r(-1.27,1.27)
  const centre=r(1.517,1.787),blown=r(-.63,.53)
  // Much of the way is swept clear. Folds lodge beside one leg of
  // the counter, with smaller loose pieces working out into the lane.
  for(let i=0;i<(kind===2?5:kind===1?4:11);i++){
    const x=i<3?r(-2.192,2.113):focus+r(-.503,.629)
    const z=i<3?r(1.26,2.607):centre+r(-.241,.711)
    const large=kind===0||kind===3||kind===4
    const leaf=large&&chance(.63)
    const color=pick(leaf?(kind===0?maize:green):kind===2?thread:straw)
    hull(x,z,leaf?r(.024,.063):r(.006,.018),r(.071,.241),color,r(-1.41,1.671)+blown,!leaf)
  }
  const count=[38,14,13,55,28][kind]
  for(let j=0;j<count;j++){
    const a=r(0,tau),rho=r()**1.43
    const front=chance(.711),cx=front?focus:r(-2.33,2.207)
    const z=front?centre+.124+rho*sin(a)*.788:(chance(.254)?r(-1.76,-.673):r(1.31,2.861))
    const x=front?cx+rho*cos(a)*.902:cx
    if(abs(x)>2.423)continue
    const fired=kind===1&&front,blossom=kind===3&&chance(.774)
    const colour=pick(fired?pots:blossom?petal:kind===0?maize:kind===2?thread:chance(.52)?green:straw)
    const w=r(.012,.042)*(fired?1.347:blossom?.827:1)
    chip(x,z,w,r(.71,1.986)*w,colour,fired)
  }
  // Split reed mats and bindings shed narrow fibres near the rear.
  for(let i=0;i<6;i++)hull(r(-2.19,2.12),r(-1.72,-.71),r(.007,.018),r(.1,.234),pick(straw),r(0,tau),true)
  return g.finish()
}
export function remnants(mesh){
  for(let k=0;k<5;k++)for(let i=0;i<2;i++){
    mesh('trade_drift'+k+i,pitch(k,317701+4787*k+67*i),surf.plain,role.chaff)
  }
}
