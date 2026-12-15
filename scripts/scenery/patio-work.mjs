import {litter} from './yard-litter.mjs'
// The court is an outdoor room. Drawings share anchors, folds, charges
// of pottery and patches of pigment so a work site reads through a dive.
import {colors,tau,unit,offset} from './workshop.mjs'
import {surf as S} from '../../src/native/materials.js'
import {ceramic,basket,lathe,profiles} from './vessels.mjs'
import {cob,chile} from './goods.mjs'
import {DETAIL} from '../../src/native/scene.js'
const {sin,cos,abs,min,max,sqrt,pow,PI}=Math
const straw=[0xf0be6c,0xf5d992,0xd8ac61,0xd9ae73,0xe5bf74]
const glaze=[0xc3b7aa,0xcdb69e,0xedc097,0xf6d6be,0xe99762,0x827869,0x857978,0xffc79c,0xa7755d]
const kiln=[0xffdeaf,0xecd2b9,0xc18a6e,0x7a5746,0xf1a67b,0xffe5cf,0xc26b41,0x776f67]
const warm=[0xe3b966,0xeebe6c,0xf1c078,0xe5a13e,0xf2b749]
const red=[0xac1909,0xc74423,0xd93710,0xb82f13,0xf45116]
const stripes=[
 [0x9b2019,0xf1ac49,0x98221b,0xbf6d37,0xe5c382],
 [0x204d5a,0x357570,0xdec38b,0x1d5054,0xb45b2b],
 [0x83452e,0xdb7b51,0xe9be78,0xc39b78,0xa65022],
 [0x415779,0xdb9962,0x9f3c26,0x324360,0xe6c883]
]
// Keep the same clay outlines and the UV height of each painted band.
// Straightening the profile at nine metres made a bowl shrink into a jar
// or close its mouth while the player watched.
const courses=[
 [[1,3,5,8,10,12,13,15,17,18,19,20,22],[1,5,10,15,18,22]],
 [[1,3,5,7,10,12,13,14,16,17,18,20],[1,5,10,15,17,20]],
 [[1,3,5,7,8,9,10,11,12,13],[1,5,8,10,13]],
 [[1,3,5,6,8,9,10,11,12,13],[1,5,8,10,13]],
 [[1,3,6,8,10,12,13,15,17,18,19,20,22],[1,6,11,15,18,22]]
]
function vessel(g,lod,base,r,h,type,band,tint,gather=false){
 if(lod===0){
   if(gather)basket(g,base,r,h,true)
   else ceramic(g,base,r,h,type,band,type===0?2:0,tint)
   return
 }
 const rows=gather?[[.66,.012,.55],[.864,.21,.83],[1,.961],[.934,1],[.889,.814,.57],[.118,.96,.43]]:
   courses[type][lod-1].map(i=>profiles[type][i])
 const count=lod===2?(r>.238?5:4):(r>.213?16:11)
 const turns=max(1,Math.round(tau*r/.483))
 lathe(g,base,r,h,rows,count,gather?S.plait:S.slip,gather?0xe3b988:tint,
   (u,t)=>gather?[turns*u,t*h*3.38]:[u,(band+.022+.96*t)*.25])
 if(type===0&&!gather&&lod===1){
   for(const sign of [-1,1]){
    const handle=[[.399,.813],[.82,.844],[1.041,.69],[.91,.546]].map(([dx,dy])=>
      [base[0]+r*dx*sign,base[1]+h*dy,base[2],r*.077,r*.104])
    g.tube(handle,5,S.plain,band===2?0x8a3b25:0xb46b47,{up:[0,0,1]})
   }
 }
}
function spread(g,lod,k,seed){
 const {r,pick}=colors(seed)
 const woven=k>1
 const phase=r(0,tau),style=pick(stripes),cloth=pick(straw)
 const width=woven?2.89:2.29,depth=woven?1.73:1.394
 const W=width*.5,D=depth*.5
 const pos=(u,v)=>{
   const x=.5-u,z=v-.5
   const corner=pow(2*max(abs(x),abs(z)),11)
   const fold=sin(v*21+u*3+phase)+.31*sin(u*23-v*12+phase)
   const ridge=pow(.5+.5*cos(v*29+u*3+phase),5)
   const y=.025+.009*fold+corner*(.022+.015*cos(21*x+13*z))+ridge*(woven?.049:.008)
   return [x*width+.027*sin(3.72*v+phase),y,z*depth+.028*x+.017*sin(9*u+phase)]
 }
 const mats=woven?5:1
 for(let i=0;i<mats;i++){
   const tone=woven?style[i]:cloth
   const cols=lod===0?18:lod===1?6:2,rows=lod===0?(woven?7:18):lod===1?(woven?3:7):1
   g.sheet(cols,rows,(u,t)=>{
     const v=(t+i)/mats
     return [pos(u,v),[u*width*.982,v*depth*.941],.812+.167*t+.054*sin(u*13+v*23),tone]
   },woven?S.loom:S.plait,tone)
 }
 if(lod!==2)for(const edge of [0,1]){
   for(let j=0;j<3;j++){
     const line=[]
     for(let i=0;i<=21;i++){
       const p=pos(edge+(edge?-1:1)*(.011+j*.017),i/21)
       p[1]+=.006
       line.push([...p,j===1?.011:.006])
     }
     g.tube(line,lod===0?5:3,S.plain,j===1?0x692f18:0xf6dc9e)
   }
   if(lod===0)for(let j=0;j<84;j++){
     const p=pos(edge,(j+.35)/84)
     const tip=[p[0]+(edge?-1:1)*r(.024,.086),.019,p[2]+r(-.04,.04)]
     g.tube([[...p,.005],[(tip[0]+p[0])*.5,p[1]+r(-.006,.012),p[2],.004],[...tip,.0027]],3,S.plain,pick(straw))
   }
 }
 // A distinct silhouette for the mats of drying maize and hot peppers.
 if(!woven){
   const fruit=colors(seed+91571)
   const ear=k===0
   const palette=ear?warm:red
   const n=ear?5:7,m=ear?5:8
   for(let i=0;i<m;i++)for(let j=0;j<n;j++){
      const u=.133+.62*(j+.5)/n,v=.064+.86*(i+.51)/m
      const p=pos(u+fruit.r(-.043,.043),v+fruit.r(-.039,.039)),tone=fruit.pick(palette)
      const t=fruit.r(-.737,.77),q=ear?fruit.r(.189,.259):fruit.r(.117,.148),rad=ear?.048:.025
      const forward=unit([1,r(-.033,.053),t])
      const base=offset([p[0],p[1]+rad*.878,p[2]],forward,-q*.47)
      if(lod===0){
       if(ear)cob(g,base,forward,q,rad,tone,(j+2*i)%7===0)
       else chile(g,base,forward,q,tone)
      }else if(lod===1){
       g.tube([[...base,rad*.691],[...offset(base,forward,q*.34),rad*1.22],[...offset(base,forward,q),rad*.31]],4,S.plain,tone)
      }
   }
   if(lod===2)g.sheet(4,3,(u,v)=>{
     const p=pos(.133+u*.628,.074+v*.827)
     p[1]+=.067+.015*cos(u*13+v*11)
     return [p,[u,v],.849+.1*v]
   },S.plain,ear?0xe6ad51:0xbc4621)
 }
 litter(g,lod,seed+57173,(r,j)=>{
   const u=r(-.955,.963),side=j%2?-1:1
   return [u*W,.0016,(D+r(-.04,.098))*side]
 },38)
 // The dark rings of empty baskets or ollas remain even at height.
 vessel(g,lod,[-W-.196,.007,-D*.53],.333,.482,0,k%3,0xf7d7b8,!woven)
 vessel(g,lod,[-W-.263,.009,D*.34],.251,.333,2,1,0xfbe6c5,k===1)
 if(woven&&lod!==2){
   for(let i=0;i<2;i++){
     const y=.151,z=-D*.62+.248*i
     const path=Array.from({length:11},(_,j)=>[-.87+j*.133,y+.012*sin(j),z+.032*cos(j*.55),.113,.114,.936+.052*cos(j*5)])
     g.tube(path,lod===0?14:7,S.loom,style[(i+2)%5],{end:true,repeat:.936})
     if(!lod)for(const x of [-.686,.239]){
        const rope=Array.from({length:27},(_,j)=>[x+.016*j/26,y+.119*sin(j*tau/26),z+.119*cos(j*tau/26),.006])
        g.tube(rope,4,S.plain,0xd1a578)
     }
   }
 }
}
// An everyday group below a wall. Keep objects of two generations
// together, plus a short stack of plates or a single reed carrier.
function pottery(g,lod,seed,style){
 const {r,pick,chance}=colors(seed)
 const groups=[
   [[-.844,-.243,.315,.563,0,0],[-.156,-.226,.272,.411,2,3],[.671,-.193,.367,.622,1,1],
    [-1.017,.354,.206,.162,2,2],[-.604,.285,.141,.101,2,0],[.267,.291,.167,.234,3,0],[1.112,.124,.147,.121,2,3]],
   [[-.891,-.236,.343,.49,3,1],[.021,-.151,.392,.571,0,3],[.746,-.264,.276,.305,2,0],
    [.843,.332,.26,.246,2,1],[-.56,.361,.232,.288,2,0],[.059,.42,.123,.119,2,2]],
   [[-1.034,.16,.237,.298,2,3],[-.517,-.204,.241,.682,4,0],[.335,-.103,.352,.644,4,2],
    [.963,-.24,.185,.231,3,0],[-.22,.409,.147,.138,2,0],[.927,.287,.207,.159,2,1]],
   [[-.923,-.165,.291,.311,2,1],[-.269,-.181,.335,.34,2,0],[.573,-.17,.378,.549,0,3],
    [1.13,.307,.144,.221,1,1],[-.494,.42,.185,.227,3,2],[.104,.389,.15,.101,2,0]]
 ]
 const pots=groups[style]
 const basketAt=style===0?1:style===3?0:-1
 for(const [i,[x,z,radius,height,shape,band]]of pots.entries()){
   const variant=shape===2?pick(glaze):pick(kiln)
   const fill=basketAt===i
   vessel(g,lod,[x,-.003,z],radius,height,shape,band,variant,fill)
   if(shape===2&&!fill&&height<.188&&i%2===0){
     // Stepped rims stay visible at distances at which the detailed
     // coils would flicker. The whole stack casts one filtered shadow.
     const size=height*.23,count=style%3+1,tilt=r(-.034,.034)
     if(lod<2)for(let k=0;k<count;k++){
       const mid=[x+tilt*(k+1)*.194,(k+1)*size+.82*height,z-.014*k]
       lathe(g,mid,radius,.192*height,[[.92,0,.443],[1,.71,.95],[.98,.98],[.91,1],[.87,.23,.52]],lod?8:18,S.slip,variant,
         (u,t)=>[u,.25*(band+.81+.16*t)])
     }
   }
 }
 // Broken sherds and dry fibres rather than a painted rectangular pad.
 litter(g,lod,seed+3147,(r,i)=>{
   const a=i*2.39,side=i%2?-1:1
   return [1.28*r(-1.,1.),.001+r(-.001,.002),r(-.71,.711)]
 },nFragments(style),false)
}
const nFragments=k=>44+7*(k%3)
export function floorKits(pack){
 for(let i=0;i<8;i++){
   const key='patioWork'+i,seed=43943+207911*i
   const make=i>3?(g,lod)=>pottery(g,lod,seed,i-4):(g,lod)=>spread(g,lod,i,seed)
   pack.kit(key,seed,make,{projected:true,first:13.7,second:37.71,far:213,medium:0,remote:0,mask:DETAIL})
 }
}
