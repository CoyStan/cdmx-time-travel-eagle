import {wrap} from './sash.mjs'
import {fasten} from './knot.mjs'
// Shape an overlapping belt and full underwrap before laying free woven
// ends over it. The mantle crosses the collarbones and rises over the
// upper arms. Its back and front now belong to one continuous cloth.
import {smooth,linear} from '../../src/native/math.js'
import {surf} from '../../src/native/materials.js'
import {hang,pleat} from './linen.mjs'

const {PI,abs,max,min,sign,pow,sin,cos}=Math
const TAU=PI*2
const mix=(a,b,t)=>a+(b-a)*t
const rect=(a,e)=>sign(a)*pow(abs(a),e)
export function underwrap(g,body,style,weights){
  const {kind,carrier}=style
  const hip=body.pivots[0],leg=body.pivots[5]
  const w=leg.x+.079
  const phase=kind*1.4741,high=hip.y+.114,centre=.018
  const pigment=kind===6||kind===3||kind===7?0xdac295:kind===10?0xb7834a:0xe6d4ad
  g.lower=true
  // Keep an overlapping layer at the waist during leg flexion. The
  // returning diagonal sits just under the sash.
  hang(g,64,21,(u,t)=>{
    const a=(u-.5)*TAU,x=sin(a),z=cos(a)
    const hem=hip.y-.142-.061*z*z+.014*x+.007*cos(5.*a)+.019*x*z
    const k=smooth(.23,1.,t)
    const folder=pleat(u,t,phase)*(.61-.41*k)+.007*sin(3.41*a+18.34*t)*(1-t)+.004*cos(9*a+24*t)
    const y=mix(hem,high-.037,t)+.017*x*t*(1.-t)+.004*cos(7*a+t*6)
    const px=rect(x,.789)*(w+.012+folder*.741+.008*(1-k)-.027*k)
    const pz=centre+rect(z,.727)*(.131+folder*.681+.006*(1.-k)-.009*k)-.003*k
    return [[px,y,pz],pigment,weights(px,y,pz),carrier?.118:.29]
  },1,true,.198)
  const warm=[0x864c32,0x743e28,0xb1724c,0x434a44,0x80502f,0x945431,0x956035,0x8a4d35,0x813921,0x844033,0xaa7456]
  const sash=linear(warm[kind]??0x7a3e21)
  wrap(g,kind,hip.y,w,sash)
  const endLength=(carrier?.324:kind===2?.426:kind===10?.378:.351)
  for(const back of [false,true]){
    const s=back?-1:1
    const length=endLength*(back?.842:1.)+(kind%3)*.019
    hang(g,30,21,(u,t)=>{
      const side=u*2.-1.
      const fold=.007*cos(17.*u+1.48*t+phase)+.0038*sin(6.24*t+32*u)-.005*side*side+.0031*sin(52*u-6.14*t)
      const x=s*(side*(.088+.008*(1.-t)-.021*t*t+.009*cos(phase))+.021*sin(phase+1.774*t)+.003*cos(6*t))
      const y=high-.017-length*(1.-t)-.007*cos(6*u+t)+(.009*sin(3.4*side+phase)+.021*side*cos(phase))*(1.-t)
      const tuck=smooth(.793,.967,t)
      const z=.018+s*(.182+.007*sin(t*2.11+phase*.3)+fold*(1.-.771*tuck)-.087*tuck)
      const bias=.538*(1.-smooth(.08,.87,t))
      const foot=smooth(-.161,.161,x)
      const legs=[[0,1.-bias],[17,bias*foot],[18,bias*(1.-foot)]]
      return [[x,y,z],back?0xdac499:0xf3dfb4,legs,carrier?.289:.731]
    },1,false,.249,back?4:3)
  }
}

