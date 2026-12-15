// Lime terraces. Origins on the outer lip, with +z pointing out.
// Roof thickness and clearance are from the builders in roofs.js.
import {workshop,tau,offset,lerp,mix} from './workshop.mjs'
import {role,surf as S} from '../../src/native/materials.js'
import {simplify} from '../people/wardrobe.mjs'
import {basket,ceramic,coil} from './vessels.mjs'
import {mat,rolls} from './hearths.mjs'
import {chile,cob} from './goods.mjs'

const {sin,cos,sqrt,min,max,abs,PI,exp}=Math
const timber=[0xc19062,0xe5b583,0xe5c9a4,0xe6b380,0xb68a61,0xc49f76]
const cane=[0xdec78f,0xf6db92,0xd59f61,0xcea762,0xcc8e50,0xe1b882]
const leaves=[0x84782a,0x8d8331,0xc2ab52,0x7f6924,0xc6a03e,0xada052,0x8b9c4a]
const fruit=[0xc52d11,0xc7411a,0xf04b16,0x9f1c0a,0xd7290e,0x841f0a,0xfd7211]
const chalk=[0xf6e9ca,0xf2ddb5,0xc58958,0xd9a458,0xd45329]
const linen=[0xf5da98,0xeacf96,0xc78e54,0xffe1b3]
// The outer course of the ceiling bed exposes closely packed rods
// resting on a series of irregular trunks.
function projecting(g,detail,type){
  const {r,tube,beam,pick}=g
  const width=3.8
  const n=type?7:5
  // Keep the primary lengths and setbacks invariant across mesh tiers.
  const seeds=Array.from({length:n},(_,i)=>{
    const x=width*((i+.49)/n-.5)+r(-.058,.049)
    const k=r(.075,.119)*(type?.798:1)
    const z=r(.038,.205)
    return [x,k,z,pick(timber),r(.006,.032)]
  })
  for(const [x,k,z,tint,sag] of seeds){
    const y=-.021-.915*k
    const line=[[x,y,-.411,k,k*.949,.477],[x-.006,y,-.126,k*.938,k,.83],[x+.003,y-sag,z-.014,k,k*.91,1],[x,y-sag,z,k*.937,k*.873,1.081]]
    tube(detail?line:[line[0],line[3]],detail?12:6,S.timber,tint,{end:true,wrap:.227,repeat:.452,facets:.16,twist:.469})
    if(detail){
      // Thin cut checks and exposed end grain run perpendicular to
      // the beam. Different caps are broken at different angles.
      const end=[x,y-sag,z+.003]
      const a=r(0,tau),b=r(.034,.066)
      const p=[cos(a)*k,sin(a)*k,.001]
      g.panel([end,offset(end,p,.74),offset(offset(end,p,.797),[-p[1],p[0],0],b)],
        S.plain,0x52341f,[[0,0],[1,0],[1,1]])
      if(type&&g.chance(.227))for(let j=0;j<3;j++){
        const shape=Array.from({length:16},(_,i)=>{
          const a=tau*i/15
          return [x+k*cos(a)*.927,y-sag+k*sin(a)*1.026,z-.079+j*.013,.0075]
        })
        tube(shape,4,S.plain,pick(cane))
      }
    }
  }
  if(detail){
    for(let i=0;i<8;i++){
      const z=-.019-i*.031
      const d=r(.014,.024),c=pick(cane)
      const line=Array.from({length:9},(_,j)=>{
        const f=j/8
        return [width*(f-.5)+r(-.037,.037),r(-.022,-.009)-.007*sin(f*PI*n),z+r(-.009,.009),d*r(.86,1.153),d, .679+r(-.061,.291)]
      })
      tube(line,5,S.timber,c,{end:true,wrap:.053,repeat:.748,facets:.072})
    }
  }else{
    beam([-1.902,-.011,-.058],[1.902,-.022,-.057],.043,S.timber,0xb78555,5)
  }
}
// A shaped half-pipe bedded in the edge course. The trough maintains
// its inside and outside surfaces out to the chipped, sloping lip.
function scupper(g,detail,stone){
  const material=stone?S.basalt:S.lime,dye=stone?0xada694:0xc36c4c
  const count=detail?17:6,runs=detail?8:3
  const lip=(u,v,t)=>{
    const arc=(u-.5)*3.314
    const wear=cos(6*arc+.47*v)*.003+.004*cos(10*arc-2*v)
    const crack=.016*exp(-225*(u-.32)**2)
    const r=mix(.099,.143,t)+wear+.018*(1-v)
    const x=r*sin(arc)
    const y=.092-r*cos(arc)-.023*v-.039*v**4
    const z=-.441+v*(.891+wear*2+.013*sin(arc*3.15)-crack)
    return [x,y,z]
  }
  for(const a of [0,1]){
    g.sheet(count,runs,(u,v)=>[lip(u,v,a),[u*.222+.173,.763-.502*v],
      (a?.67+.36*v:.428+.329*abs(.5-u)+.311*v)*(1+.119*cos(u*6.+v))],material,dye,!a)
    g.sheet(count,1,(u,v)=>[lip(u,a,v),[u*.22,.1+v*.029],.866+.156*v],material,dye,!!a)
    g.sheet(1,runs,(u,v)=>[lip(a,v,u),[u*.032,.79-.5*v],.926+.094*v],material,dye,!!a)
  }
}

