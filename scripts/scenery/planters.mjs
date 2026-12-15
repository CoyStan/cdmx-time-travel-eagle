// Pots, tubs and household cuttings. The leaves remain geometry through
// the middle distance. Broad blades carry the coordinate of the midrib
// and the lengthwise cuticle separately from the earthen vessel.
import {workshop,tau,unit,offset,scale,cross,lerp,sub,mix} from './workshop.mjs'
import {surf as S,role} from '../../src/native/materials.js'
import {ceramic,lathe,basket} from './vessels.mjs'
import {simplify} from '../people/wardrobe.mjs'
const {sin,cos,PI,pow,abs,min,max,sqrt}=Math
const gold=[0xffb42b,0xffcf4b,0xff9818,0xe88b19,0xf3a022,0xf97308,0xf5a316]
const herbs=[0x798334,0x5b7721,0x9bac55,0x669344,0xb6bd51,0x638136,0x55722e]
const pads=[0x7c933f,0x678542,0x76974f,0x82954d,0x769358,0x62834a,0x7d9351]
const blue=[0x7a913d,0x8da257,0x829249,0x657d49,0xa6a75c,0x83a169,0x5e8148,0x708d63,0x698461]
const dried=[0xb67c30,0xe49332,0xfecd66,0x94441c]
const rose=[0xd55268,0xe75449,0xbd425b,0x9a2b4b,0xb13340,0x932240]
const up=[0,1,0]
const around=t=>[sin(t),0,cos(t)]
const pt=(p,x,y,z)=>[p[0]+x,p[1]+y,p[2]+z]
function earthenware(g,p,r,h,type,color){
  if(type===0)basket(g,p,r,h,false,true)
  else ceramic(g,p,r,h,type,0,0,color)
  const lip=r*(type===2?.882:type===3?.701:.934)
  // A convex free-draining bed, pebbles mostly showing at its rim.
  const center=pt(p,0,h*.916,0)
  lathe(g,center,lip,h*.12,[[.973,0,.678],[.89,.421,.871],[.37,.687,.91],[.012,.713]],19,S.earth,0x907360,(u,v)=>[u*.707,v*.194])
  for(let i=0;i<25;i++){
    const k=g.r(.047,.913),base=offset(center,around(g.r(0,tau)),lip*sqrt(k))
    const t=g.r(.007,.021)
    base[1]+=h*.12*(.707-.313*k)
    g.tube([[...base,t,t*1.25],[...pt(base,t*.28,t*.52,-t*.32),t*.64,t*.8]],5,S.plain,g.pick([0x594436,0x9e8665,0x43352e,0x8e644d]),{end:true})
  }
  return center
}

