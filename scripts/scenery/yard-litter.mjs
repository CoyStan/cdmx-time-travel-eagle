// Fallen flower heads, curled dry leaves, split husks and short grasses.
// Resting leaves sag at the stem. A few raised tips catch raking light.
import {colors,tau,offset} from './workshop.mjs'
import {surf as S} from '../../src/native/materials.js'
const {sin,cos,pow,abs,max,min,PI}=Math
const straw=[0xbd8b51,0xc59e64,0xc1955b,0x796234,0x9e8140,0xe2b863,0x926f3e,0xefd191]
const grass=[0x6e8137,0x727d36,0x455822,0x637331,0x8b794c,0x434520,0x798437,0x846f33,0x9a9c49]
const yellow=[0xff7e10,0xef8611,0xc24112,0xf39a0b,0xffba41,0xbc5214]
const clay=[0x924f2c,0xd38748,0xe1ad74,0xb6a085,0x73624e,0x6e5a48,0x674139]
const leaves=[0xc9a35e,0x9b6e38,0xb47a43,0x85663d,0x948342,0x907540,0xb28c51]
const stones=[0x9e9184,0x967867,0xc2a07e,0x665748,0xe7d5b3,0x927563]
export function litter(g,lod,seed,place,n,wet=false){
 if(lod===2)return
 const {r,pick,chance}=colors(seed)
 const m=lod===0?n:Math.ceil(n*.31)
 const a0=r(-PI,PI)
 const axis=a=>[cos(a),0,sin(a)]
 for(let i=0;i<m;i++){
   const stone=chance(.163),flake=chance(.171),stalk=chance(.41)
   const [x,y,z]=place(r,i)
   const o=[x,y,z],a=a0+r(-1.3,1.3)+(chance(.5)?PI:0)
   const u=axis(a),v=axis(a+PI/2)
   const pitch=r(.689,1.227)*(.827+.313*cos(a0+a))
   const L=pitch*(stone?r(.045,.103):stalk?r(.129,.362):r(.081,.23))
   const W=pitch*(stone?L*r(.21,.51):stalk?r(.006,.022):r(.018,.057))
   const roll=r(-.573,.573),rise=L*r(.031,.216),bend=L*r(-.28,.28)
   const pigment=stone?pick(stones):flake?pick(clay):stalk?pick(straw):pick(leaves)
   g.sheet(lod?1:2,lod?2:stone?3:4,(s,t)=>{
     const k=2*s-1,shape=sin(PI*t)
     const width=W*(stone?.737+.58*shape:stalk?.793+.233*shape:.085+shape)
     const p=offset(offset(o,u,(t-.5)*L),v,bend*shape+width*k)
     p[1]+=stone?-.004+W*(.21+.81*shape-.55*abs(k)):.0007+rise*(t**4+.146*cos(3*t+a))+
      W*(.167+.428*abs(k)+roll*k*shape)
     // Choose the upward winding. The other side keeps a subdued tone.
     return [p,[s*.241+seed%2,t*.316],.514+.328*shape+.145*t,pigment,wet?.037*t:0]
   },stone?S.basalt:flake?S.plain:S.reed,pigment)
 }
 if(wet)for(let i=0;i<(lod?5:14);i++){
   const [x,y,z]=place(r,i)
   const count=r(3,9),chroma=pick(grass)
   for(let j=0;j<count;j++){
     const a=j*2.41+r(-.27,.27),b=axis(a),side=axis(a+PI/2)
     const base=[x+r(-.034,.034),y-.012,z+r(-.037,.037)]
     const h=r(.074,.331),lean=h*r(.21,.84),width=r(.004,.015)*(lod?1.42:1)
     g.sheet(1,lod?1:3,(s,t)=>{
      const bend=t*(.28+.72*t)
      const p=offset(offset(base,b,lean*bend),side,width*(1.-.963*t)*(2*s-1))
      p[1]+=h*t*(1.-.287*t*t)
      return [p,[s,t],.357+.791*t,chroma,.48*bend]
     },S.plain,chroma)
   }
 }
 if(wet&&!lod)for(let i=0;i<16;i++){
   const [x,y,z]=place(r,i)
   const k=pick(yellow),a=r(0,tau),w=r(.004,.011)
   const d=axis(a),l=axis(a+PI/2)
   g.sheet(1,2,(s,t)=>{
     const p=offset(offset([x,y+.002,z],d,t*.028),l,(2*s-1)*w*(.61+.66*t))
     p[1]+=.007*t*t+.003*s*t
     return [p,[s,t],.71+.35*t,k]
   },S.plain,k)
 }
}
