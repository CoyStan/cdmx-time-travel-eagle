// Tlatelolco. Red-painted courses and punched stone bosses carry
// around the corners. The recessed sanctuary has usable space behind
// its posts. Each wall is a metric frame on the actual incline.
import {workshop,mix,tau} from './workshop.mjs'
import {course} from './precinct.mjs'
import {weather,red,char,bone,basalt,blue,dusk,dark,ochre,turquoise,sides,stage,sanctum,lip} from '../../src/native/north-plan.js'
import {surf as S,role} from '../../src/native/materials.js'
const {sin,cos,abs,min,max,floor,round}=Math
const soot=0x2c1d1a,clay=0x9c6337,blush=0xce613b,honey=0xf0cd85,chalk=0xebd8b5
const wall=(g,side,y,radius,rake=0,far=false)=>{
  const c=[1,0,-1,0][side],s=[0,1,0,-1][side]
  const loc=(u,h,v)=>{
    const z=radius-h*rake+v
    return [u*c+z*s,y+h,z*c-u*s]
  }
  const field=(l,b,r,t,z,c,edge=z,a=.825,v=1.,mat=S.lime)=>{
    const m=g.r(),n=g.r()
    g.sheet(1,1,(u,w)=>{
      const x=mix(l,r,u),h=mix(b,t,w)
      return [loc(x,h,mix(z,edge,w)),[m+x*.296,n+(h+mix(z,edge,w))*.287],mix(a,v,w)]
    },mat,c)
  }
  // Cast relief with worn lips and shadowed side faces.
  function bar(x,h,w,d,k,tint,edge=tint,inset=.012){
    const l=x-.5*w,r=x+.5*w,b=h-.5*d,t=h+.5*d
    field(l,b,r,t,k,tint,k,.923,1.052)
    if(far&&k<=.08)return
    field(l,b,r,b,inset,edge,k,.466,.781)
    field(l,t,r,t,k,edge,inset,1.31,.793)
    for(const e of sides){
      g.sheet(1,1,(u,v)=>{
        const z=mix(inset,k,e>0?1-u:u)
        return [loc(e>0?r:l,mix(b,t,v),z),[z*.294,v*d*.294],.785]
      },S.lime,edge)
    }
  }
  function circle(x,h,size,z,out,profile,n=18){
    const a=g.r(),b=g.r()
    for(let j=1;j<profile.length;j++){
      const [r0,d0,tint,g0]=profile[j-1],[r1,d1,,g1]=profile[j]
      g.sheet(far?max(7,n>>1):n,1,(u,v)=>{
        const t=tau*u,r=size*mix(r0,r1,v)
        const a1=cos(t)*r,a2=sin(t)*r
        return [loc(x+a1,h+a2,z+out*mix(d0,d1,v)),[a+a1*.37,b+a2*.37],mix(g0,g1,v)]
      },S.lime,tint)
    }
  }
  function roundel(x,h,r,z,tint,rim,center,deep=.217){
    const profile=far?[[1,0,rim,.614],[.86,.99,tint,1.02],[.43,1.04,center,.84],[.001,1.083,0,.94]]:
      [[1,0,rim,.543],[.99,.72,rim,.99],[.863,1.08,tint,1.18],[.751,1.076,rim,.877],
      [.723,.496,tint,.551],[.392,.548,center,.933],[.294,.821,center,1.04],[.001,1.11,0,.997]]
    circle(x,h,r,z,deep,profile,r>.274?19:11)
  }
  function frame(w,b,t,z,ed,outline,lift){
    for(const a of sides){
      bar(a*(w*.5-ed*.5),(b+t)*.5,ed,t-b,z,outline,lift)
      bar(0,a===1?t-ed*.5:b+ed*.5,w-2*ed,ed,z,outline,lift)
    }
  }
  function band(index,w,b,h,z,pitch){
    const rep=max(1,round(w/pitch))
    g.sheet(far?rep:rep*2,1,(u,v)=>{
      const f=(u-.5)*w
      return [loc(f,b+v*h,z),[u*rep,1-(index+.033+.934*(1-v))*.25],v?.893:1.011]
    },S.mural,0xfff4dc)
  }
  return {loc,field,bar,circle,roundel,frame,band}
}
function platform(i,far){
  const g=workshop(15481+i*421)
  stage(i,(...args)=>course(g,...args))
  const h=5.672,w=76-2*lip*i,d=60-2*lip*i
  for(let side=0;side<4;side++){
    const long=side%2?d:w,r=(side%2?w:d)*.5
    const q=wall(g,side,.571,r-.164,3.276/h,far)
    const top=long*.5-3.72
    // Stone keys set in the screed. Alternate circular and folded
    // compositions. The old buried phases survive only by analogy.
    const count=side%2?3:5
    const spacing=2*(top-3.07)/(count-1)
    const mark=(j,x)=>{
      const dir=(side===1||side===0&&x>0||side===2&&x<0)
      const tone=dir?red:blue,edge=dir?dark:dusk
      const height=2.977+(i%2?.119:0)
      q.bar(x,height,3.034,2.286,.12,edge,basalt)
      q.bar(x,height,2.769,2.041,.156,tone,weather,.113)
      q.bar(x,height,2.497,1.79,.2,weather,bone,.138)
      if((j+i)%2){
        q.roundel(x,height,.756,.162,dir?red:turquoise,edge,bone,.191)
        for(const a of sides)for(const b of sides)q.bar(x+a*.929,height+b*.469,.29,.29,.249,tone,edge,.181)
      }else{
        q.bar(x,height,1.862,.512,.311,tone,edge,.186)
        for(const a of sides){
          q.bar(x+a*.724,height-a*.443,.413,.406,.311,tone,edge,.168)
          q.bar(x+a*.437,height-a*.638,.201,.19,.294,tone,edge,.194)
        }
        q.roundel(x,height,.32,.283,honey,edge,soot,.167)
      }
    }
    for(let j=0;j<count;j++){
      const x=(j-(count-1)*.5)*spacing
      if(side===0&&abs(x)<20.9)continue
      mark(j,x)
    }
    // Thin reglazing lines stay on the weather side of the coping.
    const trim=wall(g,side,6.561,r-3.289,0,far)
    trim.band(i%2===0?2:0,long-6.65,.055,.555,.034,4.516)
    trim.field(-top,.572,top,.632,.048,dark)
    if(far)continue
    // Spaced exposed basalt tenons at staggered pitches. Variation is
    // deterministic on the two visible faces on each corner.
    for(let j=0;j<2;j++){
      const n=round((top+2.2-j*1.31)/1.41)
      for(let k=-n;k<=n;k++){
        const x=(k+.5*(j-1))*1.379
        if(abs(x)>top+1.-j*1.2||side===0&&abs(x)<20.73||g.chance(.084))continue
        const h=1.04+3.63*j+g.r(-.093,.11)
        q.bar(x,h,g.r(.141,.386),g.r(.097,.231),g.r(.052,.117),g.pick([0xb9a78a,0xd7c09a,0xbfae9d,0xc7a996]),weather)
      }
    }
  }
  return g.finish()
}
function house(north,far){
  const g=workshop(north?11139:24787)
  sanctum(north,(...args)=>course(g,...args))
  const color=north?blue:red,ink=north?dusk:dark,light=north?turquoise:blush
  // Sheltered court, dark lintels, projecting ledges and jambs.
  for(const s of sides){
    const x=s*5.968
    const p=wall(g,0,1.68,6.403,0,far)
    p.bar(x,2.39,2.719,4.381,.081,ink,red)
    p.bar(x,2.391,2.334,4.078,.139,light,weather,.067)
    for(let i=0;i<3;i++)p.roundel(x,1.21+1.17*i,.464,.118,honey,ink,bone)
    for(const t of sides)p.bar(x+t*.766,2.389,.127,3.793,.212,bone,ink,.112)
    if(!far){
      for(let k=0;k<5;k++)course(g,s*2.766,1.481+k*.834,5.858,.707,.169,.754,k%2?ink:bone,S.lime,.022)
      for(let i=0;i<7;i++)course(g,s*(.691+i*.547),6.516,4.736,.341,.311,4.131,g.pick([0x855332,0x704b36,0x906042]),S.timber,.041)
    }
    course(g,s*4.83,6.294,5.893,4.946,.426,.879,ink,S.timber,.077)
    course(g,s*5.216,1.263,-2.197,.867,5.351,8.808,ink,S.lime,.053)
    course(g,s*7.623,1.127,-.281,.441,.901,12.074,color,S.lime,.058)
  }
  for(let i=0;i<3;i++)course(g,0,6.27+i*.159,5.934,5.019,.172,.934,i===1?bone:ink,S.lime,.017)
  const recess=wall(g,0,2.982,3.147,0,far)
  recess.bar(0,1.291,2.99,2.722,.067,ink,char)
  recess.roundel(0,1.286,1.192,.018,light,ink,honey,.316)
  for(let side=0;side<4;side++){
    const lateral=side%2!==0
    const belt=wall(g,side,7.461,lateral?8.479:7.2105,0,far)
    belt.band(north?0:1,lateral?14.296:16.815,.039,.698,.026,3.76)
    if(side!==0){
      const r=side===2?6.285:7.74,w=side===2?15.:11.51
      const q=wall(g,side,1.124,r,0,far)
      q.bar(0,4.951,w,.982,.12,light,ink)
      q.band(north?2:3,w,4.606,.677,.143,3.711)
      q.bar(0,.491,w,.973,.131,ink,color)
      const cols=side===2?5:4
      for(let i=0;i<cols;i++){
        const x=((i+.5)/cols-.5)*w
        q.bar(x,2.71,1.6,2.928,.147,color,ink)
        q.bar(x,2.75,1.041,2.54,.184,bone,ochre,.12)
        for(let j=0;j<2;j++)q.roundel(x,2.184+1.139*j,.451,.143,light,ink,honey)
      }
    }
    for(const [upper,y,w,d,h,slope]of [[false,8.554,16.512,14.,3.941,.92],[true,13.092,14.788,12.064,3.223,.814]]){
      const width=(lateral?d:w)-2*slope-.214
      const q=wall(g,side,y,(lateral?w:d)*.5,slope/h,far)
      q.frame(width,.13,h-.156,.142,.133,ink,basalt)
      q.frame(width-.243,.257,h-.293,.111,.16,bone,ink)
      const count=lateral?(upper?5:7):(upper?7:9)
      const span=(width-.938)/count
      for(let j=0;j<count;j++){
        const k=j-(count-1)*.5,x=k*span
        if(north){
          // A chain of cut stone droplets ends in projecting green discs.
          const r=upper?.386:.48
          q.bar(x,h*.54,span*.777,h-1.003,.043,dusk,ink)
          q.bar(x,h*.587,span*.462,h*.501,.092,bone,weather,.023)
          q.roundel(x,.916+r*.271,r,.09,turquoise,dusk,chalk,.254)
          q.roundel(x,h-.787,.202,.074,ochre,dusk,soot,.11)
          for(const e of sides)q.bar(x+e*span*.294,h*.57,.064,h-1.515,.126,light,ink,.071)
        }else{
          const r=span*.397
          q.roundel(x,h*.5,r,.012,honey,dark,bone,.311)
          for(const s of sides){
            const a=s>0?.67:h-.749
            q.bar(x,a,span*.72,.218,.124,k%2?bone:ochre,dark)
            if(!far)q.bar(x,a,.345,.262,.167,ink,char,.094)
          }
        }
      }
    }
  }
  return g.finish()
}

export function tlatelolco(mesh){
  for(const far of [false,true]){
    for(let k=0;k<4;k++)mesh('north_stage'+k+Number(far),platform(k,far),S.lime,role.stone)
    for(const north of [false,true])mesh('north_house'+Number(north)+Number(far),house(north,far),S.lime,role.stone)
  }
}