// A tilmatli drawn into a narrow knot. The outside edge passes over
// the deltoid and falls behind the arms. On a reach the raised elbow
// passes through the open side of the garment. Control rails follow
// the chest, the shoulder line and the twist of the neck.
function rail(knots,u){
  const n=knots.length,v=(u+1)*n
  const j=Math.floor(v),t=v-j
  const a=knots[(j-1)%n],b=knots[j%n],c=knots[(j+1)%n],d=knots[(j+2)%n]
  return b.map((x,k)=>x+.5*t*(c[k]-a[k]+t*(2*a[k]-5*x+4*c[k]-d[k]+t*(-a[k]+3*x-3*c[k]+d[k]))))
}
export function mantle(g,body,style){
  const {kind}=style
  const neck=body.pivots[3],shoulder=body.pivots[8]
  const hand=kind===3?-1:kind===2?1:0,phase=kind*1.21
  const short=kind===9
  const cut=kind===3?.626:short?.859:.702
  const breadth=(shoulder.x+.077)/.254
  const shift=shoulder.y-1.334
  const ex=kind===2?.011:kind===3?.0088:.004
  // The first point is centre back. Follow one selvedge over each
  // shoulder to the chest. Tailor height and length to the wearer.
  const pair=rail=>rail.concat(rail.slice(1,-1).reverse().map(([x,y,z])=>[-x,y,z]))
  const outer=pair([[0,cut,-.231],[-.143,cut+.042,-.196],[-.221,cut+.139,-.164],[-.234,1.143,-.117],
    [-.207,1.342,-.081],[-.183,1.426,.012],[-.154,1.401,.099],
    [-.129,1.284,.152],[-.098,1.182,.187],[-.064,1.121,.204],[0,1.094,.216]])
  const middle=pair([[0,1.293,-.133],[-.079,1.288,-.126],[-.128,1.312,-.108],[-.156,1.349,-.086],
    [-.169,1.414,-.051],[-.152,1.442,.016],[-.129,1.429,.079],
    [-.112,1.381,.111],[-.078,1.344,.146],[-.039,1.323,.16],[0,1.309,.168]])
  const rim=pair([[0,1.439,-.078],[-.029,1.44,-.074],[-.053,1.443,-.068],[-.068,1.451,-.053],
    [-.079,1.459,-.031],[-.082,1.459,.006],[-.083,1.453,.041],
    [-.072,1.447,.069],[-.055,1.43,.087],[-.031,1.418,.098],[0,1.414,.105]])
  const knot=hand?[hand*.118,1.443+shift,.087]:[.023,1.419+shift,.139]
  const tint=short?0xe0c89c:0xfff9e7
  const dye=short?.454:.946
  hang(g,112,35,(u,t)=>{
    const a=(u-.5)*TAU
    const s=sin(a),c=cos(a),front=max(c,0),back=max(-c,0)
    const tied=hand?s*hand:front
    const across=smooth(.47,.94,abs(s))
    const over=smooth(.71,.998,abs(s))**2
    const cap=smooth(.24,.99,t)
    const [x,y,z]=rail(outer,u)
    const control=rail(middle,u),rimP=rail(rim,u)
    const diagonal=hand*max(-.91,min(.86,s))*.068
    const hem=[
      x+(back*.021+.009)*(1.-over)*s+.008*sin(4*a+phase),
      y+(1.-over)*(.013*sin(5*a+phase)+diagonal+(short?.078*front:.0)),
      z-.017*back+.018*across*front+.008*cos(3*a+phase)
    ]
    const acrossChest=smooth(.052,.338,front)
    const span=t<.65?t/.65:(t-.65)/.35
    const smoothJoin=(v,i)=>{
      const p=t<.65?hem:control,q=t<.65?control:rimP
      const v0=t<.65?q[i]-p[i]:(q[i]-hem[i])*.189
      const v1=t<.65?(rimP[i]-p[i])*.641:q[i]-p[i]
      const k=v*v*(3-2*v)
      return mix(p[i],q[i],k)+v*(1-v)*(v0*(1-v)-v1*v)
    }
    const cx=smoothJoin(span,0),cy=smoothJoin(span,1),cz=smoothJoin(span,2)
    const top=over+.43*(1.-over)*cap
    const frontFold=sin(PI*t)
    const line=phase+.71*t+.66*sin(u*TAU*3+t*3)+.341*sin(4.33*a+6*t)
    const bias=1.-cap
    const fold=pleat(u,t,phase)*.511+.0117*cos(a*9+line)+.0066*sin(a*18+2*t+phase)
    const pull=smooth(.14,.916,tied)
    const scarf=.0052*sin(42*t+3.6*cos(3.4*a+phase))+.0078*cos(21*t+5*a+phase)
    const ripple=(1.-.51*cap)*(fold*.943+scarf*(.41+pull*.746))*mix(1.,.54,over)
    const radial=ripple+.006+.003*sin(2*a+phase)+.005*frontFold*(1.-cap)
    const lift=-(.021+.003*frontFold)*over*(1.-smooth(.42,.968,t))
    const px=cx*breadth+radial*s*(1.-top*.69)+.014*front*hand*frontFold
    const py=cy+shift+lift+radial*top+.01*bias*cos(6*a+phase)
    const tension=(.009+.047*(1.-t))*(1.-smooth(.52,1.,t))
    const snug=front**.84*tension+.012*across*front*(1.-t)
    const pz=cz+radial*c*(1.-.72*over)+acrossChest*ex+.0081*acrossChest*smooth(.066,.147,abs(cx))-snug+.019*back*(1.-t)
    const collar=smooth(.78,.988,t)*.196
    const lag=back*(1.-smooth(.051,.614,t))*.371
    const hinge=over*(.036+.043*(1.-cap))
    const weight=[[2,1.-collar-lag-hinge],[3,collar],[19,lag],[s>0?8:14,hinge]]
    return [[px,py,pz],tint,weight,dye]
  },1,true,.169,2)
  fasten(g,knot,hand||1,dye,short)
}
