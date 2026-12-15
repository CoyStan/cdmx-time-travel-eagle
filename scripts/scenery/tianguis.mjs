import {ramadas} from './ramadas.mjs'
import {workshop,mix,unit,offset,tau} from './workshop.mjs'
import {surf as S,role} from '../../src/native/materials.js'
import {simplify} from '../people/wardrobe.mjs'
import {basket,ceramic,ring,coil} from './vessels.mjs'
import {produce,bouquet,cob,chile} from './goods.mjs'
import {mat,rolls} from './hearths.mjs'
const {sin,cos,PI,max,min,abs,pow}=Math
const straw=[0xbc8a4e,0xa77338,0xd39e57,0xf2bf6d,0x946239,0xf9d692]
const fibre=[0xf4cc83,0xc8853c,0xcaad82,0xb9823d,0xdab165]
const cloth=[0xf2d9ae,0xb7512c,0xe08b35,0x9e2d25,0x374353,0x315d53,0xfcecd3,0xd6c198,0xf5e0ad]
const wood=[0x986644,0xc18855,0xb77e4b,0xb59c6e,0xd2a06e,0xc8975e]
const seed=[0xe7bd57,0xe0a649,0xeda943,0xe6cb7b,0xc58839]
const color=(v,gain)=>v.map(x=>x*gain)
const band=(j,v)=>(j+.006+v*.988)/4
const uv=(j,u,v)=>[u,band(j,v)]
function rope(g,points,w=.007,c=g.pick(fibre),n=4){
  g.tube(points.map(p=>[...p,w]),n,S.plait,c,{repeat:.088})
}
// The low trestles are different lengths and heights. Split reed boards,
// transverse supports and loose petate edges are visible through the gaps.
function trestle(g,x,y,z,width,depth,pattern=0){
  g.stock?.(null)
  const {pick,r,beam,tube,sheet}=g
  const p=(u,h,v)=>[x+width*u,h,z+depth*v]
  if(y>.17){
    for(const u of [-.42,.42]){
      for(const v of [-.38,.38]){
        const a=p(u*1.057,.001,v*1.12),b=p(u,y-.042,v)
        tube([[...a,.055],[...b,.048]],7,S.timber,pick(wood),{end:true})
        g.seat(a,.082,y)
      }
      beam(p(u,y-.088,-.49),p(u,y-.088,.49),.055,S.timber,pick(wood))
    }
    for(const v of [-.416,.416])beam(p(-.478,y-.161,v),p(.478,y-.161,v),.036,S.timber,pick(wood))
    for(let i=0;i<12;i++){
      const v=(i-5.5)/12,h=y+r(-.031,-.036)
      const w=depth*r(.038,.041)
      tube([[...p(r(-.513,-.499),h,v),.031,w],[...p(.033,h-.009,v),.028,w],[...p(r(.497,.51),h,v),.036,w]],6,S.reed,pick(straw),{end:true})
    }
  }
  mat(g,[x,y-.004,z],width+.036,depth+.071)
  if(!pattern)return
  const trim=pick(cloth)
  sheet(29,18,(u,v)=>{
    const rim=max(0,v-.71)/.29
    const q=p((u-.5)*.954,.029+y+.005*sin(21*u-3*v)-rim*min(.271,y-.047)*(.953+.08*sin(u*39)),min(.536,1.32*v-.384))
    q[0]+=.021*sin(v*7+u*6)
    q[2]+=.009*cos(v*11+u*7)+rim*(.041*sin(22*u)+.014*sin(73*u)+.038)
    return [q,uv(pattern-1,2*u,v),1-.095*sin(u*32),undefined,.167*rim,0]
  },S.brocade,trim,true)
}
function folded(g,x,y,z,w,d,h,j,k){
  g.stock?.('folds',[x,y,z],w*.5,h*j)
  const {r,pick,sheet}=g
  // Side and top are a continuous surface. A rolled hem on the front
  // breaks up the silhouette of each bundle of fabric.
  for(let i=0;i<j;i++){
    g.load?.('cloth')
    const tint=pick(cloth)
    const height=h*r(.87,1.21)
    const style=pick([0,1,2,3])
    const a=r(-.116,.111),s=sin(a),c=cos(a),off=r(-.052,.051)
    const shape=(u,v,q=0)=>{
      const x0=(u-.5)*w,b=v*PI*2
      const depth=.5*d*pow(abs(cos(b)),.36)*Math.sign(cos(b))
      const rise=height*(.49+.5*pow(abs(sin(b)),.49)*Math.sign(sin(b)))
      const lift=.009*sin(4*u+v)+.006*cos(13*u-6*v)
      const p=[x+off+x0*c+depth*s,y+rise+lift,z+depth*c-x0*s+.006*sin(u*9)]
      return [p,uv(style,u,v),.814+.129*sin(b)]
    }
    sheet(9,16,shape,S.brocade,tint)
    for(const edge of [0,1]){
      const side=shape(edge,.25)[0],center=[side[0],y+height*.5,side[2]]
      sheet(16,1,(u,v)=>{
        const [p]=shape(edge,u)
        return [v?p:center,uv(style,.62,.05+u*.17),v?.82:.4]
      },S.brocade,tint,!edge)
    }
    const path=Array.from({length:13},(_,n)=>[...offset(shape(n/12,.014)[0],[0,.006,.004]),.0061])
    g.tube(path,4,S.plain,pick(straw))
    y+=height*.962
  }
}
// Local strings of dried peppers and yellow maize. The load bends the
// cord. Each cob hangs by its own stem, never pasted on a rectangle.
function festoon(g,center,w,y,d,type){
  g.stock?.('cord',[center,y,-1.673],w,.01)
  const {pick,r,chance}=g
  const p=u=>[center+(u-.5)*w,y-sin(PI*u)*d+.021*u,-1.673+.061*sin(3*u)]
  const path=Array.from({length:17},(_,i)=>p(i/16))
  rope(g,path,.012)
  for(const side of [0,1])rope(g,[p(side),offset(p(side),[0,2.17-y,.069])],.0073)
  const n=type===0?9:6
  for(let i=0;i<n;i++){
    const v=(i+.5)/n,q=p(v),size=r(.147,.394)
    g.stock?.('strand',q,.02,size)
    const stem=offset(q,[r(-.021,.03),-size,.062])
    rope(g,[q,stem],.0051)
    if(type===0){
      for(let k=0;k<3;k++){
        g.load?.('cob')
        const pt=offset(stem,[0,.076*k,0])
        cob(g,pt,[r(-.448,.413),-1.,.147+k*.28],r(.211,.304),r(.028,.043),pick(seed),k===0)
      }
    }else{
      for(let k=0;k<17;k++){
        g.load?.('chile')
        const a=k*2.397
        const pt=offset(stem,[0,.028*k-.091,0])
        chile(g,pt,[.689*cos(a),-.68+.269*sin(k),.628*sin(a)],r(.096,.166),pick([0xe64b1c,0xbf2311,0x96281a,0xc72d0a,0xc84928]))
      }
    }
  }
}
function lengths(g){
  // Lengths being shown against the rear rail. A few have been taken
  // down and folded. Leave a gap between the loose and bundled pieces.
  const {pick,r,sheet,tube}=g
  const start=[-1.969,-1.31,-.441,.348,1.169,1.825]
  const width=[.671,.644,.903,.751,.68,.555]
  const tones=[0xad6842,0xab6855,0x9d4135,0x7f8057,0x325d59,0x566271,0xdca762,0xffdfb7]
  const h=[1.44,1.524,1.091,.727,1.646,1.167]
  for(let i=0;i<6;i++){
    const tint=pick(tones)
    const pattern=[1,0,2,0,1,3][i],k=r(0,6.28)
    const pinch=i===1||i===4
    const length=h[i]
    const origin=start[i],w=width[i]
    g.stock?.('curtain',[origin,2.193,-1.54],w*.5,length)
    const pt=(u,v)=>{
      const f=sin(v*PI*.717)
      const take=pinch?pow(f,5):.071*f
      const pleat=sin(21*u+k+v*.76)+.36*cos(39*u+k-v*1.31)
      const x=origin+(u-.5)*w*(1.-.811*take)-.12*f*cos(k)+.035*pleat*v
      const z=-1.54+.062*pleat*(1.-.428*take)+.024*cos(5*u-k+v)+.104*v*cos(k)
      const y=2.193+x*.002-v*length+.109*v*(u-.5)*cos(k*2.)+(.047*cos(u*11+k)-.023*sin(u*17-v))*(v+.086)
      return [x,y,z]
    }
    sheet(32,18,(u,v)=>{
      const pli=pinch?Math.abs(v-.69):1.
      const flutter=v*.368*min(1,.054+3.48*pli)
      const gain=.84+.177*cos(21*u+v+k)
      return [pt(u,v),uv(pattern,.316*u,v),gain,tint,flutter,1]
    },S.brocade,tint,true)
    const rim=Array.from({length:27},(_,j)=>[...offset(pt(j/26,1),[0,.004,.007]),.006,.006,.91,.368])
    tube(rim,4,S.loom,0xd3ae79)
    if(pinch){
      const [x,y,z]=pt(.5,.69)
      const path=Array.from({length:36},(_,i)=>[x+.139*cos(tau*i/11),y+.002*(i-18),-1.542+.117*sin(tau*i/11)+.078*cos(k),.012])
      tube(path,5,S.plait,pick(fibre))
    }
    // Shorter fold returns over the rod instead of ending abruptly.
    sheet(27,7,(u,v)=>{
      const p=pt(u,0)
      p[1]+=.037*sin(PI*min(1,3*v))-.347*v*v
      p[2]-=.141*min(1,2.69*v)
      return [p,uv(pattern,.316*u,.771+.223*v),.847+.092*cos(21*u+k),tint,.19*v*v,1]
    },S.brocade,tint)
  }
}

