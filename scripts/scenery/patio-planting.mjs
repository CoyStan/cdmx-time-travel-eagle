import {litter} from './yard-litter.mjs'
// Household beds in a right-handed frame. The long axis runs beside
// the room. Front is +Z, away from the masonry. Lengths are in metres.
// The blades, silk and roots share one morphology across the three LODs.
import {colors,tau,offset} from './workshop.mjs'
import {surf as S,role} from '../../src/native/materials.js'
import {DETAIL} from '../../src/native/scene.js'
const {sin,cos,PI,sqrt,pow,abs,max,min}=Math
const greens=[0x3f5426,0x4e642e,0x658342,0x415d31,0x6e8736,0x71863c,0x747e35]
const deep=[0x354e2d,0x3e602e,0x3b5b29,0x456934,0x546e33,0x435f30,0x4b692c,0x4b6f23]
const dried=[0xb9a052,0xc4ae6c,0xb28a45,0xd4bb7d,0xcdaa67,0xe2c67d]
const marigold=[0xff9608,0xe06c06,0xffb41f,0xfc9a13,0xe77906]
const yAxis=[0,1,0]
const polar=a=>[cos(a),0,sin(a)]
function soil(g,lod,seed,length,width){
 const {r,pick}=colors(seed)
 const tone=pick([0x635348,0x806757,0x775c50,0x685545,0x745e51])
 const e=r(0,tau),w=length*.5,d=width*.5
 // Loose soil raised along an irregular furrow. Edges cross below
 // ground so light cannot leak through when looking along the court.
 g.sheet([22,9,4][lod],[11,5,2][lod],(u,v)=>{
   const x=(1-2*u),z=(2*v-1),edge=max(abs(x),abs(z))
   const size=1.-.041*cos(9*x+3*z)-.072*pow(edge,4)*sin(17*x-6*z+e)
   const ridge=.012*cos(11*z+1.1*sin(7*x+e))+.016*sin(17*x+e+2.13*z)*cos(14*z)
   const hump=1.-pow(edge,5)
   const height=.009+.092*hump-.039*pow(edge,6)+ridge+.007*sin(e+17*x)*cos(z*21)
   return [[x*w*(1-.077*pow(z,4))*size,height,z*d*(1-.083*pow(x,4))*size],
       [u*length*.446,v*width*.446],.591+.363*edge+5*ridge]
 },S.earth,tone)
 if(lod===2)return
 litter(g,lod,seed+2811,(r,j)=>{
   const t=j*2.399+r(-.12,.14)
   const k=r(.89,1.11)
   const x=w*k*Math.sign(cos(t))*pow(abs(cos(t)),.514)
   const z=d*k*Math.sign(sin(t))*pow(abs(sin(t)),.514)
   return [x,.001,z]
 },101,true)
 for(let i=0;i<(lod===0?61:19);i++){
    const a=r(0,tau),x=w*Math.sign(cos(a))*pow(abs(cos(a)),.423),z=d*Math.sign(sin(a))*pow(abs(sin(a)),.412)
    const D=r(.017,.082)
    const P=[x*r(.802,1.02),-.004,z*r(.714,1.091)]
    const t=r(0,tau)
    const count=lod===0?6:3,stone=pick([0x89604b,0x78593b,0xa88965,0x574333,0x917755])
    g.sheet(count,lod===0?2:1,(u,v)=>{
      const angle=u*tau+t
      const rad=D*sqrt(1.003-v*v)*(.825+.17*sin(3*angle+v))
      return [[P[0]+rad*cos(angle),P[1]+D*.737*v,P[2]+rad*.673*sin(angle)],
        [u*.221,v*.09],.429+.524*v]
    },S.gravel,stone,true)
 }
}
// A long C-folded blade. The midrib climbs first, then hangs back from
// its own weight. A dry tip on the oldest whorl twists in the breeze.
function maizeBlade(g,lod,p,a,len,width,lift,droop,tone,phase,flex,base,old){
 const axis=polar(a),side=polar(a+PI*.5)
 const taper=lod===2?1.389:lod===1?1.119:1
 const n=lod===0?6:lod===1?2:1,m=lod===0?12:lod===1?5:2
 g.sheet(n,m,(u,v)=>{
   const t=2*u-1,arch=sin(v*PI)
   const w=width*pow(max(.003,sin(.352+v*2.784)),.731)*taper
   const rib=abs(t)
   const x=len*v*(.72+.28*v)
   const theta=.53*sin(phase+3.*v)+v*1.72*sin(phase+.882)
   const across=w*t*cos(theta)+len*.046*v*sin(phase+v*6.5)
   const q=offset(offset(p,axis,x),side,across)
   q[1]+=len*v*(lift-droop*v)+w*(sin(theta)*t+.377*rib-.073*arch)
   q[1]+=len*.014*v*cos(phase+16.79*v)*(1.+rib)
   const burn=old&&v>.787
   const gain=base*(.684+.314*v+.123*arch+.107*abs(t))*(.956+.123*cos(11.74*u+phase+.87*v))
   return [q,[4.008+.984*u,v],gain,burn?0xc2994c:tone,min(1.,flex+v*(.292+.333*v))]
 },S.plain,tone)
}
function stalk(g,lod,plant){
 const {x,z,h,seed,style}=plant,{r,chance,pick}=colors(seed)
 const phase=r(0,tau),dx=r(-.144,.144),dz=r(-.147,.147),chroma=style===0?greens:deep
 const loc=t=>[x+dx*t+.032*t*sin(phase+t*4.17),.054+t*h,z+dz*t+.027*t*cos(phase+t*5.11)]
 if(lod<2){
   const n=lod===0?12:5
   const axis=Array.from({length:n+1},(_,j)=>{
     const t=j/n,R=.012+.019*(1.-t)
     return [...loc(t),R,R,.48+.52*t,t*.32]
   })
   g.tube(axis,lod===0?6:4,S.plain,0x73812c,{repeat:1.9})
   if(lod===0)for(let j=0;j<8;j++){
      const p=loc(.117),u=polar(phase+j*2.394)
      g.tube([[...p,.008],[...offset(loc(.072),u,.061),.006],[...offset(loc(.022),u,.108),.003]],4,S.plain,0x9d763b)
   }
 }else{
   const p=loc(0),q=loc(.975),u=polar(phase)
   g.panel([offset(p,u,-.038),offset(p,u,.038),offset(q,u,.014),offset(q,u,-.014)],
    S.plain,0x637226,[[0,0],[1,0],[1,1],[0,1]],[.48,.48,.92,.92])
 }
 for(let i=0;i<10;i++){
   const t=.127+.087*i
   const a=phase+PI*i+r(-.73,.73)
   const k=r(.84,1.13)
   const old=i<2&&chance(.74)
   const tone=old?pick(dried):pick(chroma)
   const len=(.342+.318*sin(PI*t))*(.838+.122*h)*k
   const w=(.035+.032*sin(PI*t))*k
   const lift=r(.622,1.032)+t*t*.871
   const droop=lift+(.438-.822*t)*r(.775,1.202)
   if(lod===2&&i%2===0)continue
   maizeBlade(g,lod,loc(t),a,len,w,lift,droop,tone,phase+i,t*.32,.618+.441*t,old)
 }
 if(lod===2)return
 const base=loc(.52),out=polar(phase)
 // Heavy ears remain fastened to the stalk. Fine silk is only
 // resolved in the closest view.
 const end=offset(offset(base,out,.088),yAxis,.242)
 g.tube([[...base,.022],[...offset(offset(base,out,.054),yAxis,.088),.048],[...end,.022]],lod===0?8:4,S.plain,0xb9bc5c,{end:true})
 if(lod===0)for(let i=0;i<6;i++){
   const q=offset(end,polar(tau*i/6),.009)
   g.tube([[...q,.004],[...offset(q,yAxis,.031),.0027],[...offset(offset(q,out,.063),yAxis,r(-.011,.016)),.001]],
     3,S.plain,0x894320)
 }
 const n=lod===0?11:4
 for(let j=0;j<n;j++){
   const spread=polar(phase+j*2.391)
   const q=loc(.931+j*.0048)
   const dist=.079+.047*sin(j)
   const end=offset(offset(q,yAxis,.176+.054*sin(2.76*j)),spread,dist)
   g.tube([[...q,.006,.006,.69,.303],[...offset(loc(1.003),spread,dist*.63),.008,.006,.917,.415],
      [...end,.002,.002,1.12,.591]],3,S.plain,dried[j%5])
 }
}
function squash(g,lod,o,seed,count){
 const {r,pick}=colors(seed)
 for(let k=0;k<count;k++){
   const a=k*2.39996+r(-.169,.169)
   const axis=polar(a),b=polar(a+PI*.5),step=r(.223,.479)
   const foot=offset(o,axis,step*.171)
   const p=offset(offset(foot,axis,step),yAxis,r(.214,.589))
   const width=r(.15,.269),lift=r(-.127,.139),phase=r(0,tau)
   const color=pick(deep)
   if(lod===2&&k%2===0)continue
   if(lod!==2)g.tube([[...foot,.011],[...p,.007,.007,.906,.34]],4,S.plain,0x697e2c)
   g.sheet([9,4,1][lod],[8,4,2][lod],(u,v)=>{
     const t=u*2.-1.,t2=abs(t)
     const wing=pow(max(.01,sin(PI*pow(v,.676))),.55)
     const bite=.927+.108*sin(14.218*v+phase)+.027*cos(51.*v)
     const size=width*(lod===2?1.26:1.)
     const q=offset(offset(p,axis,size*v*1.87),b,size*wing*bite*t)
     q[1]+=lift*v+size*(.476*sin(PI*v)-.29*v*v+.221*t2-.392*t*t+.084*t*cos(phase+v*5.8))
     return [q,[4.003+.994*u,v],.833+v*.217+.089*t2,color,.339+.471*(v+.379*t2)]
   },S.plain,color)
 }
}
function bloom(g,lod,o,seed){
 const {r,pick}=colors(seed)
 for(let k=0;k<11;k++){
   const a=2.4*k,u=polar(a)
   const p=offset(offset(o,u,r(.011,.282)),yAxis,r(.411,.724))
   const color=pick(marigold),radius=r(.044,.081)
   if(lod===2&&k>4)continue
   if(lod<2)g.tube([[...o,.006],[...p,.003,.003,.944,.43]],3,S.plain,0x7b8e41)
   const m=lod===0?16:lod===1?5:1
   for(let j=0;j<m;j++){
     const angle=tau*j/m,axis=polar(angle)
     const span=lod===0?.56:lod===1?.89:1.4
     g.sheet(lod===0?3:1,lod===0?3:1,(u,v)=>{
       const q=offset(offset(p,axis,(v-(lod===2?.5:.044))*radius),polar(angle+PI/2),(u-.5)*radius*span)
       q[1]+=radius*(.546*v+.228*abs(2.*u-1.)+.113*sin(6.32*v+j))
       return [q,[u,v],.694+.429*v,color,.42+.168*v]
     },S.plain,color)
   }
 }
}
function sow(g,lod,seed,style){
 const {r}=colors(seed)
 soil(g,lod,seed+43,3.12,1.551)
 const high=style<=1
 const thick=style===0||style===2
 const plants=[]
 for(let i=0;i<(high?7:4);i++){
   const x=-1.077+(i%(high?4:2))*(high?.701:1.843)+r(-.121,.116)
   const z=(i<(high?4:2)?-.426:.212)+r(-.068,.068)
   const h=(thick?1.37:1.084)*r(.963,1.638)
   plants.push({x,z,h,seed:seed+65237*(i+3),style})
 }
 for(const spec of plants)stalk(g,lod,spec)
 for(let i=0;i<3;i++){
   const x=-.921+i*.893+r(-.121,.13)
   const z=r(.125,.481)
   squash(g,lod,[x,.079,z],seed+i*15339,high?9:14)
   if(i!==1||!high)bloom(g,lod,[x,.084,z+.171],seed+i*31893)
 }
}
export function plantBeds(pack){
 for(let i=0;i<4;i++){
   const seed=33481+i*19471
   pack.kit('patioBeds'+i,seed,(g,lod)=>sow(g,lod,seed,i),{
     projected:true,behavior:role.plant,first:9.41,second:43.36,far:278,medium:0,remote:0,mask:DETAIL
   })
 }
}
