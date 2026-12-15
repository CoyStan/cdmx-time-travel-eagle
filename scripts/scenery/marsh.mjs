import {surf as S,role} from '../../src/native/materials.js'
import {workshop,colors,offset,sub,scale,tau,unit,lerp,cross,mix} from './workshop.mjs'
import {simplify} from '../people/wardrobe.mjs'
const {sin,cos,exp,max,min,abs,sqrt,PI,round,pow,hypot}=Math
const olive=[0x77803b,0x646a2a,0x63803b,0x778a42,0x4a612b,0x979537,0x737032,0x526336]
const straw=[0xaa7c37,0xb7944b,0x844e22,0xc39e51,0x906332,0xaa8538,0xb6894e]
const sedge=[0x9f973f,0x6c7b48,0x5e7836,0x477137,0x607538,0x7e984c,0x6d7b36]
const lily=[0x487632,0x598443,0x5c7a3e,0x6f8932,0x34702e,0x758334,0x617139]
const dead=[0xaf8539,0x94683a,0x732915,0x82361c]
const down=[0x86401c,0x8d5729,0x6f341a,0xaf793f]
const yellow=[0xf9c323,0xfed457,0xffe471,0xffdf43,0xffb326]
const seeds=[0xd89529,0xffb420,0xb9620b,0xe9970d]
const spoke=a=>[cos(a),0,sin(a)]
const leafUV=(u,v,blade)=>[(blade+.052+.896*u)/4,.508+.483*v]
// Follow the tangent of a stressed stem around a circular bend. As it
// dries, the blade rolls, sags and finally folds at a local kink.
function rush(g,base,a,h,w,angle,style,kink=0,dead=false){
  const {r,pick}=g
  const dir=spoke(a),across=spoke(a+PI*.5)
  const hue=pick(dead?straw:style?olive:sedge)
  const twist=r(-1.48,1.26),fold=r(.13,.686),side=r(-.153,.194)
  const start=r(.011,.31),cut=dead&&g.chance(.34)?r(.41,.82):1
  const y0=r(-.107,-.046),blade=r(0,4)|0
  const rows=angle>1.24?10:7
  g.sheet(2,rows,(u,v)=>{
    const t=v*cut
    let x=0,y=0
    for(let k=0;k<6;k++){
      const f=(k+.5)/6*t
      const theta=start+angle*(.681*f*f+.319*f)+kink*max(0,1-exp(-27*max(0,f-.718)))
      x+=sin(theta);y+=cos(theta)
    }
    const distance=h*t/6
    const q=offset(offset(base,dir,x*distance),across,side*h*t*t)
    q[1]+=y0+y*distance
    const dx=(u-.5)*w*max(.006,1-t**3)*(.797+.239*sin(t*PI))
    const turn=twist*t*t
    const mid=fold*abs(dx)
    const horizontal=offset(offset(q,across,dx*cos(turn)),dir,mid+dx*sin(turn))
    const gain=mix(.204,1.18,sqrt(v))*(1.-.167*abs(u-.57))
    return [horizontal,leafUV(u,t,blade),gain,hue,t]
  },S.marsh,hue)
}
function club(g,p,tall,thin){
  const {r,pick}=g
  const x=r(-.142,.17),z=r(-.128,.103)
  const center=t=>[p[0]+t*x*(.57+.43*t),p[1]+t*tall,p[2]+t*z]
  const size=r(.0046,.0091)*(thin?.841:1)
  const stem=[-.11,.12,.66,.879,1.08].map((t,k)=>[...center(t),size*(1.11-.69*t),size*(1.17-.78*t),.442+t*.63,t])
  g.tube(stem,4,S.plain,pick(olive),{end:true})
  if(thin){
    for(let i=0;i<6;i++){
      const a=i*tau/6
      const v=offset(center(.921),spoke(a),r(.026,.054))
      const q=offset(v,[0,r(.009,.124),0])
      g.tube([[...center(.893),.0024,.0024,.72,.9],[...v,.005,.005,1,.93],[...q,.002,.001,.82,1]],3,S.plain,pick([0xac8139,0x957234,0xbf9b53]))
    }
  }else{
    const width=r(.012,.023),h=r(.124,.206)
    const cob=[[1-h,.63],[1-h*.91,.943],[1-h*.6,1],[.974,.923],[.999,.42],[1,.051]]
    g.tube(cob.map(([t,w])=>[...center(t),w*width,w*width,r(.877,1.043),t]),6,S.plain,pick(down),{facets:.158,end:true})
  }
}
function stand(k){
  const g=workshop(1730047+k*675),{r,chance,pick}=g
  const count=[11,9,8,10,10,12][k]
  const stalk=k===1||k===4,flat=k===3
  for(let j=0;j<count;j++){
    const a=2.4*j+r(-.711,.633),radial=sqrt(j/count)
    const p=[.387*radial*cos(a),-.019,.311*radial*sin(a)]
    const h=r(.772,1.289)*(1.21-.64*radial*radial)
    const group=round(r(4.27,7.11))
    for(let i=0;i<group;i++){
      const dry=flat||chance(.247)
      const t=i/group,dir=a+t*tau+r(-.64,.672)
      const length=h*r(.694,1.28)*(dry?.823:1)
      const width=stalk?r(.018,.032):r(.015,.043)
      const lean=r(.037,.69)+radial*t*.63+(dry?r(.45,1.51):0)
      rush(g,p,dir,length,width,lean,k%2,dry?r(.247,1.7):0,dry)
    }
    if(!flat&&chance(stalk?.643:.163))club(g,p,h*r(1.12,1.51),!stalk)
  }
  // Wind-flattened leaves at the low-water line.
  for(let j=0;j<11;j++){
    const p=[r(-.361,.361),.069,r(-.289,.327)]
    rush(g,p,r(0,tau),r(.27,.58),r(.011,.027),r(1.27,2.48),1,.936,true)
  }
  return g.finish()
}

