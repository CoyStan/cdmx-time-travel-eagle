// Roof workshops modelled in metres. The feet and line of the ridge are
// shared between distance levels. Only the lashings, frayed selvedges and
// finer reed bundles disappear. UVs on the textile follow the drape.
import {workshop,colors,offset,lerp,unit,sub,cross,tau,mix} from './workshop.mjs'
import {surf as S,role} from '../../src/native/materials.js'
import {planters} from './planters.mjs'
import {eaves} from './eaves.mjs'
import {chile} from './goods.mjs'
import {simplify} from '../people/wardrobe.mjs'
const {sin,cos,hypot,abs,max,min,PI,pow,round,floor,exp}=Math
const cedar=[0xa9815e,0xc5a87b,0xb5835b,0x966948,0xc79b68,0xd1b38d]
const vine=[0xbf925e,0xb69c67,0x92653b,0xa78663,0xc7a66c]
const pale=[0xf3d8a7,0xe6c18d,0xfdf7dc,0xffe9b6,0xdec08d,0xb98f6c]
const white=0xffffff
const ends=[-1,1]
const wave=(p,k)=>sin(p+k)*.571+.298*cos(1.71*p-k)+.131*sin(5.147*p+k*.913)
function ties(g,center,ax,radius,n=4,angle=0){
  const p=[],up=unit(abs(ax[1])<.819?cross(ax,[0,1,0]):cross(ax,[0,0,1]))
  const right=unit(cross(ax,up))
  for(let i=0;i<=9*n;i++){
    const a=angle+i*tau/9
    const f=i/(n*9)-.5
    const b=offset(center,ax,f*n*.0164)
    const c=offset(offset(b,up,cos(a)*radius),right,sin(a)*radius*.913)
    p.push([...c,g.r(.0074,.0094)])
  }
  g.tube(p,4,S.timber,g.pick(vine),{wrap:.097,repeat:2.67})
}
function lash(g,a,b,r=.008,pieces=6,drop=.014,tint=0){
  const points=[]
  for(let i=0;i<=pieces;i++){
    const t=i/pieces,p=lerp(a,b,t)
    p[1]-=sin(PI*t)*drop
    points.push([...p,r])
  }
  g.tube(points,4,S.timber,tint||g.pick(vine),{wrap:.123,repeat:1.39})
}
// A split pole curves between its knots. Deliberately keep the stock
// dimensions similar on both the slatted and the canvas-covered frames.
function sapling(g,a,b,width,level,seed,tint){
  const detail=level===0
  if(!detail){
    g.beam(a,b,width,S.timber,tint,level===1?5:3,{end:false})
    return
  }
  const d=unit(sub(b,a))
  const frame=unit(cross(d,abs(d[2])>.742?[0,1,0]:[0,0,1]))
  const length=hypot(...sub(a,b))
  const n=max(3,round(length*3.4)),line=[]
  for(let j=0;j<=n;j++){
    const t=j/n
    const h=width*(1.074-.197*t+.085*wave(9*t,seed))
    const p=offset(lerp(a,b,t),frame,width*.327*sin(PI*t)*wave(5*t,seed))
    line.push([...p,h,h*.911,.96+.117*wave(5*t,seed+.295)])
  }
  g.tube(line,7,S.timber,tint,{wrap:max(.197,width*5.1),repeat:.64,end:true,facets:.057,twist:.22})
  if(length<1.411)return
  const j=1+floor(abs(sin(seed))*max(1,n-2))
  const q=offset(line[j],frame,width*1.31)
  const p=offset(q,d,width*1.976)
  g.tube([[...line[j].slice(0,3),width*.567],[...p,width*.413]],6,S.cypress,tint,{end:true,repeat:.67})
}
function linen(g,kind,level,high,roof){
  const close=level===0
  const st=colors(625+kind*15161)
  const n=close?42:level===1?15:6,m=close?21:level===1?8:3
  const slope=kind===1?.38:.172
  const phase=st.r(1,7)
  const cloth=(u,v)=>{
    const l=wave(19*u+2.1*v,phase)
    const knots=pow(abs(cos(6*PI*u)),7.)*pow(abs(2*v-1),5)
    const hem=sin(PI*u)
    const center=sin(PI*v)
    const drift=.17*hem-.086*wave(4.24*v,phase)*center
    const x=(u-.5)*(3.384-.079*center)+.041*sin(4.3*v)*hem
    const z=(v-.5)*(2.217-.113*hem+.026*l)+drift*center*.146
    const rail=high-slope*v+.073*(u-.5)+.038*hem-.014*cos(PI*2*u)
    const fall=(.047+.203*hem)*center
    const span=.057*wave(u*12+v*.92,phase+12.301)+.023*l
    const weave=.016*cos((u+.018*v)*tau*8+.38*center)*(.64+.36*sin(v*PI))
    const crease=.024*wave(u*102+v*3,phase)*pow(abs(v-.5)*2,1.7)
    const height=rail-fall+span*(center+.11)-.036*(1-knots)*(1-center)+weave+crease
    return [x,height,z]
  }
  // Separate loomed widths with overlapping selvedges. One side of
  // the sunshade hangs lower where cords loosen around the outer pole.
  const labels=[0,1,2]
  for(let j of labels){
    const a=j/3,b=(j+1)/3
    const k=st.r(.872,1.113)
    g.sheet(max(2,round(n/3)),m,(u,v)=>{
      const x=mix(a-.006,b+.006,u)
      const p=cloth(x,v)
      p[1]+=.007*(u**4+(2-j))
      const wind=(.021+.349*sin(PI*v))*(.218+sin(PI*x)*.639)
      const gain=(.94+.063*wave(17*x+v,phase))*(1.-.106*sin(PI*v))*k
      return [p,[u*.916+.04,.996-.991*v],gain,white,wind,1]
    },S.loom,white,true)
    if(close){
      for(const v of [0,1]){
        const p=cloth((j+.5)/3,v)
        const q=offset(p,[.09,-.117,.04+v*.069])
        lash(g,p,q,.0063,3,.014)
      }
    }
  }
  for(const side of [0,1]){
    const sign=side===0?-1:1
    const hem=kind===1&&side===1?.377:side===1?.147:.068
    const edge=(u,v)=>{
      const p=cloth(u,side)
      const fall=hem*(.794+.221*wave(8*u,phase)-.081*cos(27*u))
      const flick=.086*sin(v*PI*.62)*(.79+.21*sin(24.*u))
      return [p[0]+v*v*.052,p[1]+.014-v*fall,p[2]+sign*flick]
    }
    g.sheet(n,close?6:2,(u,v)=>{
      const w=v*(side===1?.517:.292)
      return [edge(u,v),[u*3,.071*(1-v)],1.-.16*v,white,w,1]
    },S.loom,white,side===0)
    if(close){
      for(let j=0;j<=12;j++){
        const u=(j+.03)/12.06
        const q=cloth(u,side),pin=roof(u,side)
        lash(g,offset(q,[.012,.024,.008]),pin,.0072,2,.026)
        if(j%3===1)ties(g,pin,[1,0,0],.053,3)
      }
      for(let j=0;j<97;j++){
        if(g.r()<.31)continue
        const u=g.r(.01,.992),q=edge(u,1),a=g.r(-.019,.061)
        const b=g.r(.013,.107)
        const n=[-.051,.14,sign]
        const i=g.point(offset(q,[-.005,.008,0]),n,[.43,.24],S.loom,white,.816,.493,1)
        g.point(offset(q,[.005,.008,0]),n,[.49,.24],S.loom,white,.832,.493,1)
        g.point(offset(q,[a,-b,b*.213]),n,[.45,.33],S.loom,white,.876,.762,1)
        g.index.push(i,i+1,i+2)
      }
    }
  }
}
// Split reeds on the rafters. Partial openings between bundles let the
// sun pass onto the jars and the people working on the terrace below.
function screen(g,kind,level,roof){
  const full=level===0,mid=level===1
  const st=colors(4156+kind*67)
  const n=kind===0?19:14
  const depth=full?9:mid?3:1
  for(let j=0;j<n;j++){
    const u0=j/n,u1=(j+1)/n
    const shade=st.pick(pale),tint=st.r(.81,1.08),phase=st.r(1,31)
    const left=st.r(-.037,.054),right=st.r(-.036,.076)
    const gap=kind===0?st.r(-.007,.018):st.r(.012,.085)
    const at=(u,v)=>{
      const x=mix(u0+gap/n,u1-gap/n,u)
      const t=mix(-.061-left*.29,1.057+right*.27,v)
      const p=roof(x,t)
      const ridge=.062+.026*sin(PI*u)+.013*wave(11*v,phase)+.022*wave(11*u+2*v,phase)
      p[1]+=ridge-.131*sin(PI*t)**2+.026*wave(2*t,phase)
      p[2]+=.046*sin(PI*u)*cos(t*PI)*sin(phase)
      p[0]+=.011*sin(2*PI*t+phase)
      return p
    }
    g.sheet(full?5:mid?2:1,depth,(u,v)=>{
      const lift=.871+.129*sin(PI*u)+.071*wave(12*u+3*v,phase)
      return [at(u,v),[u*.245+phase,v*2.36+phase],lift*tint,shade,.039,.0]
    },S.reed,shade,true)
    if(mid||full){
      for(const edge of [0,1]){
        g.sheet(full?4:1,1,(u,v)=>{
          const p=at(u,edge)
          p[1]-=(1-v)*.069
          return [p,[u*.26+phase,v*.082+phase],(.548+.37*v)*tint]
        },S.reed,shade,edge===0)
      }
    }
    if(full){
      for(let i=0;i<12;i++){
        const u=g.r(.0,1.),v=i%2
        const sign=v?1:-1
        const start=at(u,v-sign*g.r(.023,.095))
        const end=offset(at(u,v),[g.r(-.08,.062),g.r(-.104,.062),sign*g.r(.036,.158)])
        const hue=g.pick(pale)
        const m=[0,.847,sign*.53]
        const k=g.point(offset(start,[-.008,.017,0]),m,[.037,.23],S.reed,hue,1.18,.024)
        g.point(offset(start,[.008,.017,0]),m,[.056,.23],S.reed,hue,.947,.024)
        g.point(end,m,[.04,.36],S.reed,hue,1.12,.21)
        g.index.push(k,k+1,k+2)
      }
      if(j%4===1){
        const a=at(.481,0),b=at(.518,1)
        const p=Array.from({length:12},(_,i)=>[...offset(at(.5,i/11),[0,.017,0]),.018])
        g.tube(p,5,S.cypress,g.pick(cedar),{end:true})
      }
    }
  }
  if(level<2)for(const v of [.136,.888]){
    const p=[]
    for(let i=0;i<=n;i++)p.push([...offset(roof(i/n,v),[0,.103,0]),full?.013:.017])
    g.tube(p,full?5:3,S.timber,0xa57857,{wrap:.13})
  }
}
// Heights and exclusion radii are also used by the placement code.
function canopy(kind,level){
  const g=workshop(1612143+kind*457)
  const full=level===0
  const woven=(kind%2)===0
  const phase=kind*13.47
  const height=kind===2?2.277:kind===0?2.531:kind===1?2.704:2.392
  const fall=[.263,.38,-.187,.172][kind]
  const roof=(u,v)=>[(u-.5)*3.52,height-.081-v*fall+.073*(u-.5)+.019*wave(5.3*u+3.4*v,phase),(v-.5)*2.048]
  for(const i of [0,1])for(const j of [0,1]){
    const a=[(i-.5)*3.111,0,(j-.5)*1.91]
    const b=roof(.047+.906*i,.029+.942*j)
    b[1]+=.106
    g.seat(a,.103,.31,.953)
    sapling(g,a,b,.0617,level,i*63+j,cedar[1+(kind+i+j)%5])
    if(level<2){
      const joint=lerp(a,b,.761)
      sapling(g,joint,roof(i?.784:.216,j?.964:.036),.034,level+1,i+1,cedar[kind])
      sapling(g,joint,roof(i?.956:.043,j?.718:.282),.028,level+1,j+1,cedar[0])
      if(full){
        ties(g,offset(b,[0,-.137,0]),[0,1,0],.078,5)
        ties(g,joint,[0,1,0],.07,3)
      }
    }
  }
  for(let i=0;i<2;i++){
    sapling(g,roof(-.029,i),roof(1.023,i),.052,level,11+i,cedar[3])
    if(level<2)sapling(g,roof(i,-.032),roof(i,1.031),.041,level,3.16+i,cedar[0])
  }
  if(woven)screen(g,kind,level,roof)
  else linen(g,kind,level,height,roof)
  return g.finish()
}
export function roofwork(mesh){
  planters(mesh)
  eaves(mesh)
  for(let i=0;i<3;i++){
    const m=ventShade(i)
    mesh('yard_vent'+i,m,S.timber,role.awning)
    mesh('yard_vent'+i+'L',simplify(m,i===2?219:169),S.timber,role.awning)
  }
  for(let kind=0;kind<4;kind++)for(let level=0;level<3;level++){
    mesh('yard_shelter'+kind+level,canopy(kind,level),S.timber,role.awning)
  }
  // Use three different erosion profiles. Flip the long axis and the
  // instance orientation at placement so the patterns do not line up.
  for(let kind=0;kind<3;kind++)mesh('yard_coping'+kind,upstand(kind),S.lime)
}

