// In the housing kit a vertex stores its fraction of wall length and a
// separate bevel vector measured in stone radii. Moving the corners on
// the GPU keeps the arris a few centimetres wide on a 20 m parapet.
import * as T from 'three'
import {reeds} from './zacate.mjs'
import {workshop,unit,cross,scale,offset,tau,mix} from './workshop.mjs'
import {surf as S,role} from '../../src/native/materials.js'
const {cos,sin,PI,max,min,abs,hypot,floor,round,ceil}=Math

function arris(mesh,tall){
  const g=workshop(4836)
  const shifts=[]
  for(let i=0;i<3;i++)for(const sign of [-1,1]){
    const a=(i+1)%3,b=(i+2)%3
    const grid=k=>tall?(k===1?[-1,-1,0,1,1]:[-1,-1,-.5,0,.5,1,1]):[-1,-1,1,1]
    const w=grid(a),h=grid(b)
    let k=0
    for(let l=0;l<h.length;l++)for(let j=0;j<w.length;j++){
      const r=[0,0,0],n=[0,0,0]
      r[i]=sign;r[a]=w[j];r[b]=h[l]
      n[i]=sign
      if(j===0||j===w.length-1)n[a]=r[a]
      if(l===0||l===h.length-1)n[b]=r[b]
      const d=unit(n)
      const shift=d.map((t,id)=>t-(abs(r[id])===1?r[id]:0))
      shifts.push(shift)
      k=g.point([r[0]*.5,.5+.5*r[1],r[2]*.5],d,[i,r[i]],S.lime,0xffffff)
      if(l&&j){
        const s=w.length
        if(sign>0)g.index.push(k-s-1,k-s,k,k,k-1,k-s-1)
        else g.index.push(k-s-1,k,k-s,k,k-s-1,k-1)
      }
    }
  }
  const geo=g.finish(),A=geo.attributes
  for(const [i,[x,y,z]] of shifts.entries()){
    A.joint.setXY(i,round(8192*x),round(8192*z))
    A.dye.setX(i,y)
  }
  mesh(tall?'moulded':'hewn',geo,S.lime)
}

export function housing(mesh){
  arris(mesh,false)
  arris(mesh,true)
  furniture(mesh)
  for(let i=0;i<3;i++)reeds(mesh,i)
}

