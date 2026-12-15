// Native building set for the sacred platform. These details are based
// on several stages of the Templo Mayor, not a claim to its lost finish.
import {workshop,offset,unit,lerp,sub,tau,mix} from './workshop.mjs'
import {stone} from './quays.mjs'
import {ceramic,ring} from './vessels.mjs'
import {bouquet} from './goods.mjs'
import {surf as S,role} from '../../src/native/materials.js'
const {sin,cos,max,min,sqrt,hypot,floor,PI,abs,pow,exp}=Math
const blue=0x367a89,red=0xa24226,plaster=0xefe2c8,lime=0xe2d4b3,cream=0xd6b980
const chalk=0xf2e2c2,basalt=0x766e62,deep=0x622220,black=0x211c18,green=0x33736a
const mineral=0xc38745,carbon=0x493831,earth=0x885330
const ends=[-1,1],dark=[0x534234,0x49392f,0x5f482f,0x453827]
const shade=[0xb1a395,0xbab1a0,0xc4b098,0xcfb693,0xbcb3a1,0xcbbdae]
const signPow=(n,t=.46)=>Math.sign(n)*pow(abs(n),t)
// Dress a shallow pedestal, post, or coping. Each ring has its own
// setback and gain, plus a little accumulated variation at the arris.
export function course(g,x,y,z,w,h,d,c,id=S.lime,bevel=.041,taper=.0,open=false){
  const b=min(w*.179,h*.271,d*.18,bevel)
  const face=[[-1,-1,1,0],[1,-1,-1,0],[1,-1,0,1],[1,1,0,-1],[1,1,-1,0],[-1,1,1,0],[-1,1,0,-1],[-1,-1,0,1],[-1,-1,1,0]]
  const levels=bevel?[[0,.7,.724],[b*.87,0,.83],[h-b,0,.948],[h,.963,1.105]]:[[0,0,.79],[h,0,1.04]]
  const shift=g.r(),anchor=g.r()
  let roof,previous
  for(const [i,[dy,amount,gain]] of levels.entries()){
    const radiusX=(w*.5-b*amount-taper*dy/h),radiusZ=d*.5-b*amount-taper*dy/h
    const row=face.map(([u,v,a,t])=>[x+u*radiusX+a*b,y+dy,z+v*radiusZ+t*b])
    if(previous){
      let len=0
      const [ly,,lum]=levels[i-1]
      for(let j=0;j<8;j++){
        const p=previous[j],q=previous[j+1],s=row[j],r=row[j+1]
        const w=hypot(...sub(p,q)),a=shift+len*.287,e=a+w*.287
        const l=anchor+ly*.287,m=anchor+dy*.287
        g.panel([q,p,s,r],id,c,[[e,l],[a,l],[a,m],[e,m]],[lum,lum,gain,gain])
        len+=w
      }
    }
    previous=row
    roof=row
  }
  function cap(row,light,flip=false){
    const uv=p=>[shift+p[0]*.363,anchor+p[2]*.363]
    const y=row[0][1]
    for(let i=0;i<8;i++){
      const v=[[x,y,z],row[i+1],row[i]]
      if(flip)v.reverse()
      g.panel(v,id,c,v.map(uv),[light,light,light])
    }
  }
  cap(roof,1.067)
  if(!open)cap(roof.map(([a,b,c])=>[a,y,c]),.441,true)
}
function bead(g,p,w,h,d,c,n=9,id=S.carving){
  g.sheet(n,n-2,(u,v)=>{
    const a=u*tau,b=(v-.5)*3.126
    const dir=[sin(a)*cos(b),sin(b),cos(a)*cos(b)]
    const q=offset(p,[dir[0]*w,dir[1]*h,dir[2]*d])
    return [q,[u,v],.972,c,0,0,unit([dir[0]/w,dir[1]/h,dir[2]/d])]
  },id,c)
}
function necklace(g,p,w,h,r,c,n=17){
  const points=[]
  for(let i=0;i<=n;i++){
    const t=i*tau/n
    points.push([...offset(p,[sin(t)*w,cos(t)*h,0]),r])
  }
  g.tube(points,7,S.carving,c,{up:[0,0,1]})
}
// Masonry bodies of the opposing platform serpents, coiling across
// the facade. Jade beads in the north, long feathers in the south.
function body(north,far){
  const g=workshop(north?5249:1662)
  const tint=north?blue:mineral,cap=north?green:red
  const n=far?88:215
  const thickness=t=>.92+.063*cos(t*8.3)-.41*max(0,(t-.76)/.24)
  const phase=t=>t*4.465*PI+.44
  const ridge=t=>1.016+.473*sin(phase(t))-.371*t
  const path=t=>-9.61-.47*cos(phase(t)*.93)-.79*(1-t)**16
  function frame(t,d,y){
    const z=path(t),x=27.24+19.81*t
    return [x,ridge(t)+thickness(t)*y,z+thickness(t)*d]
  }
  for(const [a,b,c] of [[-.134,.337,carbon],[.337,.453,red],[.453,.612,plaster],[.612,1,tint]]){
    g.sheet(n,1,(u,v)=>[[27.26+20.04*u,(ridge(u)+.196)*mix(a,b,v),path(u)-.221],[u*4.87,v*.463],.43+.33*v],S.lime,c)
  }
  for(const [j,[a,b,c]] of [[0,.67,tint],[.67,.819,plaster],[.819,1.087,red],[1.087,1.57,cream],[1.57,2.73,lime],[2.73,tau,tint]].entries()){
    g.sheet(n,far?2:j===5?9:4,(u,v)=>{
      const angle=mix(a,b,v)
      const r=.779+.014*cos(13.*angle+1.311*u)+.011*sin(u*117.)+(j===1?.024:0.)
      return [frame(u,r*cos(angle),r*sin(angle)),[u*5.6,angle*.322],.82+.234*sin(angle)]
    },S.carving,c)
  }
  for(const [a,c] of [[-.347,deep],[.076,plaster],[.67,red],[1.373,cap]]){
    const line=[]
    for(let i=0;i<=n;i++)line.push([...frame(i/n,.764*cos(a),.764*sin(a)),thickness(i/n)*.063])
    g.tube(line,far?4:8,S.carving,c,{repeat:.53})
  }
  if(!far)for(let i=0;i<36;i++){
    const t=(i+.587)/36
    const p=frame(t,.771,.292)
    const r=thickness(t)*.196
    if(north){
      bead(g,p,r,r,r*.49,cap,10)
      necklace(g,p,r*.86,r*.86,.036,plaster,11)
      bead(g,offset(p,[0,0,.069]),r*.5,r*.5,.042,green)
      bead(g,offset(p,[.004,.006,.111]),r*.172,r*.172,.017,cream,6)
    }else{
      for(let j=0;j<2;j++){
        const dye=j===1?mineral:cream
        g.sheet(5,7,(u,v)=>{
          const q=t+(u-.5)*.047
          const r=.831-.063*u+.044*j
          const a=.272+(v-.5)*.471*pow(max(0.,sin(PI*u)),.673)-.056*cos(u*3.11)-j*.361
          return [frame(q,cos(a)*r,sin(a)*r),[u,v],.726+.342*cos(5*(v-.5))]
        },S.carving,dye)
      }
    }
  }
  for(let i=0;i<5;i++){
    const q=frame(1,0,0)
    bead(g,offset(q,[i*.316,0,0]),.282,.48-.052*i,.472-.06*i,i%2?deep:cream,far?6:12)
  }
  return g.finish()
}