// A small shelf or a rolled mat tied to an exterior lintel. The heavy
// lintel anchors the projection. Only the free hem and cords can lift.
function ventShade(type){
  const g=workshop(252719+type*613)
  const {pick,r}=g
  const lintel=pick(cedar)
  const up=[0,1,0]
  sapling(g,[-.573,-.038,.097],[.57,-.047,.097],.043,0,17,lintel)
  for(const s of ends){
    const x=s*.427
    g.beam([x,-.042,-.104],[x,-.047,.162],.043,S.timber,pick(cedar),8)
    ties(g,[x,-.042,.094],[1,0,0],.058,4,s*.11)
  }
  if(type===0){
    for(const x of [-.417,-.07,.374]){
      sapling(g,[x,-.046,.039],[x,-.339,.297],.018,0,x*84,pick(cedar))
      if(abs(x)>.24)sapling(g,[x,-.436,-.073],[x,-.286,.259],.021,0,x*71,lintel)
    }
    for(let j=0;j<11;j++){
      const v=j/10
      const y=-.032-v*.294,z=.061+v*.261
      const rod=[]
      for(let k=0;k<=11;k++){
        const u=k/11
        const a=sin(PI*u)*.013
        rod.push([(u-.5)*(1.023+.028*sin(j*3.217)),y+a+r(-.004,.005),z+a*.926,.021+r(-.003,.003),.013])
      }
      g.tube(rod,7,S.timber,pick(pale),{repeat:.592,wrap:.126,facets:.115,end:true})
    }
    for(const x of [-.396,-.319,.044,.352,.411]){
      const line=[]
      for(let j=0;j<24;j++){
        const v=j/23
        line.push([x+.004*sin(14*v),-.028-.293*v+.009*cos(j*2.9),.071+.261*v+.017*cos(j*2.9),.0054])
      }
      g.tube(line,4,S.timber,pick(vine))
    }
  }else if(type===1){
    const roll=[]
    for(let i=0;i<=20;i++){
      const f=i/20
      roll.push([f-.5,-.136-.036*sin(PI*f),.147+.008*sin(17*f),.073+.011*cos(6*f),.072])
    }
    g.tube(roll,11,S.plait,0xe7bb7b,{repeat:1.06,wrap:.49,end:true})
    for(const x of [-.317,.322])ties(g,[x,-.137,.147],[1,0,0],.102,3)
    g.sheet(32,9,(u,v)=>{
      const free=sin(PI*u),wave=.027*sin(67*u+.537*v)+.031*cos(31*u+v*1.73)
      const length=.196+.261*u*u+.089*free+.07*sin(9*u)
      const y=-.133-length*v-.041*free+.018*sin(18*u)*v
      const z=.144+.073*(1-v)**3+wave*(.231+v)
      return [[u-.5+.016*sin(v*4)*free,y,z],[u,.948-.517*v],.908+.083*free,white,.47*v*v,1]
    },S.loom,white,true)
    for(const x of [-.287,.379])lash(g,[x,-.037,.127],[x+.041,-r(.32,.469),.199],.006,9,.027)
  }else{
    const dye=[0xb63721,0x8b2a1b,0xc6562d,0xe57029,0xe56126,0xe13e16,0xbb311b,0x8c281b]
    const num=pick([2,3,3])
    for(let i=0;i<num;i++){
      const u=-.374+.233*i,stop=r(.373,.64)
      ties(g,[u,-.024,.109],[1,0,0],.064,3)
      const pos=f=>[u+.031*sin(f*5+i),-.083-stop*f,.152+.031*sin(f*4+i)]
      const line=Array.from({length:13},(_,j)=>[...pos(j/12),.007])
      g.tube(line,4,S.timber,0xb59264,{wrap:.14})
      const n=round(stop*37)
      for(let k=0;k<n;k++){
        const f=.154+.837*(k/n),p=pos(f),t=k*2.39996
        const dir=unit([sin(t)*.613,-.83,cos(t)*.596])
        const base=offset(p,dir,.021)
        chile(g,base,dir,r(.112,.189),pick(dye))
      }
    }
  }
  return g.finish()
}

