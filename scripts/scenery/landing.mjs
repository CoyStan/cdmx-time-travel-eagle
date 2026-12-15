// Shelter where the stone landing meets the working quay. Cut sections
// of the roof below to vary the split reed and cloth infill. A fishing
// net dries on the side. Northing is local +Z toward the lake.
import {workshop,tau,offset} from './workshop.mjs'
import {simplify} from '../people/wardrobe.mjs'
import {role,surf as S} from '../../src/native/materials.js'

const {sin,cos,PI,abs,min,max}=Math
const poles=[0xead7bb,0x997357,0xd09761,0xdebe93,0xb58d64]
const straw=[0xf4d49a,0xe6a963,0xefbd7e,0xd1995d,0xf7d384,0xf0dc98,0xd4aa78,0xc58648]
const strawDark=[0xbc864d,0xd2a269,0xbb8f49,0xe4cf88,0xb59d63]
const rope=[0xe2b975,0xb07a39,0xe1ae68,0xb99963]
function net(g,x,top,back,span,side){
  const {tube,r}=g
  const a=r(.562,1.05)
  function point(u,v){
    const q=sin(PI*u)
    const length=1.572+.294*cos(PI*u*3.)+.23*sin(u*6*PI)-a*u*u
    const k=sin(PI*v)
    const sag=.121*q+.113*sin(PI*u*4)*k+.049*sin(u*PI*7)
    const under=4.498-.663*u-.093*q
    return [x+(.138*sin(3.6*u+.18)*k+.055*sin(u*tau*6)*v+.051*v)*side,
      under-v*length-sag*v,back+span*u+.144*k+.042*v*cos(22*u)+.16*sin(tau*u)*v]
  }
  const row=(list,thick,shade)=>tube(list.map(([u,v])=>[...point(u,v),thick]),3,S.plain,shade)
  // Two crossing sets of continuous thread. Split by the top and the
  // scalloped lower hem so there is no flat sheet behind the openings.
  const nx=29,ny=17
  for(const s of [-1,1]){
    for(let w=0;w<=nx+ny;w++){
      const line=[]
      for(let k=0;k<=ny;k++){
        const u=(w-k)/nx
        if(u>=0&&u<=1)line.push([s<0?1-u:u,k/ny])
      }
      if(line.length>1)row(line,.0054,g.pick(rope))
    }
  }
  for(let j=0;j<2;j++){
    const data=Array.from({length:59},(_,i)=>[i/58,j])
    row(data,j?.0113:.018,g.pick(rope))
    if(j)for(let i=0;i<12;i++){
      const p=point((i+.28)/12,1)
      tube([[...offset(p,[0,-.067,0]),.013],[...offset(p,[0,-.038,0]),.024],[...p,.017]],5,S.timber,g.pick(strawDark),{end:true})
    }
  }
  for(const t of [.03,.18,.32,.54,.71,.9,.972]){
    const p=point(t,0)
    const z=back+span*t
    const y=top(z)-.14
    const line=[[...p,.014],[x+.021,p[1]+.136,z,.014],[x,y,z,.019]]
    tube(line,5,S.plait,g.pick(rope))
  }
}
function deck(type){
  const g=workshop(123588+1271*type)
  const {beam,pick,tube,r,sheet}=g
  const top=z=>4.637-.186*z
  const p=2.565,front=2.179,back=-1.177
  const span=front-back
  const edge=z=>top(z)-.226
  for(const z of [back,front]){
    const y=edge(z)
    beam([-2.896,y,z],[2.871,y,z],.127,S.cypress,pick(poles),13)
    for(const e of [-1,1]){
      const x=e*p
      const cz=z>0
      const lo=cz?-.288:1.474
      const tone=pick(poles)
      tube([[x,lo,z,.122,.124,.421],[x,lo+.372,z,.137,.132,.575],[x-.043,lo+.916,z-.023,.136,.127,.88],
        [x+.008,y-.568,z+.013,.114,.112,1],[x,y,z,.11,.106,.913],[x-.004,y+.259,z,.108,.111,.92],[x+.009,y+r(.293,.365),z,.087,.082,.82]],
        14,S.cypress,tone,{end:true,facets:.117,wrap:.463,repeat:.48})
      beam([x+.015,y-.882,z+.016],[x-e*.724,y-.015,z+.025],.066,S.cypress,pick(poles),8)
      beam([x,y-.694,z],[x,y+.125*(cz?1:-1),z+(cz?-.79:.73)],.074,S.cypress,pick(poles),9)
      // Crossing turns around the socket with a spiral under the joint.
      for(const sign of [-1,1]){
        const cord=[]
        for(let i=0;i<=72;i++){
          const t=tau*i/14
          const a=cos(t),b=sin(t)
          cord.push([x+.148*a,y+.172*b+sign*.079*a+.00195*(i-33),z+sign*.146*a,.014])
        }
        tube(cord,5,S.plait,pick(rope),{facets:.21,twist:51})
      }
      for(const dy of [lo+.661,y-.691,y-.143]){
        const cord=Array.from({length:64},(_,i)=>{
          const t=tau*i/10
          const k=dy===lo+.661?.152:.131
          return [x+(k+.012)*cos(t),dy+.0021*i,z+(k+.012)*sin(t),.013]
        })
        tube(cord,4,S.plait,pick(rope))
      }
    }
  }
  for(let i=0;i<7;i++){
    const x=p*(i/3-1)
    const z=-1.49
    beam([x,top(z)-.119,z],[x+r(-.035,.044),top(2.662)-.119,2.662],r(.051,.089),S.cypress,pick(poles),10)
  }
  if(type===0||type===2)net(g,p,top,back+.047,span-.146,1)
  else net(g,-p,top,back+.106,span*.799,-1)
  // A central laced seam separates the material widths. Creases run
  // across the bending surface. Sun comes through the second reed panel.
  const canvas=(u,v)=>{
    const z=-1.448+3.95*v
    const lane=sin(PI*6*u)**2
    const k=.192*sin(PI*v)+.041
    const crease=.031*sin(u*37.699+1.316*v)*sin(u*113.4-.821*v)+.011*cos(63.*v+u*39.)
    const y=top(z)-lane*k+crease+.049*sin(tau*v*.87)*sin(PI*u)
    return [2*p*(2*u-1)*.5,y,z]
  }
  for(let side=0;side<2;side++){
    const cloth=type===1||type===2&&side||type===0&&!side
    const material=cloth?(type===1?S.loom:S.brocade):S.reed
    const color=cloth?0xfff8ea:0xebc592
    const pattern=type===2?3:2
    const shade=(u,v)=>{
      const k=(side+u)*.5
      const x=canvas(k,v)
      const gain=.913+.114*sin(k*42.)+.081*sin(v*PI)
      const uv=material===S.brocade?[u*1.43,(pattern+.006+.985*v)*.25]:[1.14*u,1.391*v]
      return [x,uv,gain,color,cloth?sin(PI*v)*sin(PI*u*3)**2*.61:0,cloth&&type===1?1:0]
    }
    sheet(42,27,shade,material,color,true)
    sheet(42,5,(u,v)=>{
      const x=canvas((side+u)*.5,1)
      const fall=cloth?.217+.116*abs(sin(PI*3*u)):.132+.041*cos(137*u)
      x[1]-=v*fall
      x[2]+=(.024+.052*sin(u*37))*v+.04*v*v
      return [x,cloth?[u,.243*v+.004]:[u,v*.124],.79+.13*sin(36*u),color,cloth?.54*v:0]
    },cloth?S.home:S.reed,color,true)
    for(let j=0;j<=91;j++){
      const k=.5*(side+(j+.5)/92.)
      const a=canvas(k,.02)
      const b=canvas(k,1)
      if(!cloth){
        a[1]+=.034;b[1]+=.019
        const l=[]
        for(let h=0;h<=8;h++){
          const q=canvas(k,h/8)
          q[1]+=.026
          if(h===0)q[2]-=r(.021,.117)
          if(h===8){q[2]+=r(.054,.268);q[1]-=r(.017,.145)}
          l.push([...q,r(.009,.022)])
        }
        tube(l,5,S.plain,pick(straw),{end:true})
      }else{
        const d=.217+.116*abs(sin(PI*3*(k*2-side)))
        b[1]-=d-.018;b[2]+=.064+.052*sin((k*2-side)*37.)
        const q=offset(b,[r(-.022,.031),r(-.138,-.042),.03])
        tube([[...b,.009,.007,1,.687],[...q,.005,.005,1,.791]],3,S.loom,pick(straw))
      }
    }
  }
  for(const x of [-p,0,p]){
    const l=Array.from({length:15},(_,j)=>{
      const z=-1.456+4.086*j/14
      return [x,top(z)+.042+.011*cos(j),z,.028]
    })
    tube(l,7,S.cypress,pick(strawDark),{end:true})
  }
  return g.finish()
}
export function landing(mesh){
  for(const i of [0,1,2]){
    const g=deck(i),name='trade_pier'+i
    mesh(name,g,S.plain,role.awning)
    mesh(name+'_mid',simplify(g,6238),S.plain,role.awning)
    mesh(name+'_low',simplify(g,2013),S.plain,role.awning)
    mesh(name+'_small',simplify(g,535,true),S.plain,role.awning)
  }
}
