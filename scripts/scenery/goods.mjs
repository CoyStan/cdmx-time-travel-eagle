// Modular goods shared by household, boat, landing and market. Built in
// metres on Y=0. At close range petals, stems and handles cast shadows.
import {workshop,scale,unit,offset,cross,lerp,mix,tau} from './workshop.mjs'
import {simplify} from '../people/wardrobe.mjs'
import {surf as S,role} from '../../src/native/materials.js'
import {ceramic,basket,coil} from './vessels.mjs'
const {abs,sin,cos,sqrt,pow,PI,max}=Math
const green=[0x536431,0xa7ac52,0x517733,0x59723e,0x6b7227,0x718440]
const maize=[0xf4bd57,0xdb8c26,0xfaedbf,0xe7ba50,0xfae499,0x772d29]
const gourd=[0xdb791f,0xeeaa36,0x5a6527,0xc44811,0xf6971c,0xc1611b,0xe4bd6f,0x889237]
const tomato=[0xee5228,0xc4401d,0xf58228,0xdd3311,0xef4b12,0x992612]

// Local frames for husks, stems and produce. A folded, ribbed surface
// holds a grazing glint when a basket fills the foreground.
function frame(axis){
  const left=unit(cross(axis,abs(axis[2])<.831?[0,0,1]:[0,1,0]))
  const up=cross(axis,left)
  return (x,y,z)=>offset(offset(scale(left,x),up,y),axis,z)
}
function blade(g,base,axis,length,width,bend,tint,parts=4){
  const local=frame(axis)
  const tilt=g.r(-.38,.39)
  g.sheet(2,parts,(u,v)=>{
    const x=u-.5,k=sin(v*PI*.998)
    const lean=bend*(.397*v-.813*v*v)+tilt*width*x
    const p=offset(base,local(x*width*max(.021,k**.53),lean+width*abs(x)*.27*k,v*length))
    return [p,[u,.41*v],.574+v*.496,tint]
  },S.harvest,tint)
}
function fruit(g,p,axis,radius,h,tint,ribs=0){
  const local=frame(axis)
  const count=ribs?4*ribs:11,n=ribs?8:6
  const stretch=g.r(.888,1.08)
  g.sheet(count,n,(u,v)=>{
    const a=(v-.5)*3.119,b=u*tau,s=sin(b),c=cos(b)
    const fold=cos(b*ribs)
    const r=radius*cos(a)*(ribs?1-.086*fold:1+.052*cos(3*b))
    const tip=ribs?sin(a)*(1-.195*pow(abs(sin(a)),7)+.068*sin(1.9*a)):sin(a)
    const point=offset(p,local(s*r,c*stretch*r,h*tip))
    return [point,[u,v*.463],(.74+.26*sin(v*PI*.78))*(ribs?1-.18*fold:1)]
  },S.harvest,tint)
  if(ribs||g.chance(.34)){
    const a=offset(p,axis,h*.79),b=offset(p,axis,h*1.084)
    g.tube([[...a,radius*.116],[...b,radius*.082],[...offset(b,local(h*.17,0,h*.18)),radius*.061]],5,S.plain,g.pick([0x625331,0x635a27,0x81703b]),{end:true})
    if(!ribs)for(let k=0;k<3;k++){
      const t=k*tau/3
      const v=unit(local(cos(t),sin(t),-.392))
      blade(g,offset(p,axis,h*.966),v,h*.68,h*.212,h*.17,g.pick(green),2)
    }
  }
}
export function cob(g,p,a,h,r,color,leaf=true){
  const axis=unit(a),local=frame(axis)
  const phi=g.r(0,tau)
  g.sheet(11,7,(u,v,i,j)=>{
    const b=tau*u
    const rad=r*[.277,.926,1,.973,.917,.823,.574,.066][j]
    const point=offset(p,local(rad*sin(b)+sin(v*PI)*r*.073,cos(b)*rad,h*v))
    return [point,[u,.506+.486*v],.635+sin(.874*v*PI)*.388]
  },S.harvest,color)
  if(leaf)for(let j=0;j<4;j++){
    const b=phi+1.77*j
    const U=g.r(.598,1.37),rain=g.pick([0xdfd081,0x8f9848,0xc5b861,0xe0cd88,0xcaaf5a])
    g.sheet(2,5,(u,v)=>{
      const x=u-.5,rad=r*(.584+sin(v*2.746)*.783+v*v*(j===3?1.61:.59)+.279*x*x)
      const theta=b+x*(.272+1.64*sin(v*PI))+.214*sin(v*4)
      const q=offset(p,local(rad*sin(theta),rad*cos(theta),h*(v*U-.089)))
      return [q,[u,.47*v],.624+.432*v]
    },S.harvest,rain)
  }
}
export function chile(g,p,a,length,color){
  const axis=unit(a),local=frame(axis),r=length*g.r(.131,.211)
  const k=g.r(.1,.341),m=g.r(-.24,.16)
  g.sheet(6,4,(u,v,i,j)=>{
    const angle=u*tau
    const rad=r*[.361,1,.712,.381,.041][j]
    const q=local(rad*sin(angle)+length*k*v*v,rad*cos(angle)+length*m*v*v,length*v)
    return [offset(p,q),[u,v*.373],.76+.239*sin(v*3)]
  },S.harvest,color)
  const q=offset(p,local(.011,-.004,-length*.194))
  g.tube([[...offset(p,axis,.011),r*.36],[...p,r*.31],[...q,r*.12]],3,S.plain,g.pick(green))
}
export function bouquet(g,base,size,k=14){
  const {r,pick}=g
  const center=offset(base,[0,.208*size,0])
  for(let j=0;j<k;j++){
    g.load?.('flower')
    const angle=tau*.618*j,pitch=r(.046,.573)
    const a=unit([cos(angle)*pitch,1,sin(angle)*pitch])
    const p=offset(center,a,size*r(.331,.497))
    const mid=lerp(base,p,.403)
    g.tube([[...base,.0039],[...mid,.0034],[...p,.0032]],4,S.plain,pick(green))
    blade(g,mid,unit(offset(a,[sin(angle),0,cos(angle)],.83)),.241*size,.048*size,.198*size,pick(green))
    const point=frame(a),radius=r(.037,.073)*size
    const hue=pick([0xffc732,0xe87808,0xf5990e,0xfeb718,0xf8921e,0xd85903])
    g.sheet(18,4,(u,v,i,t)=>{
      const angle=tau*u,h=radius*[0,.183,.411,.668,.891][t]
      const dim=radius*[.182,.831,1,.717,.267][t]*(i%2?.733:1)
      const q=offset(p,point(dim*cos(angle),dim*sin(angle),h+radius*.183*(i%2)))
      return [q,[u,.19*v],(i%2?.732:1.05)*(.56+.727*v)]
    },S.harvest,hue)
  }
}
// Unequal concentric rings support a mound. The raised centre and the
// contents occupy the vessel's throat, never a flat card over the rim.
export function produce(g,base,r,h,type){
  const {r:R,pick}=g
  const top=offset(base,[0,h-.014,0])
  if(type===0){
    for(let j=0;j<6;j++){
      g.load?.('gourd')
      const phase=j===5?0:j*tau/5
      const k=j===5?R(.121,.148):R(.095,.117)
      const m=j===5?0:r*.609
      const p=offset(top,[m*cos(phase),j===5?k*1.27:k*.106,m*sin(phase)])
      fruit(g,p,unit([R(-.382,.327),1,R(-.39,.474)]),k,k*R(.785,1.151),pick(gourd),7)
    }
  }else if(type===1){
    for(let j=0;j<11;j++){
      g.load?.('cob')
      const a=tau*(j*.618+R(-.069,.064))
      const m=r*(.12+.543*sqrt(j/11))
      const q=offset(top,[m*cos(a),R(-.061,.016),m*sin(a)])
      cob(g,q,[.99*cos(a),R(.278,1.14),.99*sin(a)],R(.179,.254),R(.029,.044),pick(maize),j%3!==0)
    }
  }else if(type===2){
    for(let j=0;j<63;j++){
      g.load?.('chile')
      const a=j*tau*.618,m=sqrt(j/63)*r*.768
      const p=offset(top,[cos(a)*m,R(.009,.047)+.069*(1-j/63),sin(a)*m])
      chile(g,p,[R(-1,1),R(-.14,.462),R(-1,1)],R(.082,.154),pick([0xc3280d,0x97200e,0xe63309,0x781610,0x6d7026]))
    }
  }else if(type===3){
    const tint=g.chance(.333)?[0x7c932c,0xb9b14b,0x7b952e,0xa9b34e]:tomato
    for(let ring=3;ring>=0;ring--){
      const n=[1,6,12,18][ring],phase=R(0,tau)
      for(let j=0;j<n;j++){
        g.load?.('fruit')
        const m=ring*r*.252,a=j*tau/n+phase
        const p=offset(top,[cos(a)*m,.135-.043*ring+R(-.021,.011),sin(a)*m])
        const k=r*R(.124,.162)
        fruit(g,p,unit([R(-1,1),1,R(-1,1)]),k,k*.908,pick(tint))
      }
    }
  }else if(type===4){
    for(let i=0;i<28;i++){
      if(g.stock)g.load?.('herb')
      const t=i*tau*.616
      const origin=offset(top,[r*.736*sin(t),-.052,r*.64*cos(t)])
      const tilt=R(.21,.8)
      const axis=unit([cos(t)*.461+sin(t)*tilt,R(.391,1.27),cos(t)*tilt])
      blade(g,origin,axis,R(.238,.529),R(.043,.129),R(.08,.448),pick(green),7)
    }
  }
}
function stacked(g,base,count,r=.187){
  const k=g.pick([1,2,3])
  for(let i=0;i<count;i++)ceramic(g,offset(base,[0,.063*i,0]),r,g.r(.096,.126),2,k)
}
function jarLot(g,id){
  const {pick,r}=g
  if(id===0){
    ceramic(g,[-.172,0,0],.238,.586,1,0,2)
    ceramic(g,[.292,0,.11],.184,.438,0,1,2)
    coil(g,[.31,0,-.253],.177,5,.009)
  }
  if(id===1){
    ceramic(g,[-.107,0,-.075],.206,.511,0,2,2)
    stacked(g,[.327,0,.049],4,.153)
    ceramic(g,[-.301,0,.24],.154,.164,3,3)
  }
  if(id===2){
    ceramic(g,[.178,0,-.016],.262,.674,4,0,2)
    ceramic(g,[-.269,0,.094],.157,.289,0,0)
    bouquet(g,[-.255,.227,.09],.792,11)
  }
  if(id===3){
    ceramic(g,[0,0,-.13],.222,.478,1,1)
    ceramic(g,[-.322,0,.13],.158,.374,4,2,2)
    ceramic(g,[.325,0,.098],.142,.33,1,0)
    ceramic(g,[.021,0,.227],.117,.139,2,2)
  }
  if(id===4){
    stacked(g,[-.218,0,-.043],5,.201)
    stacked(g,[.173,0,.039],3,.161)
    ceramic(g,[.457,0,-.089],.133,.253,0,3,2)
    ceramic(g,[.039,0,-.228],.127,.106,3,1)
  }
  if(id===5){
    ceramic(g,[-.108,0,.003],.208,.511,1,0,2)
    ceramic(g,[.273,0,.035],.151,.37,0,2)
  }
}
function harvestLot(g,id){
  const {pick,r}=g
  const a=id%5,b=[4,0,3,1,3][a]
  const pos=[-.296,0,-.109],radius=a===0?.349:r(.271,.324),h=r(.196,.382)
  basket(g,pos,radius,h,true);produce(g,pos,radius,h,a)
  const next=[.421,0,.106],w=b===0?.332:b===1?.269:.228,H=r(.199,.341)
  if(b===3)ceramic(g,next,w,H*.829,3,pick([1,2,3]))
  else basket(g,next,w,H)
  produce(g,next,w,b===3?H*.829:H,b)
  if(a===2||a===3)ceramic(g,[-.697,0,.294],.171,.19,2,3)
  else coil(g,[-.037,0,.411],.183,5,.012)
  if(a===1||a===4){
    const p=[.321,.031,-.435]
    g.stock?.('cobs',p,.14,.1)
    for(let k=0;k<4;k++){
      g.load?.('cob')
      cob(g,offset(p,[r(-.07,.061),.021*(k%2),.065*k]),[1,.01,r(-.17,.06)],r(.171,.289),.036,pick(maize),true)
    }
  }
  if(a===0){
    const q=[.794,.117,-.109]
    g.stock?.('gourd',q,.162,.142)
    fruit(g,q,[.06,.97,.21],.162,.142,pick(gourd),9)
    g.seat([q[0],0,q[2]],.149,.196)
  }
}
function flowerLot(g,id){
  const r=[.182,.229,.211][id],h=[.352,.423,.472][id]
  ceramic(g,[-.081,0,.018],r,h,id===2?1:0,id===2?1:0,2)
  bouquet(g,[-.079,h*.866,.018],1.04+.074*id,16+id*3)
  const p=[.327,0,.086]
  if(id===0)stacked(g,p,3,.164)
  if(id===1){basket(g,p,.152,.211);produce(g,p,.138,.202,4)}
  if(id===2){ceramic(g,p,.143,.187,3,2);bouquet(g,offset(p,[0,.171,0]),.661,9)}
}
const lots=[['jar',6,jarLot],['produce',5,harvestLot],['flower',3,flowerLot]]
export function stockLayout(name,i,watch){
  const g=workshop(1193107+65537*i+name.length)
  watch?.(g)
  const build=lots.find(l=>l[0]===name)[2]
  build(g,i)
  return g.finish()
}
export function stock(mesh){
  for(const [name,count] of lots){
    for(let i=0;i<count;i++){
      const asset=stockLayout(name,i),id='trade_'+name+i
      mesh(id,asset,S.plain,role.trade)
      mesh(id+'_mid',simplify(asset,name==='produce'?936:614),S.plain,role.trade)
      mesh(id+'_small',simplify(asset,name==='produce'?181:134,true),S.plain,role.trade)
    }
  }
}
