// Loads of folded cloth, travelling baskets and water jars for the
// canal frontage. Twine compresses the shoulders of the cargo parcels.
import {workshop,tau,offset} from './workshop.mjs'
import {role,surf as S} from '../../src/native/materials.js'
import {simplify} from '../people/wardrobe.mjs'
import {basket,ceramic,ring,coil} from './vessels.mjs'
import {mat,rolls} from './hearths.mjs'
import {produce} from './goods.mjs'
const {PI,sin,cos,abs,sign,exp,min,pow}=Math
const cord=[0xf4d286,0xd79a51,0xdca56e,0xaf7137,0xf1bc67]
const cotton=[0xeee0bd,0xf4e7c6,0xf9ce93,0xf5c593,0xc04c29,0x852d24,0xda8837,0x4c7877,0x224854,0xa13d28]
const ease=x=>sign(x)*pow(abs(x),.384)
function parcel(g,p,width,depth,height,a,pattern){
 const {r,pick,tube,sheet}=g
 const s=sin(a),c=cos(a)
 const base=r(.199,.269),phase=r(0,tau),toy=pick(cotton)
 const fabric=pattern<0?S.loom:S.brocade
 const tex=(u,v)=>[u*.428,pattern<0?v*.621:(pattern+.004+.988*v)*.25]
 const local=(x,y,z)=>offset(p,[c*x+s*z,y,c*z-s*x])
 const point=(u,theta,bulge=0)=>{
   const crease=exp(-1356*(abs(u-.5)-base)**2)
   const round=1-.067*pow(abs(2*u-1),7)-.074*crease
   const end=cos(tau*u)
   const b=.5*height*ease(sin(theta))
   const t=.5*depth*ease(cos(theta))
   const flutter=sin(u*33+theta*2+phase)+.581*cos(u*26-theta*5.)+.394*sin(u*81+theta*3)
   const ridges=.011*sin(9*theta+18*u+phase)+.008*flutter
   const facing=round+.027*flutter+.031*cos(theta*3+u*13)
   const q=sin(PI*u)
   const x=(u-.5)*width+.017*sin(theta*4+phase)*end-.027*(2*u-1)*abs(sin(theta*2))
   return local(x,b*facing+.5*height+.009*q+.51*ridges+bulge*sin(theta),
     t*(round+.011*flutter)+ridges+bulge*cos(theta))
 }
 sheet(42,36,(u,v)=>{
   const theta=tau*(v-.25)
   const shade=.786+.124*sin(theta*7+u*43+phase)+.105*sin(u*PI)
   return [point(u,theta),tex(u,v),shade]
 },fabric,toy)
 for(const e of [0,1]){
   sheet(11,36,(u,v)=>{
     const theta=tau*(v-.25)
     const inner=local((e-.5)*width,.518*height,0)
     const edge=point(e,theta)
     const q=edge.map((x,i)=>inner[i]+(x-inner[i])*u)
     const slip=sin(theta*3.17-.16)*.034*u*(1-u)*4
     q[0]+=c*slip;q[2]-=s*slip
     return [q,tex(u*.16+e*.276,v),.37+.51*u+.116*sin(theta*9)]
   },fabric,toy,!e)
   for(let j=0;j<2;j++){
     const k=e?.912-j*.012:.088+j*.012
     const seam=Array.from({length:39},(_,i)=>[...point(k,i*tau/38,.0015),.0064])
     tube(seam,3,S.loom,0xe5bb81,{wrap:.14,repeat:.314})
   }
 }
 for(const dir of [-1,1]){
   const at=base*dir+.5
   const shade=pick(cord)
   for(let j=0;j<3;j++){
     const tie=Array.from({length:47},(_,i)=>{
       const t=tau*i/46
       return [...point(at+.014*(j-1)+.008*sin(t+phase),t,.012),.009]
     })
     tube(tie,5,S.plait,shade)
   }
   const b=point(at,1.23,.027)
   for(let j=-1;j<=1;j++){
     const at=t=>[.062*cos(t)*c+.018*s*j,.022*sin(t*2)+.011*j,.062*cos(t)*-s+.021*j]
     tube(Array.from({length:13},(_,k)=>[...offset(b,at(tau*k/12)),.011]),4,S.plait,shade)
   }
   const line=[b,offset(b,[.096,.011,.059]),offset(b,[.098,-.087,.118]),offset(b,[.141,-.218,.127])]
   tube(line.map(q=>[...q,.009]),4,S.plait,shade)
 }
 g.seat(p,min(width,depth)*.59,height,.82)
}
function bundle(g,type){
 const {r,pick}=g
 mat(g,[0,.008,0],2.442,1.184,type===0?1:0)
 if(type===0){
   for(let i=0;i<4;i++){
     parcel(g,[-.41+r(-.047,.062),.036+i*.357,-.061],1.176,.794,.376,r(-.167,.113),[0,-1,2,1][i])
   }
   for(let i=0;i<2;i++){
     for(let j=0;j<2;j++)rolls(g,[.436+i*.366,.028,-.197+.362*j],r(1.23,1.87),.174,j)
   }
   coil(g,[.173,.047,.412],.191,5,.012)
 }else if(type===1){
   for(let i=0;i<2;i++){
     for(let j=0;j<2;j++)parcel(g,[(i-.5)*1.113,.041+j*.301,r(-.168,-.072)],1.019,.751,.317,r(-.114,.118),i?1:-1)
   }
   for(let i=0;i<2;i++)parcel(g,[.18,.642+i*.324,-.088],1.177,.651,.34,.114-.178*i,i?3:0)
   rolls(g,[-.918,.057,.418],1.644,.154,1,true)
 }else if(type===2){
   for(const [x,z,radius,h] of [[-.694,-.128,.393,.893],[.26,-.21,.349,.796],[.894,.117,.245,.38],[-.113,.294,.269,.361]]){
     const p=[x,.038,z]
     basket(g,p,radius,h,true)
     produce(g,p,radius,h,pick([0,1,2]))
     if(h>.5){
       for(let j=0;j<3;j++)ring(g,p,radius*(.89+.041*j),.008,0x775433,{y:h*(.241+.231*j),n:23})
     }
   }
 }else{
   ceramic(g,[-.538,.037,-.043],.431,1.037,1,2,2)
   ceramic(g,[.461,.037,-.191],.372,.791,1,0,3)
   ceramic(g,[.878,.047,.352],.201,.278,0,3)
   ceramic(g,[.086,.044,.327],.194,.316,0,1)
   coil(g,[1.022,.031,-.277],.203,6,.012)
 }
}
export function freight(mesh){
 for(let i=0;i<4;i++){
   const g=workshop(661818+7151*i)
   bundle(g,i)
   const geo=g.finish()
   const name='trade_load'+i
   mesh(name,geo,S.plain,role.trade)
   mesh(name+'_mid',simplify(geo,3196),S.plain,role.trade)
   mesh(name+'_low',simplify(geo,747),S.plain,role.trade)
   mesh(name+'_small',simplify(geo,247,true),S.plain,role.trade)
 }
}
