// Painted stone supports and exposed timber floors. The radius, chips
// and end faces live in the mesh. No billboard columns or painted holes.
import {workshop,tau,mix} from './workshop.mjs'
import {surf as S,role} from '../../src/native/materials.js'
const {sin,cos,min,max,abs,round,PI,hypot}=Math
const cream=0xfff4da,earth=0xc59b74,sienna=0xd45938
function chart(index,u,v){
  return [u,1-(index+.022+.956*(1-v))*.25]
}
function column(detail,painted){
  const g=workshop(painted?283:717)
  const {r,chance,pick}=g
  const dx=r(-.008,.008),dz=r(-.012,.009)
  // A battered, square section transitions between two sizes. At each
  // level share all corner positions, including the missing stone chips.
  function course(low,top,width,base,bevel,layer,hue,level,trim=null){
    const height=top-low,b=min(height*.218,width*.071,bevel)
    const m=detail?min(11,max(1,round(height/.137))):1
    const rings=Array.from({length:m+1},(_,i)=>[mix(low+b,top-b,i/m),0])
    if(detail)rings.unshift([low,b]),rings.push([top,b])
    const rows=rings.map(([dy,cut])=>{
      const f=dy/2.94
      const w=mix(width,base,(dy-low)/height)*.5-cut
      const lintel=layer===S.timber
      const x=dx*f+sin(dy*6.7)*.002,z=dz*f
      const sides=[]
      for(let i=0;i<4;i++){
        const c=cos(i*PI/2),s=sin(i*PI/2)
        const a=detail?b*.81:0
        const xx=detail?[-w+a,-w*.449,.099*w,w*.617,w-a]:[-w]
        for(const edge of xx){
          const dent=detail?r(-.001,.0017)+(chance(.119)?r(.002,.014):.0):0.
          const u=edge,v=w-dent
          const onEdge=abs(u)>w*.77
          const q=onEdge?.011:min(b*.28,.0027)
          const y=dy+(detail?r(-q,q):0)
          const pi=[x+c*u+s*v,y,z+c*v-s*u]
          const v0=(dy-low)/height
          const light=mix(level,1.,Math.pow(Math.max(0.,sin(PI*v0)),.527))
          const U=(i+(u/w+1)*.5)*.25
          const uv=trim===null?[.417*i+edge*(lintel?1.94:.747),dy*(lintel?.816:.464)]:chart(trim,U,v0)
          sides.push({pi,uv,energy:light*r(.928,1.074)*(.99-8*dent)})
        }
      }
      return sides
    })
    for(let i=1;i<rows.length;i++){
      const last=rows[i-1],next=rows[i]
      for(let j=0;j<last.length;j++){
        const k=(j+1)%last.length
        const a=[last[j],last[k],next[k],next[j]]
        g.panel(a.map(q=>q.pi),layer,hue,a.map(q=>q.uv.map((t,i)=>!i&&!k&&t<.5&&trim!==null?t+1:t)),a.map(q=>q.energy))
      }
    }
    if(top>=2.914||width>base){
      const corners=Array.from({length:4},(_,i)=>rows.at(-1)[i*(detail?5:1)].pi)
      g.panel(corners,S.lime,hue,[[0,0],[.296,0],[.296,.296],[0,.296]])
    }
  }
  if(painted){
    course(-.047,.155,.671,.627,.031,S.basalt,0xad9d8d,.571)
    course(.132,.231,.611,.598,.016,S.basalt,0xe3ceb7,.782)
    course(.211,.766,.465,.436,.027,S.lime,sienna,.626)
    course(.743,.833,.451,.451,.016,S.lime,cream,.829)
    course(.812,1.17,.433,.425,.009,S.mural,0xfffef1,.851,0)
    course(1.15,2.46,.422,.384,.025,S.lime,cream,.742)
    course(2.404,2.491,.398,.397,.011,S.lime,sienna,.729)
    course(2.47,2.78,.413,.432,.019,S.mural,0xfcecd4,.763,1)
    course(2.745,2.849,.469,.493,.022,S.lime,cream,.703)
    course(2.816,2.977,.626,.647,.018,S.lime,sienna,.816)
    course(2.939,3.069,.667,.667,.02,S.basalt,earth,.553)
    g.seat([.003,0,0],.334,1.612)
  }else{
    course(-.036,.184,.432,.418,.023,S.basalt,0xb9ac99,.577)
    course(.163,.271,.401,.368,.021,S.basalt,0xdcc3a3,.849)
    course(.244,2.954,.268,.241,.017,S.timber,0xcaa780,.693)
    course(2.907,3.074,.414,.434,.016,S.timber,0xe8c997,.548)
    g.seat([.001,0,0],.217,1.512)
  }
  return g.finish()
}
// A clipped run of painted plaster. It can be recessed into a wall or
// applied proud on a lintel with a turned edge at each end.
function strip(i){
  const g=workshop(i*33+67189)
  const w=2
  g.sheet(16,4,(u,v)=>{
    const t=sin(PI*u)
    const h=sin(PI*v)
    const z=.046+.009*sin(t*3.7+i+v*4.)+.006*sin(u*16.)*t-.021*(1-min(1.,min(t,h)*6.))
    return [[w*(u*2-1),v+.009*sin(u*tau*2.+i)*t,z],chart(i,u,v),.89+.11*h]
  },S.mural,0xffffff)
  // Return the four lips into the lime render.
  const edge=(u,v,t)=>[w*(u*2-1),v,t]
  for(const [u,v,a,b] of [[0,0,1,0],[1,0,1,1],[1,1,0,1],[0,1,0,0]]){
    g.panel([edge(u,v,-.039),edge(a,b,-.039),edge(a,b,.023),edge(u,v,.023)],S.lime,earth,[[0,0],[1,0],[1,.117],[0,.117]])
  }
  return g.finish()
}
function timbers(detail){
  const g=workshop(34303)
  const {r,pick,beam,tube}=g
  for(let i=0;i<7;i++){
    const x=(i-3)*.414+r(-.014,.014)
    const rad=r(.087,.117)
    const start=r(-1.621,-1.559),length=r(3.536,3.763)
    const y=.091+r(-.006,.003)
    const stem=pick([0xc29473,0xc08863,0xd5ae81,0xdca67f])
    const log=[]
    for(let j=0;j<=8;j++){
      const end=j===0||j===8
      if(!detail&&!end)continue
      const f=j/8
      const pitch=sin(PI*f)
      const z=start+f*length
      log.push([x+.007*sin(z*4.+i),y-.026*pitch,z,rad*r(.95,1.08),rad*r(.898,1.06),end?1.:.76+.17*pitch])
    }
    tube(log,detail?9:5,S.timber,stem,{end:true,wrap:.273,repeat:.466,facets:.117,twist:.132})
    if(detail){
      const eg=log[8]
      const n=i%3+2
      for(let j=0;j<n;j++){
        const a=r(0,tau),u=sin(a)*rad,v=cos(a)*rad
        const b=[eg[0]+u,eg[1]+v,eg[2]-.031]
        beam(b,[eg[0]+u*.86,eg[1]+v*.89,b[2]+r(.028,.07)],r(.005,.02),S.timber,stem,4)
      }
      const cord=r(1.39,1.54)
      for(let k=0;k<3;k++)beam([x-.118,y+.074,cord+k*.031],[x+.114,y-.094,cord+.043+k*.033],.012,S.plait,0xd7ad73,4)
    }
  }
  if(detail){
    for(let j=0;j<=45;j++){
      const z=-1.531+j*.074
      beam([-1.49,.159,z],[1.51,r(.151,.171),z+r(-.019,.016)],r(.035,.052),S.reed,pick([0xd3af76,0xeaad6f,0xd3ad74]),5)
    }
  }
  return g.finish()
}
export function gallery(mesh){
  for(let i=0;i<4;i++)mesh('arcade_band'+i,strip(i),S.mural,role.trade)
  for(const [type,fn] of [['pier',k=>column(k,true)],['post',k=>column(k,false)],['floor',timbers]]){
    for(const k of [0,1])mesh('arcade_'+type+k,fn(!k),S.lime,role.trade)
  }
}
