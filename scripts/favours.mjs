// Hand-tied flower bundles in metres. The grip is at (0,0,0). Multiple
// fanned layers of individual petals, broad leaves and a red cotton tie
// survive a pause in Focus. Below a pixel the heads become lobed volumes.
import {districtPack} from './scenery/district-pack.mjs'
import {offset,scale,cross,unit,lerp,sub,tau} from './scenery/workshop.mjs'
import {surf as S} from '../src/native/materials.js'
const {sin,cos,abs,pow,max,PI}=Math
const pack=districtPack()
const kit=(id,build,first=9,second=22)=>pack.kit('plucked_'+id,825,build,{behavior:0,first,second,medium:0,remote:0})
const tints=[0xe29217,0xfa9d18,0xfcc635,0xf18309,0xfbcd44,0xffdf6a]
const blood=[0xe43418,0xed3822,0xd82b0f,0xf5501e]
const white=[0xf9e9bb,0xffffdc,0xeebd6e,0xffe5ba]
const greens=[0x435321,0x778725,0x647628,0x566418]

function puff(g,origin,axis,radius,palette,level){
  const front=unit(axis)
  const u=unit(cross(front,[.5,0,.73])),v=unit(cross(front,u))
  const dusk=palette===blood?.91:1.15
  function outward(a,d=1){return offset(scale(u,cos(a)*d),v,sin(a)*d)}
  const p=offset(origin,front,-radius*.58)
  const hub=g.pick(palette)
  const ring=(h,w,k)=>[...offset(p,front,h*radius),w*radius,w*radius,k*dusk]
  g.tube([ring(-.22,.076,.27),ring(.12,.654,.48),ring(.55,.951,.73),ring(1.16,.69,.945),ring(1.35,.084,1.114)],
    level?6:9,S.plain,hub,{facets:.183,twist:34,end:level===0})
  if(level===2)return
  for(let tier=0;tier<(level?1:4);tier++){
    const n=level?8:17-tier*2
    for(let j=0;j<n;j++){
      const a=tau*(j/n+.17*tier+g.r(-.029,.029))
      const axis=outward(a),across=outward(a+Math.PI*.5)
      const petal=g.pick(palette)
      const start=offset(offset(p,axis,radius*(.25-.06*tier)),front,radius*(.26+.166*tier))
      const long=radius*(1.13-.261*tier)*g.r(.882,1.07)
      const high=radius*(.28+tier*.21)*g.r(.82,1.14)
      const wide=radius*g.r(.17,.3)
      const light=g.r(1.06,1.61)*dusk
      g.sheet(level?1:3,level?1:2,(a,t)=>{
        const f=2*a-1,w=f*wide*(.28+.72*sin(t*2.14))
        const l=t*(1-.17*f*f)
        const curl=t*(high-.09*radius*f*f)+sin(Math.PI*l)*.24*radius
        const b=offset(offset(start,axis,l*long),front,curl)
        return [offset(b,across,w),[a,t],(.47+.67*t+.07*f)*light]
      },S.plain,petal,true)
    }
  }
}
kit('flowers',(g,level)=>{
  const origins=[
    [0,.187,.018,.09,tints],[-.103,.116,-.026,.09,blood],
    [.111,.117,-.025,.091,tints],[.027,.107,.119,.068,blood],
    [-.046,.117,-.127,.067,white],[-.101,.134,.084,.058,tints],[.069,.162,-.094,.061,tints]
  ]
  for(const [x,y,z,r,palette] of origins){
    const d=unit([x,y,z])
    if(level<2)g.tube([[-x*.18,-.144,-z*.23,.0048],[x*.076,-.017,z*.08,.0072],[x*.238,.052,z*.251,.0067],[x,y,z,.006]],level?3:6,S.plain,g.pick(greens))
    puff(g,[x,y,z],d,r,palette,level)
  }
  if(level<2){
    for(let i=0;i<(level?5:14);i++){
      const a=i*.97,b=g.r(-.03,.12),r=g.r(.177,.254),w=g.r(.019,.044)
      const f=[cos(a),0,sin(a)],s=[-sin(a),0,cos(a)]
      const color=g.pick(greens)
      const blade=(u,v)=>{
        const d=2*u-1,l=r*v
        const p=offset([0,.021+.07*sin(3.21*v)+b*v+.009*abs(d),0],f,l)
        return [offset(p,s,d*w*(.074+sin(Math.PI*v))),[u,v],(.76+.22*v)*(1+.21*(1-abs(d)))]
      }
      g.sheet(level?1:2,level?2:5,blade,S.plain,color)
      if(!level)g.sheet(2,5,blade,S.plain,color,true)
    }
    g.tube([[0,-.071,0,.028],[0,.022,0,.036]],9,S.cotton,0xdb4c28,{end:true})
    if(!level)for(let i=0;i<5;i++){
      const y=-.055+i*.015
      g.tube([[0,y,0,.036],[0,y+.006,0,.036]],9,S.plain,i%2?0xfad593:0x73271c)
    }
  }else g.beam([0,-.127,0],[0,.096,0],.038,S.plain,0x5c6339,4)
})
kit('reed',(g,level)=>{
  const n=level?4:8
  g.tube([[0,-1,0,.026],[0,.012,0,.017]],n,S.timber,0xf8daa9,{end:true})
  if(level<2){
    for(let i=0;i<4;i++){
      const h=-.032-i*.285
      g.beam([0,h-.033,0],[0,h,0],.027,S.plait,0xedb06e,n)
    }
  }
  g.beam([0,-.142,0],[0,-.03,0],.03,S.cotton,0xbc3426,n)
})
kit('petal',(g,level)=>{
  const p=(u,v)=>[[.038*(u-.5)*(.16+.84*sin(v*2.27)),.021*(u-.5)**2+.008*sin(Math.PI*v),.038*(v-.5)],[u,v],.91+.39*v]
  for(const side of [true,false])g.sheet(level?1:2,level?1:2,p,S.plain,0xffffff,side)
},4,9)
// Each section spans its two neighbours in world space. Dyed selvage
// turns a thin ribbon of cotton over in the air behind the moving tie.
kit('sash',(g,level)=>{
  const a=(u,v)=>[[u-.5,0,v],[u,v],1]
  for(const flip of [true,false])g.sheet(1,1,a,S.cotton,0xffffff,flip)
},7,14)
// Short lengths of undyed warp, stretched and tinted along a hanging
// braid. The bound end tapers into a cluster of individual loose threads.
kit('warp',(g,level)=>{
  const strip=(l,r,col)=>{
    const pose=(a,b)=>{
      const x=l+(r-l)*a
      const y=.067*sin(14*x)+.054*x*x+sin(b*PI)*.032
      return [[x,y,b],[a,b],.94+.09*sin(33*x)+.056*b]
    }
    for(const back of [false,true])g.sheet(level?2:4,level?1:2,pose,S.cotton,col,back)
  }
  if(level)strip(-.5,.5,0xfffaf3)
  else{
    strip(-.5,-.376,0x905344)
    strip(-.376,.376,0xfff9e7)
    strip(.376,.5,0x965747)
  }
},7,15)
kit('binding',(g,level)=>{
  const n=level?5:9
  g.beam([0,0,-.062],[0,0,.011],.023,S.cotton,0xf6b753,n)
  g.beam([0,0,-.056],[0,0,-.033],.026,S.cotton,0x8e241b,n)
  g.beam([0,0,-.023],[0,0,-.017],.024,S.plait,0xcd5a17,n)
  for(let j=0;j<(level?5:17);j++){
    const x=g.r(-.03,.03),y=g.r(-.026,.026),l=g.r(.117,.231),r=level?.007:g.r(.0018,.0043)
    const a=[x*.34,y*.34,.001],b=[x*.98,y*.73,l*.56]
    const col=g.pick([0xf6d693,0xfadd94,0xf7913d,0xfbcc79,0xa63222,0xfff0af])
    g.beam(a,b,r,S.cotton,col,3)
    g.beam(b,[x*.72+.006,y*.85+.011,l],r*.81,S.cotton,col,3)
  }
},5,10)
kit('fibre',(g,level)=>{
  const strip=(u,v)=>{
    const x=v-.5
    return [[x,x*x*.43+.033*sin(v*8),(u-.5)*(.72+.28*sin(2.89*v))+.05*sin(v*6)],[v,u],1.04-.23*u+.21*x]
  }
  for(const back of [false,true])g.sheet(1,level?1:4,strip,S.cotton,0xfff9ed,back)
},5,12)
const file=process.argv[2]||'public/art/favours.bin.gz'
console.log(JSON.stringify(pack.save(file)))
