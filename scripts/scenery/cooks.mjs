// Food work on the floor of the market. All measurements in the kneeling
// worker's local metres. The worker, the grinding surface and the path of
// the hand stone are driven from the same bearing and scale.
import {workshop,offset,mix,tau} from './workshop.mjs'
import {mat,rolls} from './hearths.mjs'
import {basket,ceramic,ring,coil,lathe} from './vessels.mjs'
import {cob,chile,produce,bouquet} from './goods.mjs'
import {simplify} from '../people/wardrobe.mjs'
import {surf as S,role} from '../../src/native/materials.js'
import {slab,griddle,cauldron} from '../../src/native/ranges.js'
const {sin,cos,pow,abs,PI,sqrt,max,min}=Math
const straw=[0xe3b562,0xcaa75f,0xd1b473,0xb38446,0xe0ce8c,0xa78841]
const dough=[0xe1ba7a,0xe3cc8a,0xeec587,0xe9ce93,0xf3d296]
const grain=[0x8a663d,0x6f4027,0x8b5732,0x724327,0x633e27]
const stone=[0xa99b91,0x918273,0xb4a996,0x918579]
const nPitch=(x,e)=>Math.sign(x)*pow(abs(x),e)
function pebble(g,p,w,h,d,tint,id=S.plain,n=9,rough=.157){
  const seed=g.r(0,23)
  g.sheet(n,6,(u,v)=>{
    const a=tau*u,b=PI*(v-.5)*.997
    const sag=1+rough*(.37*cos(4*a+2*v+seed)+.43*sin(3*a+5*v-seed)+.24*cos(a-5*v))
    const r=nPitch(cos(b),.69)*sag,y=nPitch(sin(b),.761)*sag
    return [offset(p,[w*r*nPitch(sin(a),.81),h*y,d*r*nPitch(cos(a),.81)]),
      [u*.582,v*.38],.57+.483*sqrt(v)]
  },id,tint)
}
// A handstone runs across a slightly dished track. The tread lands on
// three short legs, leaving a gap below the sloping end.
function quern(g,p){
  const {sheet,tube,r,pick}=g
  const [x,y,z]=p
  const {width,length,drop,level,bowl}=slab
  const bed=(u,v)=>level-drop*v+bowl*v*v+.0097*u*u
  const tint=0xa39b91
  for(const [u,v] of [[-.143,-.157],[.143,-.157],[0,.174]]){
    const h=bed(u/width,v/length)-.058
    g.seat([x+u,y,z+v],.061,h)
    tube([[x+u*1.07,y,z+v,.043,.047,.41],[x+u*1.04,y+.026,z+v,.052,.051,.576],
      [x+u,y+h*.78,z+v,.059,.053,.637],[x+u,y+h,z+v,.073,.064,.49]],8,S.basalt,0x857e77,{facets:.063,repeat:1.8})
  }
  const shape=(u,v,lip=1)=>{
    const x1=u*width*lip*(1-.127*v**8-.042*v),z1=v*length*lip*(1-.067*u**8)
    return [x+x1,y+bed(u,v)-.015*(abs(u)**12+abs(v)**12),z+z1]
  }
  sheet(15,20,(u,v)=>{
    const a=2*u-1,b=1-2*v,q=shape(a,b)
    return [q,[q[0]*1.77,q[2]*1.77],1.07+.064*sin(12*v),tint]
  },S.basalt,tint)
  for(let k=0;k<4;k++){
    const a=k===0||k===3?1:-1,dx=k<2
    sheet(dx?20:15,4,(u,v,i,j)=>{
      const t=(2*u-1)*a
      const q=dx?shape(a,t,[1,1.035,1.042,1.019,.82][j]):shape(t,a,[1,1.035,1.042,1.019,.82][j])
      q[1]-=[0,.014,.057,.077,.094][j]
      return [q,[u*.772,v*.167],[1,.931,.834,.698,.451][j]]
    },S.basalt,tint,!dx)
  }
  // Moist nixtamal and the smears left by the repeated stroke.
  for(let i=0;i<21;i++){
    const u=r(-.593,.584),v=r(-.79,.856),q=shape(u,v)
    const rad=r(.004,.012)
    pebble(g,q,rad,.0038,rad*r(.87,2.9),pick(dough),S.plain,5)
  }
  for(let i=0;i<8;i++){
    const [a,b]=[r(-.662,.687),r(.64,.793)]
    const q=shape(a,b)
    pebble(g,offset(q,[0,.008,0]),r(.023,.061),r(.011,.031),.04,pick(dough))
  }
  sheet(8,7,(u,v)=>{
    const a=(2*u-1)*(.54+.11*sin(v*12+u))
    const p=shape(a,.73-1.333*v)
    p[1]+=.0021
    return [p,[u,v],.889+.083*sin(13*u)]
  },S.plain,0xcaa874)
}
function roller(g){
  const line=[]
  for(let j=0;j<10;j++){
    const u=j/9-.5
    const rr=.048*(.948+.047*cos(6*u)-.196*(2*u)**10)
    line.push([u*.474,.0126*u*u,.002*u,rr,rr*.898,.957+.065*cos(8*u)])
  }
  g.tube(line,14,S.basalt,0xa39c93,{end:true,facets:.073,repeat:2.17})
}
function earthen(g,base,r,h,rows,tint,n=23){
  lathe(g,base,r,h,rows,n,S.slip,tint,(u,y)=>[u,.015+.21*y],.019)
}
function kernels(g,p,r,count){
  for(let j=0;j<count;j++){
    const t=j*2.3991,d=sqrt(j/count)
    const q=offset(p,[r*d*cos(t),.036*(1-d)+g.r(0,.011),r*d*sin(t)])
    const k=g.r(.0064,.011)
    pebble(g,q,k,.0054,k*.835,g.pick(dough),S.plain,8)
  }
}
function milling(g){
  const {pick,r}=g
  mat(g,[.014,0,-.139],1.127,.923)
  quern(g,[0,0,slab.center])
  const p=[-.667,.001,.332]
  basket(g,p,.293,.349,true)
  produce(g,p,.274,.342,1)
  for(let i=0;i<6;i++){
    cob(g,[-.863+i*.119,.037,.693],[r(-.19,.37),.023,1],r(.195,.251),r(.031,.044),pick(dough),i%2===0)
  }
  ceramic(g,[.714,0,-.05],.207,.38,0,1,2)
  const a=[.54,.003,.411]
  ceramic(g,a,.214,.166,2,3)
  kernels(g,offset(a,[0,.15,0]),.167,208)
  const b=[.693,.003,.816]
  basket(g,b,.192,.095)
  for(let k=0;k<6;k++)pebble(g,offset(b,[.102*sin(k),.118,.083*cos(k)]),.055,.038,.051,pick(dough),S.plain,12,.096)
  for(let i=0;i<12;i++)pebble(g,[r(.296,.739),.012,r(.494,.775)],.012,.011,.009,pick(dough),S.plain,5)
  rolls(g,[-.865,.011,-.171],.783,.122,1)
}
function fire(g,Z,h,rad){
  // Soot-dark hearth stones, split wood, burnt ends and a loose bed of ash.
  const {r,pick,tube}=g
  const c=[0,.004,Z]
  g.seat(c,rad*1.113,h,.67)
  for(let j=0;j<3;j++){
    const a=.114+j*tau/3
    const x=rad*sin(a),z=Z+rad*cos(a)
    const k=r(.068,.087)
    tube([[x,.001,z,k*.96,k, .47],[x,.023,z,k*1.133,k*1.127,.673],
      [x*.961,.613*h,z-.009,k*.987,k*1.03,.81],[x,h-.021,z+.004,k*.741,k*.983,.732],
      [x*.994,h,z,k*.568,k*.718,.61]],9,S.basalt,pick(stone),{facets:.192,end:true})
    const yaw=a+PI/3+.036
    for(let i=-1;i<=1;i++){
      if(i===-1&&j!==0)continue
      const point=t=>[t*sin(yaw)+i*.034*cos(yaw),.029+.047*(1-t*3)+r(-.006,.003),Z+t*cos(yaw)-i*.034*sin(yaw)]
      const thick=r(.016,.027)
      tube([[...point(.039),thick*.62,thick*.859,.037],[...point(.114),thick*.89,thick,.104],
        [...point(.192),thick,thick,.433],[...point(r(.27,.379)),thick,thick,.893]],7,S.timber,pick(grain),
        {end:true,facets:.157,repeat:2.13,wrap:.684})
    }
  }
  for(let j=0;j<48;j++){
    const a=j*2.39993,reach=sqrt(j/48)*rad*1.192
    const side=reach*sin(a),along=reach*cos(a),d=abs(reach)
    const u=r(.012,.047),v=r(.019,.041)
    const tint=pick(d>rad*.616?[0x726152,0x6c655f,0x554439,0x4e4541]:[0x291e16,0xa55227,0xdf5411,0x422915,0x493630,0x544844])
    pebble(g,[side,r(.001,.03),Z+along],u,v,u*.9,tint,S.plain,7,.254)
  }
}
function tortilla(g,pos,r,stiff=false,spots=14){
  const t=g.r(0,tau),tint=g.pick(dough)
  const point=(a,f)=>{
    const b=a*tau
    const k=f*r*(1+.046*sin(3*b+t)+.028*cos(7*b+t))
    return offset(pos,[k*sin(b),f*(.0037*sin(b*3+t)+.0021*sin(b*2+t)),k*cos(b)])
  }
  g.sheet(22,5,(u,v,i,j)=>{
    const f=[.029,.778,.994,1,.866,.001][j],q=point(u,f)
    q[1]+=[-.003,-.003,-.001,.003,.006,stiff?.017:.012][j]
    return [q,[q[0]*6,q[2]*6],[.61,.693,.761,.875,.964,1][j]*(1+.058*sin(u*17+v*7))]
  },S.plain,tint)
  for(let i=0;i<spots;i++){
    const a=g.r(),f=sqrt(g.r())*.93,p=point(a,f)
    const k=g.r(.0017,.0073)
    pebble(g,offset(p,[0,.001+mix(stiff?.017:.012,.006,min(1,f/.866)),0]),k,.0017,k*.713,
      g.pick([0xb97839,0x98633b,0x7a5034,0xaa6a38]),S.plain,4)
  }
}
function bread(g){
  const {z,top,r}=griddle
  const p=[0,top-.046,z]
  fire(g,z,p[1]+.004,.201)
  earthen(g,p,r,.047,
    [[0,0,.33],[.63,.041,.397],[.829,.096,.578],[.968,.429,.849],[1,.839],[.973,1],[.942,.91],[.883,.738,.796],[.79,.686,.629],[.41,.687,.567],[.004,.691,.445]],0x7c6458,42)
  for(let i=0;i<3;i++){
    const a=PI+i*tau/3
    tortilla(g,[sin(a)*.139,top-.009,z+cos(a)*.139],g.r(.092,.11),true)
  }
  mat(g,[-.737,.005,.389],.698,1.209,1)
  const low=[-.711,.03,.656]
  basket(g,low,.221,.141,false,true)
  for(let i=0;i<12;i++)tortilla(g,offset(low,[g.r(-.013,.012),.066+.013*i,g.r(-.017,.019)]),g.r(.139,.168),false,i===11?23:1)
  const mid=[-.618,.022,.119]
  ceramic(g,mid,.213,.178,3,3)
  for(let i=0;i<9;i++){
    const a=i*2.3999,r=sqrt(i/9)*.115
    pebble(g,offset(mid,[r*sin(a),.199-.005*i,r*cos(a)]),.062,.052,.067,g.pick(dough),S.plain,12,.092)
  }
  const jug=[.786,0,.222]
  ceramic(g,jug,.272,.476,0,2,2,0xfae2c9)
  ceramic(g,[.544,0,.567],.131,.128,3,1)
  basket(g,[.85,0,.717],.19,.071)
  produce(g,[.85,.017,.69],.134,.083,2)
  for(let k=0;k<4;k++){
    const x=.51+.071*(k%2),h=.026+k*.012
    g.tube([[x,h,.311,.031],[x,h,.612,.036],[x+.012,h,.916,.027]],7,S.timber,g.pick(grain),{end:true,facets:.291})
  }
}
function pat(g){
  // Slightly irregular disc, thinned and pinched around the rim.
  tortilla(g,[0,0,0],.084)
}
function tamal(g,p,a,w,h){
  const shade=g.pick(straw)
  const s=sin(a),c=cos(a)
  const curve=t=>.014*sin(3*t)
  const at=(x,y,z)=>offset(p,[s*z+c*x,y,c*z-s*x])
  g.sheet(17,8,(u,v,i,j)=>{
    const angle=u*tau*1.18
    const k=[.106,.44,.728,.76,.73,.697,.581,.21,.73][j]*(1+.013*cos(2*angle))
    const wave=.063*sin(11*angle+v)
    const q=at(w*(k+wave)*sin(angle),curve(v)+w*(.614*cos(angle)*(k+wave)),v*h)
    return [q,[.195*u,.063+.4*v],(.69+.34*sin(PI*v))*(1+wave)]
  },S.harvest,shade,true)
  for(const [e,t] of [[.258,.709],[.858,.226]]){
    const lines=Array.from({length:15},(_,j)=>{
      const angle=j*tau/14*1.136
      return [...at(w*(t+.063)*sin(angle),curve(e)+w*(t+.093)*.645*cos(angle),h*e+.005*j/15),.0053]
    })
    g.tube(lines,4,S.plain,g.pick(straw))
  }
}
function stew(g){
  const {z,r,top}=cauldron
  fire(g,z,.174,.151)
  const h=top-.169
  const rows=[[.02,0,.35],[.41,0,.543],[.686,.073,.567],[.846,.201,.64],[.966,.468,.79],[1,.674,.931],[.938,.867],[.899,.922],
    [.942,.938],[.966,.977],[.941,1],[.86,.998],[.853,.949,.844],[.873,.752,.577],[.668,.331,.416],[.012,.228,.369]]
  earthen(g,[0,.169,z],r,h,rows,0xc88252,34)
  for(const sign of [-1,1]){
    const p=[]
    for(let i=0;i<9;i++){
      const a=i*PI/8
      p.push([sign*r*(.932+.271*sin(a)),top-.031-i*.011,z+.057*cos(a),.014,.021])
    }
    g.tube(p,9,S.plain,0x8f4021,{end:true})
  }
  lathe(g,[0,top-.032,z],r,.011,[[.896,0,.66],[.84,.71,.74],[0,1,.948]],28,S.broth,0xba8151,(u,v)=>[u,v])
  for(let i=0;i<16;i++){
    const a=i*2.3991
    pebble(g,[sin(a)*.178,top-.023,z+.175*cos(a)],.014,.005,.019,g.pick(dough),S.plain,6)
  }
  const crock=[-.822,.001,.127]
  ceramic(g,crock,.233,.563,4,0,2)
  for(let k=0;k<4;k++){
    const angle=PI*k*.5
    const p=[-.689+.149*sin(angle),.008,.711+.153*cos(angle)]
    for(let n=0;n<=(k%3);n++)ceramic(g,offset(p,[0,.053*n,0]),.123,.116,2,k%3+1)
  }
  mat(g,[.727,.003,.431],.639,1.119)
  for(let i=0;i<3;i++)for(let j=0;j<6-i;j++){
    const q=[.501+.091*j+i*.042,.061+i*.059,.527]
    tamal(g,q,g.r(-.085,.094),.061,g.r(.278,.383))
  }
  ceramic(g,[.716,.027,.103],.241,.156,2,2)
  produce(g,[.716,.019,.103],.184,.144,2)
}
function ladle(g){
  const tint=0xc98e4f
  g.tube([[0,-.123,0,.019],[0,-.082,0,.014],[0,.119,0,.012],[0,.181,0,.017],[0,.24,0,.012]],11,S.timber,tint,{end:true})
  lathe(g,[0,-.142,.037],.054,.049,[[.063,0,.617],[.657,.182,.831],[.967,.73],[1,.969],[.934,.996],[.817,.728,.667],[.469,.264,.613],[.001,.173,.49]],15,S.timber,tint,(u,y)=>[u,y*.147])
}
function whitefish(g,p,yaw,length,h,color){
  const s=sin(yaw),c=cos(yaw)
  const arch=.082*g.r(-1,1)
  function frame(a,b,t){
    const x=length*(t-.5),z=length*arch*sin(4.671*t)+b*h
    return offset(p,[c*x+s*z,a*h,c*z-s*x])
  }
  const width=[.132,.276,.511,.631,.756,.901,.972,.936,.634,.316,.203,.221]
  const tint=g.pick([0xa7b2ae,0xd2c59e,0xc0c1ae,0xbeb4a6])
  g.sheet(13,11,(u,v,i,j)=>{
    const a=tau*u
    const w=width[j]
    const q=frame(.642*sin(a)*w,cos(a)*w,v)
    const flash=cos(a)
    const pigment=flash<-.284?color:flash>.49?0xefe5c9:tint
    return [q,[u*.16,v*.22],.567+.401*max(0,sin(a)),pigment]
  },S.plain,tint,true)
  for(const sign of [-1,1]){
    const fin=[frame(0,.204*sign,1),frame(0,.819*sign,1.267),frame(.13,0,1.131)]
    g.panel(fin,S.plain,color,[[0,0],[1,0],[1,1]])
    const body=[frame(.47,.462*sign,.282),frame(.29,1.211*sign,.43),frame(.451,.85*sign,.467)]
    g.panel(body,S.plain,0xbb9463,[[0,0],[1,0],[1,1]])
  }
  const eye=frame(.306,-.098,.203)
  pebble(g,eye,h*.144,h*.083,h*.143,0xf5e1a2,S.plain,7)
  pebble(g,offset(eye,[.001,h*.064,0]),h*.089,h*.069,h*.091,0x1f2322,S.plain,7)
  g.beam(frame(.365,-.411,.315),frame(.338,.53,.29),.0028,S.plain,0x7d4c3b,4)
}
function catchLot(g){
  mat(g,[.03,.007,.576],1.372,.772)
  for(let k=0;k<2;k++)for(let i=0;i<11;i++){
    const x=-.357+.376*k,z=.219+i*.062
    if(k===1&&i<3)continue
    whitefish(g,[x,.047,z],g.r(-.057,.089)+(k?0:PI),g.r(.236,.294),g.r(.026,.034),g.pick([0x56716b,0x706c50,0x737770]))
  }
  const box=[.728,0,.131]
  basket(g,box,.308,.298,true,true)
  for(let j=0;j<15;j++){
    whitefish(g,offset(box,[g.r(-.052,.047),.232+.008*j,g.r(-.124,.13)]),g.r(.06,.777),g.r(.278,.357),.041,0x414b44)
  }
  const pot=[-.836,.011,.227]
  ceramic(g,pot,.231,.376,0,0,2)
  coil(g,[-.831,.009,.695],.261,11,.011)
  const p=[.792,.009,.766]
  basket(g,p,.217,.175,true)
  produce(g,p,.171,.168,4)
  for(let k=0;k<4;k++)rolls(g,[-.794+k*.141,.017,-.24],g.r(.52,.816),.068)
}
function bundle(g){
  for(let i=-1;i<=1;i++)whitefish(g,[0,.022*i,.021*i],.023*i,.291,.038,0x4c6565)
  ring(g,[0,0,0],.047,.004,0xc29c68)
}
export function cooks(mesh){
  for(const [i,job] of [milling,bread,stew,catchLot].entries()){
    const g=workshop(677186+4311*i)
    job(g)
    const name='trade_fire'+i, asset=g.finish()
    mesh(name,asset,S.plain,role.trade)
    mesh(name+'_mid',simplify(asset,2836),S.plain,role.trade)
    mesh(name+'_low',simplify(asset,614),S.plain,role.trade)
    mesh(name+'_small',simplify(asset,161,true),S.plain,role.trade)
    const prop=workshop(78141+711*i)
    const makeTool=[roller,pat,ladle,bundle][i]
    makeTool(prop)
    const tool=prop.finish(),hold='trade_tool'+i
    mesh(hold,tool,S.plain,role.handful)
    mesh(hold+'_mid',simplify(tool,163),S.plain,role.handful)
  }
}