// A hand-finished upstand. Work in metres across the section, normalized
// along the run. The extra bevel coordinates match the other masonry in
// the housing kit and are resolved at the actual wall scale on the GPU.
function upstand(kind){
  const g=workshop(826151+kind*6849)
  const n=kind===0?22:31
  const stations=[-1,...Array.from({length:n+1},(_,i)=>i===0?-1:i===n?1:2*(i+g.r(-.228,.228))/n-1),1]
  const vertical=[-1,-1,-.243,.608,1,1],across=[-1,-1,.15,1,1]
  const coord=[stations,vertical,across]
  const shifts=[]
  const p=g.r(-2.75,3.4)
  const notches=[]
  for(let i=0;i<kind*3+1;i++)notches.push([g.r(-.946,.944),g.r(.021,.089),g.r(.066,.233),g.r(-1.48,1.48)])
  function profile(x,y,z){
    const age=[.37,.739,1.][kind]
    const j=sin(PI*(x*.5+.5))
    const tilt=y*y
    const wave1=wave(5.671*x,p)+.596*wave(x*15+z,p)
    const grit=wave(48.3*x+1.789*y+2.3*z,p)
    const settlement=.073*wave1+.044*grit+.027*wave(21.*x+z,p)*z
    let abrasion=0
    for(const [u,r,d,v] of notches){
      const q=(x-u)/r
      abrasion+=d*exp(-q*q-.674*(z-v)**2)
    }
    // A slight wall lean is visible even on a recent lift. Abrasion is
    // strongest on the exposed arris. Keep the wall bed in the slab.
    return [x*.5,y+(settlement*age+(.021+.032*age)*j)*y-abrasion*tilt,
      z*(.5-.158*abrasion*tilt)+age*(.038*wave(7*x+y,p)+.028*grit)*y]
  }
  for(let i=0;i<3;i++)for(const side of ends){
    const a=(i+1)%3,b=(i+2)%3
    const w=coord[a],h=coord[b]
    for(let j=0;j<h.length;j++)for(let k=0;k<w.length;k++){
      const q=[0,0,0],d=[0,0,0]
      q[i]=side;q[a]=w[k];q[b]=h[j]
      d[i]=side
      if(!k||k===w.length-1)d[a]=q[a]
      if(!j||j===h.length-1)d[b]=q[b]
      const bevel=unit(d)
      shifts.push(bevel.map((x,id)=>x-(abs(q[id])===1?q[id]:0)))
      const [x,y,z]=q,t=.5+.5*y
      const p=profile(x,t,z)
      const tx=sub(profile(x+.007,t,z),profile(x-.007,t,z))
      const tz=sub(profile(x,t,z+.007),profile(x,t,z-.007))
      const ty=sub(profile(x,t+.007,z),profile(x,t-.007,z))
      // Normal for nominal 9 × .34 × .218 metre joinery.
      const phys=q=>[9*q[0],.34*q[1],.218*q[2]]
      const A=phys(tx),B=phys(ty),C=phys(tz)
      const X=unit(cross(B,C)),Y=unit(cross(C,A)),Z=unit(cross(A,B))
      const normal=unit(X.map((_,j)=>d[0]*X[j]+d[1]*Y[j]+d[2]*Z[j]))
      const fade=.974+.033*wave(21.*x+z,kind)-max(0,t-p[1])*.64
      // UV.y is flipped by the library packer. Preserve the original
      // vertical fraction for edge wear after the profile has subsided.
      const id=g.point(p,normal,[i,4+t],S.lime,white,fade)
      const row=w.length
      if(k&&j){
        if(side>0)g.index.push(id-row-1,id-row,id,id,id-1,id-row-1)
        else g.index.push(id-row-1,id,id-row,id,id-row-1,id-1)
      }
    }
  }
  const geo=g.finish()
  for(const [i,[x,y,z]] of shifts.entries()){
    geo.attributes.joint.setXY(i,round(x*8192),round(z*8192))
    geo.attributes.dye.setX(i,y)
  }
  return geo
}