// A midrib, not a camera-facing strip. Tint and curvature are coupled
// to position on the branch. The petiole stays attached in the wind.
function leaf(g,start,tip,width,rise,phase,color,flex=0,palm=false,tiny=false){
  const d=unit(sub(tip,start))
  const dir=unit(cross(d,abs(d[1])>.98?[1,0,0]:up))
  const crossBlade=unit(cross(dir,d))
  const edge=g.r(-.196,.213)
  const sway=mix(.739,1.31,g.r())
  const shape=(u,v)=>{
    const z=2*u-1
    const bow=sin(PI*v)
    const end=palm?.872+(.17*pow(.5+.5*cos(21*v+z*.811),2)):1.
    const vein=z*width*pow(abs(bow)+.00097,palm?.36:.69)*(1.-edge*z)
    const curl=(.492*cos(phase+3*v)+.124*sin(21*v+phase))*vein
    const waviness=.957+.062*sin(v*36+phase)
    const m=lerp(start,tip,v)
    m[1]+=rise*bow-.061*width*v*v
    const r=offset(m,dir,vein*end*waviness+.127*width*bow*sin(phase))
    return offset(r,crossBlade,curl-width*(.083*abs(z)+.192*z*z)*bow)
  }
  g.sheet(tiny?2:palm?8:4,tiny?4:palm?12:7,(u,v)=>{
    const gain=(.566+.473*sqrt(v)+.071*sin(11*v+phase))*(.883+.154*abs(2*u-1))
    return [shape(u,v),[4+u,v],gain,color,flex+.147*v*sway,1]
  },S.plain,color)
}
function head(g,base,d,r,shade,phase,wind){
  const x=unit(cross(d,[0,0,1])),y=unit(cross(x,d))
  const arm=a=>offset(scale(x,sin(a)),y,cos(a))
  // Little individual folded florets around a much darker disk.
  const core=offset(base,d,r*.397)
  g.tube([[...base,.463*r,.461*r,.559,wind],[...core,.741*r,.717*r,.951,wind],
    [...offset(core,d,.24*r),.33*r,.31*r,1.1,wind]],8,S.plain,shade,{end:true,up:x})
  for(let i=0;i<26;i++){
    const f=i/26
    const direction=phase+i*2.39996
    const A=arm(direction),B=arm(direction+PI*.5)
    const L=g.r(.911,1.156)*r
    const W=g.r(.217,.366)*r
    const yaw=g.r(-.59,.57)
    const pigment=g.r()<.71?shade:g.pick(gold)
    g.sheet(3,2,(u,v)=>{
      const q=2*u-1
      const p=offset(base,A,L*(.31+v*.707)*(1-.746*f))
      const reach=(.21+v*(.316+.721*f)+.281*sin(PI*v)+.163*q*q+.087*cos(9*q))*r
      const tab=offset(p,d,reach)
      return [offset(tab,B,W*(q+yaw*v)*(.676+v*.35)),[u,v],.667+.481*v,pigment,wind,1]
    },S.plain,pigment)
  }
}
function flowers(g,root,count,tall,scarlet=false){
  const {r,pick}=g
  const phase=r(0,6.28)
  for(let j=0;j<count;j++){
    const a=phase+2.39996*j
    const width=r(.197,.309)*sqrt((j+.2)/count)
    const h=tall*r(.82,1.194)*(1.-.36*j/count)
    const A=around(a),B=around(a+1.571)
    const stem=f=>{
      const p=offset(offset(root,A,width*(.121+.88*f**1.53)),B,width*.297*sin(f*5+j))
      p[1]+=h*f
      return p
    }
    const c=pick(herbs),wind=f=>.224*f*f
    const line=[]
    for(let i=0;i<=7;i++){
      const f=i/7,p=stem(f),w=.0096-.006*f
      line.push([...p,w,w,.66+f*.41,wind(f)])
    }
    g.tube(line,5,S.plain,c)
    const total=scarlet?13:10
    for(let k=0;k<total;k++){
      const f=r(.13,.158)+k/total*(scarlet?.573:.747)
      const start=stem(f)
      const angle=a+2.41*k+r(-.27,.24)
      const reach=r(.11,.267)*(1.-.743*f)
      const tip=offset(start,around(angle),reach)
      tip[1]+=reach*r(-.59,.582)
      const hue=pick(herbs)
      if(scarlet)leaf(g,start,tip,reach*r(.152,.281),reach*.376,angle,hue,wind(f))
      else{
        // Narrow paired leaflets of a pinnate leaf.
        const A=around(angle+1.571)
        g.tube([[...start,.0022,.002,.77,wind(f)],[...tip,.0013,.0013,1.,wind(f)+.12]],3,S.plain,c)
        for(let l=0;l<7;l++){
          const t=.181+l*.119
          const from=lerp(start,tip,t)
          const to=offset(lerp(start,tip,min(1,t+.201)),A,(l%2?1:-1)*reach*(.321-.168*t))
          leaf(g,from,to,.067*reach,.054*reach,l+angle,hue,wind(f)+.12*t,false,true)
        }
      }
    }
    if(!scarlet){
      const direction=unit(offset(up,A,r(.18,.66)))
      head(g,stem(1.),direction,r(.039,.071),pick(gold),a,wind(1))
    }else{
      const hue=pick(rose)
      for(let k=0;k<27;k++){
        const t=.649+.334*k/27,b=stem(t)
        const q=around(a+2.39*k)
        const w=r(.013,.028)*(1-.63*k/27)
        const reach=r(.21,.36)*h*(1-.857*k/27)
        const end=offset(b,q,reach*.478)
        end[1]+=reach
        const half=offset(lerp(b,end,.573),q,.011)
        g.tube([[...b,w*.373,w*.3,.61,wind(t)],[...half,w,w*.82,.91,wind(t)+.03],[...end,.003,.003,1.07,wind(t)+.05]],5,S.plain,hue,{facets:.291})
      }
    }
  }
}
function nopal(g,root){
  const {r,pick}=g
  function segment(p,lean,yaw,w,h,children,depth){
    const a=around(yaw)
    const b=around(yaw+PI*.5)
    const axis=unit(offset(up,a,lean))
    const across=unit(cross(b,axis))
    const hue=pick(pads)
    function shape(u,v){
      const radial=pow(max(.0001,sin(PI*v)),.49)*(.719+.41*v)
      const x=w*radial*cos(u*tau)
      const z=w*.246*radial*sin(u*tau)
      return offset(offset(offset(p,axis,h*v),across,x),b,z+.016*sin(v*4.+yaw)*sin(PI*v))
    }
    g.sheet(18,14,(u,v)=>[shape(u,v),[6+u,v],.707+.296*sqrt(v)+.052*cos(6*u+9*v),hue,.014*depth,1],S.plain,hue)
    for(let i=0;i<47;i++){
      const a=g.r(),v=.096+.836*(i+.173)/47
      const pos=shape(a,v),dir=unit(sub(pos,offset(p,axis,h*v)))
      const tip=offset(pos,dir,r(.003,.008))
      g.tube([[...pos,.0039],[...tip,.0016]],4,S.plain,pick([0xd1c492,0xd6a75b,0xc7ad76]),{end:true})
    }
    for(let j=0;j<children;j++){
      const flip=j%2?1:-1
      const base=shape(j%2?.023:.518,.836)
      segment(offset(base,axis,-.031),flip*r(.457,1.376),yaw+r(-.64,.39),w*r(.694,.899),h*r(.737,.938),depth===0&&j===1?2:0,depth+1)
    }
    if(children)return
    for(let k=0;k<4;k++){
      const u=k*.473+r(0,.133)
      const v=.774+k*.058
      const p=shape(u,v)
      const n=unit(offset(axis,across,cos(tau*u)*.73))
      const b=offset(p,n,.044)
      const c=offset(b,n,.029)
      g.tube([[...p,.014],[...b,.028],[...c,.018],[...offset(c,n,.002),.011]],9,S.plain,pick(rose),{end:true})
      g.tube([[...c,.013],[...offset(c,n,.008),.01]],6,S.plain,pick(dried),{end:true})
    }
  }
  segment(root,.19,.597,.133,.419,2,0)
  segment(pt(root,.096,0,.074),.639,1.86,.114,.327,1,0)
}