// Cotton aired over the lip. The sewn edges turn round the curved
// corner. Heavy stones hold the inboard end, leaving the free tail
// and its warp fringe exposed to gusts and the player's downwash.
function airing(g,detail,print){
  const {r,pick}=g
  const tail=r(.691,1.179),width=r(1.174,1.629),k=r(0,5)
  const profile=(u,v)=>{
    const across=u-.5
    const neck=1.047,fold=.102
    const d=v*(neck+fold+tail)-neck
    const phase=k+across*28+1.54*d+.19*sin(u*21.-d*3.7)
    const ridge=.722*sin(phase)+.433*cos(phase*1.721-.43)+.462*sin(phase*2.382+.44)
    const low=sin(10*u-1.531*d+k)
    const lip=min(1,max(0,d/fold))
    const loose=max(0,(d-fold)/tail)
    const a=lip*PI/2
    const curl=.022*abs(2*across)**6
    const slack=1.+.038*sin(PI*u)+.087*across
    const x=across*width+.031*sin(v*4.53)+.06*v*across+loose*.041*low
    const rad=.028+curl+.013*ridge+.017*low+.043*lip+loose*(.121+.059*ridge)
    const y=min(.012,d<0?-.088*d:0)+rad*cos(a)-.051*lip-max(d-fold,0)*slack
    const z=min(d,0)+rad*sin(a)-.022+.027*loose*low
    const light=.817+.117*ridge+.071*low+.042*lip
    return [[x,y,z],[u*.406,(print+.994-v*.988)*.25],light,0xffffff,loose*loose*(.643+.208*across),1]
  }
  const run=1.047+.102+tail
  const points=[0,.11,.22,.33,.38,1.047/run,1.074/run,1.112/run,1.149/run,.61,.69,.79,.887,1].sort((a,b)=>a-b)
  g.sheet(detail?61:18,points.length-1,(u,v,i,j)=>profile(u,points[j]),S.brocade,0xffffff,true)
  for(let j of [0,1]){
    const p=profile(.106+.789*j,.137+r(-.034,.015))[0]
    const mm=[.065,r(.039,.061),r(.071,.103)]
    g.sheet(detail?13:6,detail?7:3,(u,v)=>{
      const a=tau*u,b=PI*(v-.5)
      const t=cos(b)*(.98+.136*sin(4*a+3*b))
      const q=[t*sin(a)*mm[0],(sin(b)+.63)*mm[1],t*cos(a)*mm[2]]
      return [offset(p,q),[a*.029,v*.073],.58+.467*v]
    },S.rock,0xb5a794)
  }
  if(!detail)return
  for(let j=0;j<68;j++){
    const center=(j+.5)/68
    const [root,,light,,move]=profile(center,1.)
    const spread=r(-.019,.028),reach=r(.054,.115)
    const bottom=offset(root,[spread,-reach,r(-.031,.046)])
    const middle=offset(lerp(root,bottom,.518),[.006,0,.01])
    g.tube([[...root,.0051,.006,light,move],[...middle,.0041,.005,light,move],[...bottom,.0021,.001,.736,move]],4,S.plain,pick(linen))
  }
}
// Split bundles of kitchen plants tied once near the base, with dry
// leaf blades bending out beyond the binding cord.
function sheaf(g,base,heading,length){
  const {r,pick}=g
  const s=sin(heading),c=cos(heading)
  const at=(x,y,z)=>offset(base,[x*c+z*s,y,z*c-x*s])
  for(let j=0;j<39;j++){
    const phi=j*2.396
    const radius=.069*sqrt((j+.32)/39)
    const x=sin(phi)*radius,y=cos(phi)*radius
    const f=r(.817,1.069)
    const bend=r(-.033,.025),curl=r(-.034,.089)
    const point=t=>{
      const opening=max(0,t-.31)**1.53
      const w=1.06+.51*(t-.39)**2-.14*exp(-271*(t-.31)**2)
      return at(x*(w+opening*1.84)+bend*t*t,max(.017,.083+w*y+curl*t*t+.014*sin(PI*t)),(t-.43)*length*f)
    }
    g.tube([[...point(0),.0061],[...point(.322),.0077],[...point(.56),.0057],[...point(.814),.0043]],4,S.plain,pick(cane))
    for(let k=0;k<3;k++){
      const turn=phi+1.79*k,lo=r(.434,.801)
      const end=lo+r(.189,.395)
      const tilt=r(.37,.72)
      const color=pick(leaves)
      g.sheet(2,4,(u,v)=>{
        const base=point(lo+(end-lo)*v)
        const a=.052*(u-.5)*(.074+sin(v*PI)**.697)
        const twist=turn+tilt*v
        const height=.069*v*(1.227-v)+.019*v+.307*abs(a)
        const q=[base[0]+a*c*cos(twist)+.041*v*sin(twist),base[1]+height+a*sin(twist),base[2]-a*s*cos(twist)]
        return [q,[u*.229,v*.41],.64+.391*sin(v*1.746)]
      },S.harvest,color,true)
    }
  }
  const loop=Array.from({length:79},(_,i)=>{
    const a=tau*i/16
    return [...at(.073*cos(a),.08+.074*sin(a),-.147*length+.00053*i+.007*sin(3*a)),.0057]
  })
  g.tube(loop,4,S.plain,g.pick(linen))
}