// Nymphaea mexicana. The sinus is modelled, the radial veins follow
// the sheet and each whorl of petals tips further up towards the centre.
function pad(g,p,r,color){
  const {r:pick}=g
  const phase=pick(0,tau),gap=pick(.067,.244)
  const wrinkle=pick(.004,.027)
  const aspect=pick(.819,1.046)
  g.sheet(43,5,(u,v,i,j)=>{
    const a=mix(gap,tau-gap,u),t=a+phase
    const outer=1-.027*cos(5*t)+.021*sin(9*a)+.012*cos(19*t)-.153*exp(-(((a-PI)/.78)**2))
    const d=.014+.986*v
    const m=r*d*outer
    const rise=(.004*r+.011*m+.015*sqrt(r)*v*v)*(.181+.49*sin(7*t)+cos(3*t))
    const z=m*cos(t)+d*.121*r*cos(phase)
    const lift=wrinkle*exp(-min(i,43-i))*v
    const q=[p[0]+m*sin(t)*aspect,p[1]+rise+lift,p[2]+z]
    return [q,[.5+.471*d*sin(a+phase*.51),.25+.231*d*cos(a+phase*.51)],.686+.263*v+.061*sin(5*t)]
  },S.marsh,color)
  g.tube([[p[0]+.023,-.361,p[2]+.043,.002],[p[0]-.021,-.106,p[2]+.037,.0023],[...p,.0027]],4,S.plain,0x485331)
}
function flower(g,p,s){
  const {pick,r}=g
  g.tube([[p[0]-.014,-.326,p[2]-.026,.0048],[p[0],.002,p[2],.0057],[...p,.0065]],5,S.plain,pick(olive))
  for(let k=0;k<4;k++){
    const n=[6,8,9,7][k],length=s*[.053,.063,.052,.047][k]
    for(let i=0;i<n;i++){
      const a=(i/n+.681*k)*tau+r(-.057,.072)
      const dir=spoke(a),right=spoke(a+PI*.5)
      const width=length*r(.316,.497)
      const lift=[.031,.268,.554,1.061][k]+r(-.091,.076)
      g.sheet(4,6,(u,v)=>{
        const f=u-.5,t=lift+.37*v
        const w=width*(.05+.96*sin(PI*v)**.739)
        const q=offset(offset(p,dir,.0067+v*length*cos(t)),right,w*f)
        q[1]+=v*length*sin(t)+abs(f)*w*.432
        return [q,[u,.36*v],.416+.759*v]
      },S.harvest,k?pick(yellow):pick([0xabbd45,0xbfc541,0x8e9f35]))
    }
  }
  for(let i=0;i<17;i++){
    const theta=i*tau*.618033
    const tip=offset(p,spoke(theta),.0096*s*sqrt(i/17))
    tip[1]+=s*r(.019,.032)
    g.tube([[...p,.0011],[...tip,.0019],[...offset(tip,[0,.004,0]),.00093]],3,S.plain,pick(seeds))
  }
}
function flotilla(index){
  const g=workshop(870811+index*4647),{r,pick,chance}=g
  const pads=[],bloom=index===0||index===3,flowerSize=r(.971,1.4)
  if(bloom)pads.push([0,0,.067*flowerSize])
  for(let j=0;j<28&&pads.length<9;j++){
    const x=r(-.518,.528),z=r(-.419,.428),radius=r(.054,.219)
    if(pads.some(([a,b,w])=>hypot(x-a,z-b)<.882*(radius+w)))continue
    pads.push([x,z,radius])
    pad(g,[x,r(.0024,.006),z],radius,pick(chance(.19)?dead:lily))
  }
  if(bloom)flower(g,[0,.029,0],flowerSize)
  return g.finish()
}
function strands(variant){
  const g=workshop(1847151+variant*885),{r,pick}=g
  const n=variant?4:8
  for(let i=0;i<n;i++){
    const a=r(-.684,.69),b=r(-.287,.31)
    const theta=r(-.71,.734),dir=spoke(theta)
    const length=r(.083,.438)
    const sag=r(-.021,.024)
    const loc=[a,.0027,b]
    const path=[0,.191,.41,.738,1].map((t,j)=>{
      const p=offset(loc,dir,t*length)
      p[1]+=sag*sin(t*PI)
      p[0]+=.0237*sin(PI*t)
      return [...p,j===4?.0019:.0042]
    })
    g.tube(path,4,S.plain,g.pick([0x876344,0xb89c63,0x917957,0x93784b]))
  }
  for(let i=0;i<66;i++){
    const a=r(-.711,.693),b=r(-.427,.381)
    const points=r(1,7)
    for(let j=0;j<points;j++){
      const length=r(.0023,.0112),theta=r(0,tau)
      const d=spoke(theta),s=spoke(theta+PI/2)
      const x=a+r(-.069,.062),z=b+r(-.095,.089)
      const p=[x,r(.0014,.0058),z]
      const color=g.chance(.147)?pick(straw):pick(lily)
      const point=(dx,dz,height)=>{
        const q=offset(offset(p,d,dx*length),s,dz*length)
        q[1]+=height*length
        return q
      }
      const c=g.point(point(0,0,-.079),[0,1,0],[.5,.5],S.plain,color,.532)
      for(let j=0;j<6;j++){
        const a=j*PI/3,dx=cos(a),dy=.78*sin(a)
        g.point(point(dx,dy,.129*dx+.13),[0,1,0],[.5+dx,.5+dy],S.plain,color,.814+.181*dx)
        g.index.push(c,c+1+j,c+1+(j+1)%6)
      }
    }
  }
  return g.finish()
}
export function wetlands(mesh){
  for(let i=0;i<6;i++){
    const geo=stand(i),id='edgeRush'+i
    mesh(id,geo,S.marsh,role.rush)
    mesh(id+'M',simplify(geo,413),S.marsh,role.rush)
    mesh(id+'F',simplify(geo,82,true),S.marsh,role.rush)
  }
  for(let i=0;i<5;i++){
    const geo=flotilla(i),id='float'+i
    mesh(id,geo,S.marsh,role.afloat)
    mesh(id+'M',simplify(geo,296),S.marsh,role.afloat)
  }
  for(let i=0;i<2;i++)mesh('rafts'+i,strands(i),S.plain,role.afloat)
}