function maguey(g,root){
  const {r,pick}=g
  for(let i=0;i<23;i++){
    const t=i/23,angle=i*2.39996
    const outward=around(angle),side=around(angle+PI*.5)
    const reach=(.119+.449*t)*r(.871,1.116)
    const h=(.781-.71*t)*r(.87,1.14)
    const breadth=(.046+.052*t)*r(.841,1.137)
    const bend=r(.098,.227)
    const tint=pick(blue)
    function point(u,v){
      const z=2*u-1
      const w=breadth*(.59+.311*sin(v*4.02))*pow(1.-v,.57)
      const p=offset(offset(root,outward,reach*(.092+.908*pow(v,1.237))),side,w*z)
      p[1]+=h*v+sin(v*PI)*bend+.33*w*z*z
      return p
    }
    g.sheet(6,12,(u,v)=>[point(u,v),[4+u,v],.57+.634*sqrt(v),tint,v*.063,1],S.plain,tint)
    for(const edge of [0,1])for(let j=1;j<16;j++){
      const f=j/17
      const foot=point(edge,f)
      const tip=pt(offset(foot,side,(edge?1:-1)*r(.003,.008)),0,.006,0)
      g.tube([[...foot,.0026],[...tip,.0005]],3,S.plain,pick([0xe1cd88,0x994827]))
    }
    const end=point(.5,1.)
    const dir=unit(sub(end,point(.5,.939)))
    g.tube([[...end,.0043],[...offset(end,dir,.028),.0007]],5,S.plain,0x6e4625)
  }
}