// Per-trade layouts also leave a gap for the merchant to step up to the
// customer. Pots are nested, not floating on the shoulders of the one below.
function display(g,type){
  const {r,pick,chance}=g
  const veg=(x,y,z,rad,h,t,handle=false)=>{
    basket(g,[x,y,z],rad,h,handle)
    produce(g,[x,y,z],rad,h,t)
  }
  const bunch=(x,y,z,rad,h,size,k=11)=>{
    ceramic(g,[x,y,z],rad,h,1,pick([0,0,1,3]),2)
    bouquet(g,[x,y+h*.84,z],size,k)
  }
  const stack=(x,y,z,count,rad,style)=>{
    for(let i=0;i<count;i++){
      const p=[x+r(-.013,.016),y+i*rad*.26,z+r(-.013,.014)]
      ceramic(g,p,rad,rad*.7,2,style)
    }
  }
  mat(g,[-.16,.01,-.412],2.326,1.337)
  if(type===0){
    trestle(g,-.484,.482,.839,3.01,1.076)
    festoon(g,-1.278,1.551,2.016,.19,0)
    veg(-1.564,.501,.915,.363,.283,1)
    veg(-.687,.502,.723,.364,.275,4)
    veg(.201,.509,.856,.396,.339,0,true)
    g.stock?.('cobs',[-.51,.536,.984],.51,.15)
    for(let j=0;j<8;j++){
      g.load?.('cob')
      const x=-1.101+.162*j
      cob(g,[x,.536,.984],[r(-.263,.341),.013,1],.249,r(.029,.048),pick(seed),j%3===2)
    }
    veg(1.661,.024,.694,.559,.669,1,true)
    basket(g,[1.919,.021,-.478],.393,.438,true,true)
    basket(g,[-1.959,.013,-.96],.376,.704,true)
    coil(g,[1.278,.041,1.431],.229,6)
    for(let i=0;i<3;i++)rolls(g,[1.524+i*.326,.013,-1.275],r(.916,1.44),.137)
  }else if(type===1){
    // Groups of slipped serving dishes, handled ollas and nested bowls.
    trestle(g,.602,.576,.842,2.91,1.081,1)
    mat(g,[-1.624,.011,.706],1.433,1.318)
    ceramic(g,[-1.727,.034,.563],.412,.842,1,3,2)
    ceramic(g,[-1.113,.038,.82],.224,.423,0,1)
    stack(-1.713,.026,1.216,3,.202,2)
    for(const [i,x,z,rad,h] of [[0,-.541,.651,.268,.46],[1,.157,.73,.374,.627],[4,.958,.637,.31,.361],[1,1.648,.677,.287,.52]]){
      ceramic(g,[x,.61,z],rad,h,i,pick([0,1,2,3]),2)
    }
    for(let i=0;i<7;i++)stack(-.598+.392*i,.61,1.194,pick([1,2,3,4]),r(.156,.183),i%3+1)
    bunch(-1.97,.01,-.923,.319,.52,1.417,13)
    ceramic(g,[1.992,.024,-1.141],.376,.679,0,1,2)
    ceramic(g,[1.624,.007,-.497],.315,.464,0,0)
    basket(g,[1.02,.018,-.464],.241,.314,false,true)
  }else if(type===2){
    lengths(g)
    trestle(g,.018,.569,.847,4.244,1.059,3)
    for(let j=0;j<4;j++){
      folded(g,-1.279+j*.827,.597,.773,.776,.658,.119,pick([2,3,4,5]))
    }
    for(let j=0;j<3;j++)rolls(g,[-1.984,.601,.484+j*.277],r(.914,1.127),.138,1)
    for(let j=0;j<2;j++)rolls(g,[1.691,.601,.539+j*.441],r(.701,.931),.201,1)
    for(let i=0;i<3;i++)rolls(g,[1.293,.011,-1.143+.224*i],.883,.106,1,true)
    for(let i=0;i<4;i++)rolls(g,[-2.098+i*.28,.013,-.914],r(.76,1.65),.137,i%2)
    basket(g,[1.818,.011,-.36],.349,.514,true,true)
    coil(g,[-1.72,.03,1.511],.246)
  }else if(type===3){
    trestle(g,.882,.421,.816,2.31,1.088,2)
    festoon(g,-1.263,1.687,2.052,.248,1)
    veg(.177,.453,.862,.369,.331,3)
    veg(.955,.454,.723,.33,.239,2)
    veg(1.642,.453,.842,.342,.414,4,true)
    bunch(-.711,.016,.68,.329,.634,1.11,18)
    bunch(-1.643,.018,.713,.434,.776,1.418,22)
    basket(g,[-1.178,.016,1.311],.31,.316)
    bouquet(g,[-1.178,.286,1.311],.816,21)
    rolls(g,[1.677,.016,-.761],1.324,.142)
    basket(g,[1.883,0,-1.121],.304,.395,false,true)
  }else{
    // An unroofed ground display with a central working space.
    mat(g,[.064,.009,.799],4.284,1.322)
    mat(g,[.714,.031,.784],1.934,1.273,1)
    veg(1.777,.031,.61,.387,.361,4,true)
    veg(1.041,.046,.812,.329,.252,1)
    veg(.298,.051,.83,.317,.192,2)
    veg(-.548,.032,.866,.372,.278,0)
    bunch(-1.606,.031,.524,.37,.329,.993)
    stack(-1.326,.033,1.19,4,.281,1)
    for(let j=0;j<4;j++)rolls(g,[1.78+(j%2)*.312,.017,-1.13+(j>>1)*.361],r(1.14,1.486),.157)
    stack(1.719,.017,-.13,3,.282,2)
    basket(g,[-1.914,.007,-.427],.302,.681,false,true)
    coil(g,[-1.644,.008,-1.167],.323,5)
  }
}
function handwork(mesh){
  for(let i=0;i<5;i++){
    const g=workshop(194977+i)
    if(i===0){
      cob(g,[-.134,0,-.014],[1,.013,.01],.279,.04,0xf7be50)
      cob(g,[-.112,-.019,.033],[1,.11,.016],.226,.037,0xe6ca79,false)
    }else if(i===1){
      ceramic(g,[0,-.043,0],.121,.092,2,1)
    }else if(i===2){
      folded(g,0,-.043,0,.241,.182,.042,2)
    }else if(i===3){
      bouquet(g,[0,-.069,0],.473,9)
      ring(g,[0,0,0],.027,.007,0xd3a75c)
    }else{
      basket(g,[0,-.049,0],.133,.093)
      for(let j=0;j<14;j++){
        const a=2.399*j
        chile(g,[.088*sin(a),.039+.0031*j,.091*cos(a)],[-sin(a),.268,-cos(a)],g.r(.066,.115),g.pick([0xb82914,0xdb3714,0xe34112,0xf16318]))
      }
    }
    const model=g.finish()
    mesh('trade_hold'+i,model,S.plain,role.handful)
    mesh('trade_hold'+i+'_mid',simplify(model,302),S.plain,role.handful)
  }
}
export function bayLayout(i,watch){
  const g=workshop(979412+3431*i)
  watch?.(g)
  display(g,i)
  return g.finish()
}
export function tianguis(mesh){
  ramadas(mesh)
  handwork(mesh)
  for(let i=0;i<5;i++){
    const asset=bayLayout(i),name='trade_bay'+i
    mesh(name,asset,S.plain,role.awning)
    mesh(name+'_mid',simplify(asset,5400),S.plain,role.awning)
    mesh(name+'_low',simplify(asset,1268),S.plain,role.awning)
    mesh(name+'_small',simplify(asset,348,true),S.plain,role.awning)
  }
}
