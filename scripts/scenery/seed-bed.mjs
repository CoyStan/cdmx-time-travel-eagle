// A low, soil-filled basket. Floor and coping levels vary independently
// across the roofs. The basket is scaled to the measured rise and the
// stems have the same footprint as the collars of the runners above.
import {tau,offset,unit,sub,scale,mix} from './workshop.mjs'
import {surf as S} from '../../src/native/materials.js'
const {sin,cos,sqrt,abs}=Math
const lash=[0xc5a275,0xaf884c,0xcdb882,0xa37941,0xd2a871]
const coarse=[0x85664a,0x75452c,0x80583a,0x5e4128,0x8c684a]
export function seedBed(g,level,roots,blade){
 const rings=level===0?48:level===1?19:9
 const phase=g.r(0,tau)
 const dye=g.pick([0xffe9ce,0xe6c59e,0xd0ac75,0xffdb9b])
 const x=.415,z=.184,h=.637,foot=-.361
 function edge(t,r,height){
  const width=r*(1.+.023*sin(t*3+phase)+.012*sin(7*t+height+.371))
  const y=height*(1.+.028*sin(t*5+phase)+.014*sin(t*9+height))
  return [width*x*sin(t),y,foot+width*z*cos(t)]
 }
 const rows=level===0?[[.032,.006,.39],[.79,.006,.47],[.84,.075,.73],[.97,h-.137,1],[1.,h-.021,1.09],
   [1.004,h,1.13],[.97,h+.026,1.19],[.947,h,.96],[.91,h-.102,.55],[.846,h-.197,.46]]:
   [[.811,.004,.61],[1,h,1.11],[.855,h-.224,.31]]
 g.sheet(rings,rows.length-1,(u,v,i,j)=>{
   const [r,y,gain]=rows[j]
   return [edge(u*tau,r,y),[u*4.0,y*1.69],gain]
 },S.plait,dye)
 g.sheet(rings,level===0?8:level===1?3:1,(u,v)=>{
   const t=u*tau,r=.931*(1-v)+.003
   const p=edge(t,r,.579-.083*r*r+.028*r*sin(t*7.+v*2.31)+.042*sin(6.*v+phase)*v)
   return [p,[p[0]*.89,p[2]*.89],.539-.254*r*r]
 },S.earth,0x98745a)
 if(level<2){
  const tie=g.pick(lash)
  for(const [y,r,s] of level===0?[[.036,.831,.0102],[h-.036,.991,.008],[h,.989,.012]]:[[h,.997,.016]]){
    const path=[]
    for(let j=0;j<=rings;j++){
      const t=tau*j/rings
      path.push([...edge(t,r,y),s*2.11,s,.973+.113*cos(18*t)])
    }
    g.tube(path,level===0?6:3,S.plain,tie,{facets:.197,twist:0})
  }
  for(const root of roots){
    const {p:tangent,s,color,toward}=root
    const [cx,,cz]=tangent
    const angle=g.r(0,tau)
    const a=cx*.88+.012*cos(angle),b=cz-.027*sin(angle)
    const axis=unit(sub(toward,tangent))
    const end=offset([cx,1.,cz],axis,.007)
    const curve=[
      [a,.408,b,s*1.476],
      [a-.023*sin(angle),.573,b,s*1.517],
      [a+.023*sin(angle),.727,b+.006*cos(angle),s*1.279],
      [cx-.016*axis[0],.949-.044*axis[1],cz-.016*axis[2],s*1.064], [...end,s]
    ]
    g.tube(level===0?curve:[curve[0],curve[2],curve[4]],level===0?6:3,S.plain,color,{facets:.127})
  }
 }
 if(level)return
 for(let j=0;j<14;j++){
   const a=tau*(j+g.r(-.078,.078))/14
   const tone=g.pick(lash)
   for(const d of [0,.026]){
    const path=[]
    for(let i=0;i<=8;i++){
      const t=4.11*(i/8-.5)
      path.push([...edge(a+d+.036*t,.981+.093*sin(t),h+.052*cos(t)),.0068,.0038])
    }
    g.tube(path,4,S.plain,tone)
   }
 }
 for(let j=0;j<44;j++){
   const angle=g.r(0,tau),radius=sqrt(g.r(.014,.791))
   const p=edge(angle,radius,.573-.069*radius**2)
   const w=g.r(.005,.023),q=g.pick(coarse)
   const size=w*g.r(.34,.881)
   g.tube([[p[0]-w,p[1]-.037,p[2],size*.4],[...p,size*1.55,size],
     [p[0]+w,p[1]-.013,p[2]+w*.29,size*.34]],5,S.plain,q,{facets:.319})
   if(j%5!==0)continue
   const d=[.077*cos(angle),.193,.048*sin(angle)]
   const attach=offset(p,[0,-.078,0])
   const tip=offset(p,d)
   for(const hand of [-1,1]){
     const end=offset(tip,[.033*cos(angle),.009,.036*sin(angle)],hand)
     blade(g,attach,end,.026,.024,hand===1?0x65872e:0x799648,.023,.61,angle,1,1)
   }
 }
}