function drying(g,kind){
  const {r,pick}=g
  if(kind===0){
    mat(g,[-.244,0,.009],1.735,1.107)
    const n=16
    for(let j=0;j<12;j++)for(let i=0;i<n;i++){
      if(g.chance(.078))continue
      const x=(i+.5-n*.5)*.095-.248+r(-.021,.021)
      const z=(j-5.6)*.077+r(-.016,.018)
      const a=2.156*sin(j*.72)+r(-1.591,1.834)
      const y=r(.038,.061)+.007*sin(6*x+11*z)
      const l=r(.113,.199)
      chile(g,[x-sin(a)*l*.4,y,z-cos(a)*l*.4],[sin(a),r(-.041,.171),cos(a)],l,pick(fruit))
    }
    basket(g,[.875,.002,.266],.219,.203,false,true)
    basket(g,[.926,.002,-.29],.261,.256)
    for(let j=0;j<39;j++){
      const t=j*2.4,d=sqrt(j/39)
      const p=[.924+.191*sin(t)*d,.256+.046*(1-d*d),-.29+.191*cos(t)*d]
      chile(g,p,[sin(t+1.567),r(.016,.469),cos(t+1.561)],r(.112,.187),pick(fruit))
    }
  }else if(kind===1){
    mat(g,[.108,0,.034],1.944,1.215)
    for(let j=0;j<5;j++){
      const a=r(-.071,.057)
      const x=.854-j*.343
      sheaf(g,[x,.023,-.043+r(-.072,.021)],a,r(.72,.881))
    }
    coil(g,[-.873,.036,-.259],.191,6,.013)
    ceramic(g,[-.918,.012,.243],.144,.179,2,0)
    ceramic(g,[-1.117,.012,.461],.094,.137,2,0)
  }else if(kind===2){
    mat(g,[0,.001,.001],2.19,1.214)
    for(let j=0;j<4;j++)for(let i=0;i<7;i++){
      if(!i&&j===3||i===3&&j===0||i===4&&j===2)continue
      const p=[(i-3)*.291+r(-.012,.012),.019,(j-1.5)*.269+r(-.016,.018)]
      ceramic(g,p,r(.094,.131),j<2?r(.128,.196):r(.088,.13),j<2?3:2,0,0,pick([0xf1c390,0xf4b676,0xfcddad,0xeec385,0xefaf88]))
    }
  }else if(kind===3){
    rolls(g,[-.88,0,-.411],1.907,.132,0,true)
    rolls(g,[-1.018,0,-.11],1.646,.154,0,true)
    rolls(g,[-.847,.226,-.257],1.762,.141,0,true)
    coil(g,[-.816,.003,.357],.283,8,.016)
    for(let j=0;j<2;j++)basket(g,[.452+j*.349,.004,.366],.164,.223,false,true)
  }else{
    mat(g,[0,0,0],2.018,1.193)
    for(let i=0;i<14;i++)for(let j=0;j<3;j++){
      const z=.329*(j-1)-.134
      const p=[(i-6.5)*.132+r(-.023,.023),.065,z+r(-.025,.029)]
      cob(g,p,[r(-.165,.132),.021,1],r(.173,.268),r(.035,.043),pick(chalk),g.chance(.28))
    }
  }
}
export function terrado(mesh){
  for(const detail of [true,false]){
    for(let i=0;i<4;i++)for(const name of ['beam','air','pipe']){
      if(i>1&&name!=='air')continue
      const g=workshop(84591+327*i)
      if(name==='beam')projecting(g,detail,i)
      else if(name==='pipe')scupper(g,detail,i)
      else airing(g,detail,i)
      mesh('terrace_'+name+i+(detail?'':'L'),g.finish(),S.plain,name==='air'?role.awning:role.trade)
    }
  }
  for(let kind=0;kind<5;kind++){
    const g=workshop(1791+kind*3781)
    drying(g,kind)
    const name='terrace_mat'+kind,m=g.finish()
    mesh(name,m,S.plain,role.trade)
    mesh(name+'L',simplify(m,kind===3?483:974),S.plain,role.trade)
    mesh(name+'D',simplify(m,181,true),S.plain,role.trade)
  }
}