const pole=[0xbe9267,0xcdab81,0x9f805d,0xd5ac7e,0xb49979,0xd5ba8c]
const stem=[0xcb9c61,0xc19d65,0xebc781,0xd1ac77,0xe5bc73]
const raw=[0xe6cc9e,0xd8b886,0xc19661,0xe2be77]
const white=0xffffff
// Rolled and suspended petates, mats airing over a beam and the sloping
// awnings. Laced edges stay pinned. Weight and direction of airflow differ
// at the two free corners. A scrim can carry any of the domestic dyes.
function drop(g,x,y,z,w,h,j,near){
  const lo=j===2?.252:.001,hi=j===2?.496:j===1?.5:.999
  const active=j!==2
  const material=active?j===1?S.home:S.loom:S.plait
  const tint=active?white:g.pick(stem)
  const knotted=j===3
  const folds=j===1?5:3
  const shape=(u,v)=>{
    const taut=sin(PI*u),edge=sin(PI*v)
    const k=tau*(folds*u+.06*v+.05*sin(PI*v))
    const t=knotted?.5*edge*edge:0.
    const gather=max(.07,.94-1.68*t)
    const yy=y-v*h-taut*.043-(.031*sin(k+.79*v)+.034*u)*v
    const sway=.021*sin(2*PI*v)+.13*v*v
    const rips=.014*cos(k*2.14)+(.051+gather*.017)*sin(k)
    const out=active?rips*(.31+.73*v)+sway:.011*sin(v*48)-.026*taut+.022*v
    return [x+w*((u-.5)*(knotted?gather:1)+t*.45),yy,z+out]
  }
  const width=near?(active?33:11):(active?11:4)
  const depth=near?(active?9:6):3
  g.sheet(width,depth,(u,v)=>{
    const edge=sin(PI*u)
    const uv=j===1?[.006+.235*u,.493-.233*v]:!active?[u*w*.41,v*h*.563]:[u,hi*(1-v)+lo*v]
    return [shape(u,v),uv,.7+.37*v-.067*cos(u*13)+.11*edge,tint,active?v*v*(knotted?.51:.864):.041*v,active?1:0]
  },material,tint,true)
  if(active&&near){
    for(let i=0;i<46;i++){
      const u=(i+.5)/46,base=shape(u,1.)
      const end=offset(base,[g.r(-.023,.023),g.r(-.121,-.046),g.r(.011,.054)])
      const p=[offset(base,[.008,0,0]),offset(base,[-.008,0,0]),end]
      const start=g.point(p[0],[0,0,1],[.021,.1],S.loom,white,.73,.864,1)
      for(let j=1;j<=2;j++)g.point(p[j],[0,0,1],[.021,.12],S.loom,white,.8,.864,1)
      g.index.push(start,start+1,start+2)
    }
  }
}
function shade(g,type,near){
  const {beam,sheet,pick,r}=g
  const cane=type===0
  const long=type===3
  const w=4.8,l=2.2
  const delta=long?.106:.411
  const rail=pick(pole)
  for(let j of [0,1]){
    const z=j?2.:.074
    const y=-delta*z/l-.169
    beam([-2.515,y,z],[2.464,y,z],.076,S.timber,rail,near?8:4)
  }
  const n=cane?9:long?4:3
  for(let i=0;i<n;i++){
    const x=(i/(n-1)-.5)*4.63
    beam([x,-.087,-.11],[x,-delta-.116,2.287],cane?.049:.06,S.timber,pick(pole),near?7:4)
  }
  const fabric=type===1||type===3?S.loom:S.home
  const color=cane?0xf0ce91:white
  const point=(u,v)=>{
    const x=w*(u-.5)
    const wave=sin(PI*v),across=sin(u*PI)
    const fall=(sin(u*PI*(n-1))**2)*(.054+.107*wave)+.013*wave*across
    const seam=.019*sin(tau*u*6-.41*v)+.009*cos(14*tau*u+.78*v)
    const offset=cane?.018*cos(u*93.)-across*.046:(seam-fall)
    return [x,offset+.037-v*delta,v*l]
  }
  sheet(near?48:15,near?13:5,(u,v)=>{
    const uv=cane?[1.48*u,1-v]:type===2?[.258+.227*u,.496-.236*v]:[2*u,1-v]
    return [point(u,v),uv,.77+.24*v,color,cane?0:.74*sin(u*PI)*sin(v*PI),cane?0:1]
  },cane?S.reed:fabric,color,true)
  sheet(near?48:15,near?3:1,(u,v)=>{
    const p=point(u,1),e=abs(sin(PI*(n-1)*u))
    const d=cane?.147:.126+.111*e
    const uv=cane?[u*1.48,.248-v*.077]:[.01+u*.971,.498-.238*v]
    return [[p[0],p[1]-v*d,p[2]+v*(cane?.014:.042*sin(8*tau*u))],uv,.88-.07*v,color,cane?0:v*.414,cane?0:1]
  },cane?S.reed:S.home,color,true)
  if(!near)return
  if(cane){
    for(let i=0;i<93;i++){
      const a=point((i+.5)/93,1)
      beam(offset(a,[0,-.066,-.052]),offset(a,[r(-.022,.021),r(-.15,.016),r(.022,.147)]),r(.007,.028),S.plain,pick(stem),4)
    }
  }else{
    for(const x of [-2.328,2.328])for(const v of [0,1]){
      const y=-v*delta-.072,z=v?2.014:.074
      for(let j=0;j<4;j++){
        beam([x-.092,y-.131,z-.06+j*.038],[x+.076,y+.069,z-.01+j*.038],.017,S.plain,pick(raw),5)
      }
    }
  }
}
// Cypress and reed uprights. Lashings and the mortise at the foot are
// separate from the beam. Gaps between the wickers transmit sunlight.
function upright(g,near){
  const {tube,pick,r}=g
  tube([[0,.008,0,.096,.093,.42],[.013,.31,.006,.087,.094,.68],[0,1.46,.018,.083,.076,.92],[.009,2.42,0,.081,.078,.82],[0,2.69,0,.081,.071,.73]],near?11:5,S.timber,pick(pole),{end:true,facets:.138,repeat:.57})
  for(const y of [.28,2.359]){
    if(near){
      tube(Array.from({length:35},(_,j)=>{
        const a=j/8*tau
        return [.099*cos(a)+.007,y+.00386*j,.098*sin(a),.015]
      }),5,S.plait,pick(raw),{repeat:.71})
    }else tube([[0,y,0,.113],[0,y+.119,0,.11]],5,S.plait,pick(raw),{repeat:.71})
  }
}
function ladder(g,near){
  const {beam,pick,r}=g
  const at=(x,t)=>[x,4.18*t,.99*(1-t)]
  for(const s of [-1,1])beam(at(s*.279,-.015),at(s*.256,1.187),.049,S.timber,pick(pole),near?8:4)
  for(let j=0;j<13;j++){
    const t=j/13+.068
    beam(at(-r(.31,.346),t),at(r(.319,.368),t+.001),.039,S.timber,pick(pole),near?7:4)
    if(near)for(let s of [-1,1]){
      const [x,y,z]=at(s*.271,t)
      for(let k=0;k<3;k++)beam([x+.057,y+.061,z-.036+k*.018],[x-.049,y-.051,z+.025+k*.018],.012,S.plain,pick(raw),4)
    }
  }
}
function logs(g,near){
  const {beam,pick,r}=g
  for(let i=0;i<7;i++){
    const x=(i/6-.5)*4.35
    const y=r(-.019,.008)
    beam([x,y,-.23],[x,y-.031,r(.216,.418)],r(.069,.102),S.timber,pick(pole),near?8:4)
  }
}
function furniture(mesh){
  for(const near of [false,true]){
    const part=(id,fn)=>{
      const g=workshop(99873+id.length*1937)
      fn(g)
      mesh('dwelling_'+id+(near?'':'L'),g.finish(),S.timber,role.awning)
    }
    for(let j=0;j<4;j++){
      part('drop'+j,g=>drop(g,0,0,0,1.17,1.94,j,near))
      part('shade'+j,g=>shade(g,j,near))
    }
    part('post',g=>upright(g,near))
    part('ladder',g=>ladder(g,near))
    part('logs',g=>logs(g,near))
  }
}