function planter(kind){
  const g=workshop(7289341+kind*847)
  switch(kind){
    case 0:nopal(g,earthenware(g,[0,0,0],.328,.296,2,0xe9ac72));break
    case 1:flowers(g,earthenware(g,[0,0,0],.271,.293,0),8,.733,true);break
    case 2:flowers(g,earthenware(g,[0,0,0],.268,.265,3,0xe6bc96),12,.593);break
    case 3:maguey(g,earthenware(g,[0,0,0],.298,.247,2,0xd4926c));break
    case 4:{
      const base=earthenware(g,[0,0,0],.307,.342,0)
      const {r,pick}=g
      for(let i=0;i<6;i++){
        const q=around(2.4*i)
        const A=around(2.4*i+1.57)
        const span=r(.463,.767)
        const p=f=>{
          const at=offset(offset(base,q,span*f),A,.059*sin(6*f))
          at[1]+=sin(PI*f)*.108-.301*f**3
          return at
        }
        g.tube(Array.from({length:13},(_,j)=>[...p(j/12),.0094-.003*j/12]),6,S.plain,pick(herbs))
        for(let k=0;k<7;k++){
          const f=.117*(k+1),b=p(f),a=offset(b,A,k%2?.071:-.071)
          a[1]+=r(.026,.117)
          g.tube([[...b,.005],[...a,.003]],5,S.plain,pick(herbs))
          const tip=offset(offset(a,q,r(.137,.218)),A,k%2?.128:-.128)
          tip[1]-=r(.029,.116)
          leaf(g,a,tip,r(.074,.117),r(.039,.08),f*5+i,pick(herbs),0,true)
        }
        if(i%3)head(g,pt(p(.771),0,.054,0),unit(offset(q,up,1.4)),.047,pick(gold),i,.078)
      }
    }
  }
  return g.finish()
}
// The flower stems and all the petals occupy much less area than the
// tub, but their silhouette is the part still visible from a long way off.
// Represent them as a few shoots and flower masses sharing one footprint.
function distant(i){
  const g=workshop(32151+1841*i)
  const h=[.296,.293,.265,.247,.342][i],r=[.328,.271,.268,.298,.307][i]
  const body=[0xc38346,0xbf915c,0xd29860,0xbc7948,0xc19762][i]
  lathe(g,[0,0,0],r,h,[[.67,.001,.58],[.99,.84],[.938,.986],[.058,.94,.413]],8,S.plain,body,(u,v)=>[u,v])
  const n=[6,9,9,14,10][i]
  for(let j=0;j<n;j++){
    const f=j/n
    const a=around(2.39996*j),b=around(2.39996*j+1.57)
    const height=[.833,.699,.717,.771,.271][i]*(1.-f*[.64,.36,.51,.901,1.38][i])
    const span=[.489,.279,.283,.519,.771][i]*sqrt(f)
    const q=offset([0,h*.782,0],a,.126)
    const reach=offset([0,h+height,0],a,span)
    const width=[.116,.089,.087,.079,.119][i]
    const mid=pt(lerp(q,reach,.533),0,i>2?.091:0,0)
    const tint=g.pick(i===0?pads:i===3?blue:herbs)
    g.sheet(1,2,(u,v)=>{
      const p=v===0?q:v===1?reach:mid
      const r=v===.5?1:v===1?(i===3?.047:.46):.28
      return [offset(p,b,width*(u*2-1)*r),[4+u,v],.56+.513*v,tint,v*.107,1]
    },S.plain,tint)
    if(i===1||i===2){
      const d=pt(reach,0,-.06,0)
      const k=pt(reach,0,.027,0)
      g.tube([[...d,.043],[...k,.026]],3,S.plain,g.pick(i===1?rose:gold),{end:true})
    }
  }
  return g.finish()
}
export function planters(mesh){
  for(let i=0;i<5;i++){
    const m=planter(i),name='yard_tub'+i
    mesh(name,m,S.plain,role.plant)
    mesh(name+'L',simplify(m,927),S.plain,role.plant)
    mesh(name+'D',distant(i),S.plain,role.plant)
  }
}
