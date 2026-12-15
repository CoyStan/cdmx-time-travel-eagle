import {surf as S,role} from '../../src/native/materials.js'
import {workshop,scale,offset,lerp,sub,unit,cross,mix,tau} from './workshop.mjs'
import {linear} from '../../src/native/math.js'
const {cos,sin,PI,pow,abs,min,max,hypot,round,floor}=Math
const warm=[0xe5cfac,0xb8ada2,0xc0af9c,0xefdbbc,0xdedbcb,0xcdc2b1,0xb4a487,0xe6d1af]
const log=[0xac9076,0xb6946b,0x988267,0x847260,0xb1a18f,0x958a7b]
const rope=[0xddaf69,0xba985f,0xcdad73,0xac8059,0xd9b581]
const grey=[0xbdbbb6,0x928480,0xe7d2b3,0xc7ccc8,0xd8ccb6,0xa09588,0xcfc1b3,0x868783]
const basalt=[0xa4a396,0xf3dcc1,0xb9afa3,0xb8b6b3,0xb69678,0xdfd0c9,0xb89f8c,0x938579]
const dye=(v,k)=>scale(linear(v),k)

// Front cut plus a broken arris, a shallow skirt and a deeper wedge.
// Similar stones can be fitted by sharing the same undulating bed.
export function stone(g,x1,x2,y1,y2,z,depth,tint,material=S.porphyry,chip=.04,tilt=0,stamp=false){
  const {r,panel}=g
  const x=(x1+x2)*.5,y=(y1+y2)*.5
  const w=(x2-x1)*.5,h=(y2-y1)*.5
  const a=min(chip,h*.41,w*.45)
  const k=()=>a*r(.36,1.58)
  const rim=[[x1+k(),y1],[x2-k(),y1],[x2,y1+k()],[x2,y2-k()],
    [x2-k(),y2],[x1+k(),y2],[x1,y2-k()],[x1,y1+k()]]
  const u=r(),v=r(),rate=r(.34,.79)
  const noise=r(-.034,.034)
  const face=[],edge=[],back=[]
  for(const [i,j] of rim){
    const f=(i-x)/w,g=(j-y)/h
    const dy=noise*f+tilt*(i-x)
    const xx=i+r(-.18,.18)*a,yy=j+dy*.41+r(-.16,.16)*a
    const zz=z+r(-a*.31,a*.31)+.015*g-.019*f
    face.push([xx-a*r(.18,.71)*f,yy-a*r(.21,.79)*g,zz])
    edge.push([xx,yy,zz-k()*.69])
    back.push([xx+r(-.012,.012),yy+r(-.008,.018),z-depth])
  }
  const center=[x,y,z+a*r(.031,.52)]
  const uv=([a,b])=>[u+a*rate,v+b*rate]
  const base=r(.82,1.12)
  // Keep smooth transitions inside a face while retaining the chipped lip.
  const ctr=g.point(center,[0,0,1],uv(center),material,tint,base*1.04)
  for(let j=0;j<face.length;j++){
    const p=face[j]
    const d=r(-.12,.12)
    const n=unit([d+.11*(p[0]-x)/w,.091*(p[1]-y)/h+r(-.14,.14),1])
    g.point(p,n,uv(p),material,tint,base*r(.92,1.016))
  }
  for(let j=0;j<face.length;j++){
    const t=(j+1)%face.length
    g.index.push(ctr,ctr+j+1,ctr+t+1)
    const q=[face[j],edge[j],edge[t],face[t]]
    const k=base*r(.64,.94)
    panel(q,material,tint,q.map(uv),[base,k,k,base])
    // Mapping along depth keeps distinct grains on the dressed top.
    const side=[edge[j],back[j],back[t],edge[t]]
    const width=hypot(...sub(edge[j],edge[t]))*rate
    const end=v+depth*rate
    const shadow=stamp&&j===4?.96:r(.31,.55)
    panel(side,material,tint,[[u,v],[u,end],[u+width,end],[u+width,v]],
      [k,base*shadow,base*shadow,k])
  }
}
function bank(mesh,variant){
  const g=workshop(41701+1461*variant)
  const {r,pick,chance}=g
  const formal=variant<3
  const courses=formal?[4,5,4][variant]:[6,5,7][variant-3]
  const bias=formal?0:.02
  const depth=formal?.156:.245
  const split=[-.17]
  for(let j=1;j<courses;j++)split.push(-.17+j*1.547/courses+r(-.071,.064))
  split.push(1.377)
  const phase=r(-.15,.15)
  for(let j=0;j<=courses;j++){
    const coping=j===courses
    const wide=coping?1.04:formal?.856:.548
    const drift=r(-.027,.027)
    const start=coping?1.356:split[j]
    const top=coping?1.692:split[j+1]
    const chip=coping?.046:formal?.061:.079
    const grain=r(1.24,1.74)
    const turn=(coping?.18:1)*r(-.052,.052)
    let a=-3
    while(a<2.999){
      let b=min(3,a+r(.53,1.49)*wide)
      if(3-b<wide*.41)b=3
      const slant=sin((a+b)*.41+phase)*turn
      const z=depth+bias*(courses-j)+drift+(coping?.164:0)+r(-.065,.053)
      const color=pick(coping?warm:formal?grey:basalt)
      const alt=chance(.72)
      const tint=dye(color,alt?(coping?2.127:grain):.727)
      stone(g,a+.002,b-.002,start+slant+r(-.024,.012),top+slant+r(-.014,.015),z,
        coping?.63:z+.08,tint,alt?S.porphyry:S.basalt,chip,r(-.066,.061),coping)
      a=b
    }
  }
  mesh('faced'+variant,g.finish(),S.basalt)
}
function landing(mesh){
  const g=workshop(41371)
  const {pick,r}=g
  // A 4.8 m stone stair landing. The upper stones key into the quay.
  for(let j=0;j<7;j++){
    const top=1.681-j*.229
    const z=.407+.381*j
    const width=j===6?4.781:3.78
    let a=-width*.5
    while(a<width*.5-.001){
      let b=min(width*.5,a+r(.61,1.54))
      if(width*.5-b<.43)b=width*.5
      stone(g,a,b,top-.296,top+r(-.013,.012),z+r(-.017,.017),.532,
        dye(pick(warm),1.62),S.porphyry,.038,0,true)
      a=b
    }
  }
  for(const s of [-1,1]){
    for(let k=0;k<5;k++){
      const z=(k+1)*.514-.042
      const top=1.873-.304*k
      const x=s*2.066
      const color=pick(basalt)
      for(let i=0;i<3;i++){
        const t=top-.453*i
        if(t<-.09)break
        stone(g,x-.324,x+.324,t-.493,t,z,.621,dye(color,1.42),S.porphyry,.056,0,true)
      }
    }
    beamStump(g,s*2.038,2.619,r(1.15,1.51),.092)
  }
  mesh('embark',g.finish(),S.basalt)
}
function beamStump(g,x,z,h,r,top=-.26){
  const lean=g.r(-.041,.046),t=g.r(-.051,.044)
  const hue=g.pick(log)
  const color=dye(hue,g.r(1.53,2.8))
  const row=[]
  for(const [height,k,v] of [[top,1.14,.53],[h*.27,1.04,.75],[h-.084,.967,1],[h-.014,.903,1.27],[h,.813,1.33]]){
    row.push([x+lean*height,height,z+t*height,r*k,r*k*g.r(.916,1.12),v])
  }
  g.tube(row,9,S.timber,color,{wrap:.67,repeat:.81,end:true,facets:.167})
  return [lean,t]
}
export function lashing(g,origin,radius,bands=3,width=.012,axis=1){
  const turns=10*bands+1
  const color=g.pick(rope)
  const line=[]
  const phase=g.r(0,6)
  for(let j=0;j<turns;j++){
    const t=phase+j*tau/10,rr=radius+width*cos(3*t)*.173
    const v=[cos(t)*rr,j*.19*width,sin(t)*rr]
    if(axis===0)v.reverse()
    if(axis!==1)[v[axis],v[1]]=[v[1],v[axis]]
    line.push([...offset(origin,v),width,width*1.149,g.r(.811,1.)])
  }
  g.tube(line,4,S.plain,color,{facets:.216})
}
function fender(mesh,k){
  const g=workshop(730189+k*803)
  const {r,pick}=g
  const count=[3,4,8,2][k]
  const mean=[2.43,1.68,1.12,2.16][k]
  const step=5.741/count
  const sides=[]
  for(let j=0;j<count;j++){
    const x=(j+.5-count*.5)*step+r(-.28,.243)*step
    const z=r(.29,.432),h=r(.86,1.21)*mean
    const rad=k===2?r(.061,.102):r(.11,.155)
    const [a,b]=beamStump(g,x,z,h,rad)
    const y=h-r(.133,.32)
    if(k!==2||j===1||j===5)lashing(g,[x+y*a,y,z+y*b],rad*1.12,4,.0141)
    sides.push([x,z,h])
  }
  if(k!==3){
    const top=k===2?.827:k===1?.912:1.339
    const n=k===2?4:2
    for(let i=0;i<n;i++){
      const y=(i+.75)*top/n
      const radius=k===2?.057:.091
      const run=[]
      for(let j=0;j<=6;j++)run.push([-2.946+.98*j,y+.031*sin(i+1.1*j),.287+.011*cos(j),radius*r(.83,1.18)])
      g.tube(run,6,S.timber,dye(pick(log),1.66),{wrap:.388,end:true})
    }
  }
  mesh('piles'+k,g.finish(),S.plain)
}
export function quays(mesh){
  for(let j=0;j<6;j++)bank(mesh,j)
  for(let j=0;j<4;j++)fender(mesh,j)
  landing(mesh)
}