// Low roofed rooms flank the foot of the main stair. Structural
// outlines and the recessed chamber survive in the distant tier.
function porch(north,far){
  const g=workshop(1824+(north?121:811))
  const c=north?blue:red,b=north?0x214f61:0x712d1d
  const box=(...a)=>course(g,...a)
  box(0,-.041,0,12.853,.336,5.641,shade[4],S.basalt,.073)
  box(0,.29,0,12.52,.21,5.51,c)
  box(0,.48,0,12.666,.089,5.66,plaster)
  box(0,.546,-2.083,12.127,3.74,1.23,lime)
  box(0,.548,-1.474,10.51,3.74,.14,0x504134,S.basalt)
  box(0,.582,-1.389,5.,3.,.189,0x5a3b2b,S.timber)
  box(0,.601,-1.247,3.21,2.89,.21,b,S.lime)
  box(0,.585,-.906,3.1,.736,1.5,red)
  box(0,1.33,-.86,3.28,.193,1.63,plaster)
  ceramic(g,[0,1.519,-.54],.447,.358,2,3,0)
  if(!far){
    for(let j=0;j<17;j++){
      const a=j*2.39996,r=.291*sqrt((j+1)/17)
      bead(g,[sin(a)*r,1.798+.043*cos(j),-.54+cos(a)*r],.1,.076,.08,g.pick([black,0x5c271a,0x873822]),7,S.porphyry)
    }
    for(let j=0;j<3;j++)necklace(g,[0,2.417,-1.108],.755+j*.111,.669+j*.117,.046,j===0?plaster:j===1?deep:cream,39)
    for(let j=0;j<12;j++){
      const a=j*tau/12
      bead(g,[sin(a)*.569,2.417+.511*cos(a),-1.111],.114,.096,.066,j%2?plaster:cream,10)
    }
    bead(g,[0,2.417,-1.104],.352,.347,.151,deep,20)
    necklace(g,[0,2.417,-1.02],.289,.283,.061,mineral,24)
    for(const s of ends){
      ceramic(g,[s*1.13,1.519,-.594],.257,.437,0,2,1)
      bouquet(g,[s*1.13,1.891,-.594],.68,7)
      g.sheet(3,8,(u,v)=>[[s*1.78+(u-.5)*.758,.634+v*2.908,-1.113+.037*cos(u*13.1+v*2.36)+.11*(1-v)**3],[u,v*.241],1],S.brocade,0xe5bd80)
    }
  }
  for(const sign of ends){
    box(5.69*sign,.55,-.104,.932,3.49,4.383,lime)
    box(5.66*sign,.548,.01,1.12,.849,4.426,c)
    for(const shift of [0,1]){
      const x=(2.097+3.531*shift)*sign,z=2.141
      box(x,.528,z,1.011,.269,1.098,basalt,S.basalt)
      box(x,.78,z,.882,.159,.901,plaster)
      box(x,.937,z,.746,2.94,.796,b)
      box(x,1.047,z+.381,.423,2.54,.097,c)
      box(x,3.653,z,1.065,.21,1.063,plaster)
      box(x,3.83,z,1.377,.19,1.344,earth,S.timber)
      if(!far){
        for(const side of ends)box(x+.282*side,.951,z+.398,.028,2.68,.069,cream)
        for(let k=0;k<7;k++){
          const y=1.292+k*.336
          const p=[x,y,z+.435]
          bead(g,p,.141,.141,.112,k%2?mineral:plaster)
          necklace(g,offset(p,[0,0,.054]),.133,.135,.024,deep)
        }
        box(x,2.445,z,.799,.089,.886,black)
      }
    }
    if(!far){
      const x=3.89*sign
      box(x,.577,-.063,1.786,.306,1.633,b)
      box(x,.853,0,1.98,.138,1.628,cream)
      for(let i=0;i<4;i++){
        const p=[x+.568*cos(i*1.57+.6),.993,.029+.528*sin(i*1.57+.6)]
        ceramic(g,p,.176+.041*(i%2),.468,1,i%2?1:2,0)
        if(i%2)bouquet(g,[p[0],1.365,p[2]],.712,8)
      }
    }
  }
  if(!far){
    for(let j=-8;j<=8;j++){
      const x=.743*j
      const tint=g.pick(dark),d=g.r(.318,.402)
      box(x,3.976,.01,d,.268,6.146+g.r(0.,.277),tint,S.timber,.033)
    }
    for(let j=-10;j<=10;j++){
      const x=.611*j
      stone(g,x-.305,x+.306,4.366,4.692,3.397,.644,g.pick(shade),S.basalt,.052)
    }
  }
  box(0,3.934,.019,12.408,.297,4.984,0x674130,S.timber)
  box(0,4.253,0,13.017,.21,6.451,b)
  box(0,4.433,0,13.137,.353,6.599,plaster)
  box(0,4.77,0,13.361,.463,6.713,c)
  box(0,5.214,0,13.477,.124,6.776,plaster)
  box(0,5.322,0,13.606,.17,6.834,deep)
  box(0,5.466,0,13.754,.212,6.938,plaster,S.basalt)
  box(0,5.659,0,13.523,.038,6.75,lime,S.paving,0)
  if(!far){
    for(const s of ends)box(6.723*s,5.675,0,.231,.227,6.861,chalk,S.lime)
    for(const s of ends){
      box(0,5.672,3.324*s,13.333,.223,.201,lime)
      for(let j=0;j<17;j++){
        const x=(j-8)*.77
        const center=[x,4.994,3.349*s]
        bead(g,center,.118,.123,.093,mineral)
        necklace(g,offset(center,[0,0,.046*s]),.143,.151,.031,cream,12)
      }
    }
  }
  return g.finish()
}
function brazier(north,far){
  const g=workshop(491+41*Number(north))
  const pigment=north?blue:red
  const n=far?11:27
  course(g,0,-.062,0,1.641,.267,1.546,basalt,S.basalt,.073)
  course(g,0,.205,0,1.555,.202,1.452,plaster)
  for(const [j,[a,b,low,high,c]] of [
    [.38,.543,.812,.649,pigment],[.54,1.031,.626,.51,lime],
    [1.01,1.113,.561,.516,red],[1.087,1.203,.62,.657,pigment],
    [1.174,1.692,.512,.786,carbon],[1.646,1.746,.789,.849,pigment],
    [1.729,1.86,.893,.906,plaster],[1.854,1.92,.911,.926,deep],
    [1.919,1.923,.929,.787,cream],[1.92,1.744,.787,.679,black],[1.76,1.721,.695,.013,black]
  ].entries()){
    g.sheet(n,2,(u,v)=>{
      const a0=tau*u,r=mix(low,high,v)+.008*sin(11*a0+j)
      return [[sin(a0)*r,mix(a,b,v)+.008*sin(4*a0),cos(a0)*r],[u*2.94,v*.19],.767+.227*v]
    },S.carving,c)
  }
  if(!far){
    for(let j=0;j<29;j++){
      const a=j*2.39996,r=.548*sqrt((j+1)/30)
      const p=[sin(a)*r,1.755+.094*cos(j),cos(a)*r]
      bead(g,p,.121,.107,.16,g.pick([black,0x5c271a,0x873822]),7,S.porphyry)
    }
    if(north){
      for(const s of ends){
        const eye=[s*.249,1.486,.688]
        bead(g,eye,.273,.266,.167,blue)
        necklace(g,offset(eye,[0,0,.112]),.21,.213,.064,green)
        bead(g,offset(eye,[0,0,.156]),.146,.141,.046,plaster)
        bead(g,offset(eye,[0,0,.204]),.095,.092,.013,black)
        necklace(g,[s*.565,1.173,.411],.113,.111,.057,cream,11)
      }
      bead(g,[0,1.272,.745],.152,.191,.15,green)
      course(g,0,.967,.648,.927,.224,.211,red,S.basalt,.071)
      for(let j=-2;j<=2;j++){
        const l=abs(j)===2?.32:.112
        g.tube([[j*.151,.991,.752,.076],[j*.157,.83,.786,.062],[j*.149,.841-l,.811,.012]],7,S.carving,plaster)
      }
    }else{
      for(const s of ends){
        for(let i=0;i<=2;i++){
          const line=[]
          for(let j=0;j<=17;j++){
            const t=tau*j/17
            line.push([s*(.259+.248*cos(t)),1.382+.126*sin(t)+.14*cos(t)+i*.046,.759-.09*cos(t),.048])
          }
          g.tube(line,7,S.carving,i===0?mineral:cream)
        }
        g.tube([[s*.051,1.39,.758,.076],[s*.196,.902,.813,.061],[s*.267,.644,.836,.087]],7,S.loom,cream,{end:true})
      }
      bead(g,[0,1.411,.838],.124,.152,.121,deep)
    }
  }
  return g.finish()
}
export function platform(mesh){
  for(const north of [false,true])for(const far of [false,true]){
    const kit=(name,geo)=>mesh('coatl_'+name+Number(north)+Number(far),geo,S.lime,role.carving)
    kit('tail',body(north,far))
    kit('hall',porch(north,far))
    kit('fire',brazier(north,far))
  }
}
