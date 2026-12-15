// Low household groups for the free strips on a flat roof. Units are
// metres. The shared level of detail bounds come from the fully modelled
// version, including projecting shafts, loose yarn and shredded husks.
import {workshop,tau,offset,mix} from './workshop.mjs'
import {surf as S,role} from '../../src/native/materials.js'
import {simplify} from '../people/wardrobe.mjs'
import {ceramic,basket,coil} from './vessels.mjs'
import {mat,rolls} from './hearths.mjs'
import {cob} from './goods.mjs'
const {sin,cos,PI,abs,min,max,pow,sqrt,exp}=Math
const grass=[0xb99160,0xc9b17d,0xd9b668,0xa37749,0xd8be8c,0xf5d8a9]
const clay=[0xdba472,0xe5b577,0xd8a27c,0xe08e4c,0xa96443,0xefbb88]
const ochre=[0xf7bf41,0xefdaa1,0xf9e2bd,0xe78621,0xb05b27,0xa13b25,0xf7b652]
const yarn=[0x962f28,0xe9b962,0x286c70,0xf0dec1,0xb86035,0xefdda9]
const cane=[0x96633e,0xc5976e,0xb67742,0xe6ba74]
const place=(p,a)=>{const c=cos(a),s=sin(a);return(x,y,z)=>offset(p,[c*x+s*z,y,c*z-s*x])}

// A single long sheet doubles back at the crease. The lifted
// selvedges and contrasting woven hem follow the same bent surface.
function folded(g,center,w,d,a,tint,colour,low=false){
  const to=place(center,a)
  const j=g.r(0,tau),fall=low?.57:1
  const shape=(u,v)=>{
    const x=(u-.5)*w,t=v*2
    const edge=pow(abs(2*u-1),6)
    const turn=(t-1)*PI/.162
    const opening=1-.116*edge+.034*cos(9*u+j)
    const end=(1.-abs(t-1))*d*opening
    const round=abs(turn)<PI*.5
    const z=(round?(1-.081)*d+.051*d*cos(turn):end/opening)*opening-d*.5
    const k=round?.5+.5*sin(turn):+(t>1)
    const bunch=exp(-13*t*t)+exp(-9*(2-t)**2)
    const wave=.006*cos(33*u+7*v+j)+.011*sin(12*u-7*v+j)
    const ly=wave*(.49+.48*edge+.47*bunch)+.021*edge+.022*bunch
    return to(x+.024*sin(3*v+j)+.045*v*k,
      (.013+.046*k+.043*exp(-12*(t-1)**2)+ly)*fall,z+.086*k+.021*sin(6*u+j))
  }
  g.sheet(22,37,(u,v)=>{
    const edge=min(u,1-u)
    const band=abs(v-.958)<.022||abs(v-.038)<.022||edge<.056
    return [shape(u,v),[.11+.81*u,.89*v],.881+.093*sin(v*13)+.033*cos(u*12),band?colour:tint]
  },S.brocade,tint,true)
  for(const j of [0,1]){
    const hem=Array.from({length:48},(_,i)=>[...shape(i/47,j),.0054])
    g.tube(hem,4,S.loom,colour)
  }
  for(let j=0;j<31;j++){
    const a=(j+.44)/31,q=shape(a,1)
    const p=shape(a,.992)
    const tail=offset(q,[g.r(-.011,.014),g.r(-.024,-.009),g.r(.022,.049)])
    g.tube([[...p,.0027],[...q,.0031],[...tail,.0011]],3,S.plain,g.pick([colour,tint]))
  }
}
// A hand spindle set down with its whorl and a half-full package of
// yarn. Threads share the same centreline as their attachment point.
function spindle(g,p,a,color){
  const loc=place(p,a)
  const stick=(u,r)=>[...loc(u,.023+u*.074,0),r]
  g.tube([stick(-.235,.003),stick(-.097,.007),stick(.118,.0076),stick(.219,.0026)],7,S.timber,0xc69c72,{end:true})
  g.tube([stick(.091,.009),stick(.096,.024),stick(.123,.031),stick(.134,.027),stick(.136,.008)],13,S.plain,g.pick(clay))
  g.tube([stick(-.103,.007),stick(-.057,.016),stick(.016,.021),stick(.074,.017),stick(.088,.008)],10,S.loom,color)
  const loops=[]
  for(let i=0;i<=77;i++){
    const q=i/77,u=.017+(q-.5)*.088
    loops.push([...loc(u,.023+.074*u+.021*cos(7*tau*q),.02*sin(7*tau*q)),.0017])
  }
  g.tube(loops,3,S.plain,color)
}
function textiles(g,kind){
  const linen=kind?0xf0cf9f:0xfaf0da,band=kind?0x98382c:0x265d60
  const top=kind?0xa44022:0x478785
  mat(g,[-.291,0,.047],1.113,.737)
  folded(g,[-.343,.017,.001],.827,.556,.018,linen,band,true)
  folded(g,[-.306,.081,-.013],.753,.515,-.081,top,linen,true)
  if(kind)folded(g,[-.254,.143,.028],.691,.438,.114,linen,band,true)
  for(const sign of [-1,1])spindle(g,[.39,.001,sign*.11+.019],sign*.336,g.pick(yarn))
  ceramic(g,[.738,.001,-.116],.141,.107,2,1)
  coil(g,[.772,.011,.211],.121,5,.009)
  g.seat([-.3,0,.04],.288,.107,.53)
  g.seat([.772,.001,.211],.103,.028,.292)
}
function reeds(g){
  const {pick,r}=g
  rolls(g,[-.889,.004,.227],1.437,.112,0,true)
  // Flattening rushes side by side, including a portion still to be
  // sorted. Two long bindings hold the inner stems against one another.
  for(let j=0;j<62;j++){
    const f=j/62,a=j*2.39996,b=sqrt(f)
    const z=-.152+.118*sin(a)*b,y=.108+.078*cos(a)*b
    const span=r(1.217,1.587),lo=r(-.818,-.697),w=r(.0061,.0151)
    const spread=r(-.125,.126),sag=r(-.061,.038),rise=r(-.021,.069)
    const q=t=>{
      const unbound=pow(abs(2*t-1),4)
      return [lo+t*span,max(.011,y+sag*sin(t*PI)+rise*t*t),z+.033*t+spread*unbound]
    }
    g.tube([0,.28,.54,.775,1].map(t=>[...q(t),w*(1-.49*t),w*(1-.37*t),.77+.264*t]),4,S.plain,pick(grass),{end:true})
    if(j%2===0){
      g.sheet(2,5,(u,v)=>{
        const p=q(.848+.157*v)
        const width=(u-.5)*.029*(1.-.826*v)
        return [offset(p,[.148*v,.062*sin(PI*v)+abs(width),width+.046*v*cos(a)]),[u,.314*v]]
      },S.harvest,pick(grass),true)
    }
  }
  for(const x of [-.438,.372]){
    const knots=Array.from({length:73},(_,j)=>{
      const t=j*tau/18
      return [x+j*.00054,.112+.102*cos(t),-.142+.143*sin(t),.0057]
    })
    g.tube(knots,4,S.plain,0x916c3d)
  }
  for(let i=0;i<38;i++){
    const x=r(-.913,.737),z=r(-.436,-.271),w=r(.0016,.0074)
    g.tube([[x,.009,z,w],[x+r(.018,.154),.006,z+r(-.041,.073),w*.27]],3,S.plain,pick(grass))
  }
  for(const x of [-.584,-.062,.352]){
    g.seat([x,0,.227],.133,.176,.81)
    g.seat([x,0,-.132],.155,.203,.78)
  }
}
function corn(g){
  const {r,pick}=g
  basket(g,[.606,.006,-.039],.264,.191,false,true)
  for(let j=0;j<9;j++){
    const t=j*2.39996,d=.155*sqrt(j/9),x=sin(t)*d,z=cos(t)*d
    cob(g,[.606+x,.118+.063*(1-d/.16),-.039+z],[x*4,.63,z*4],r(.133,.191),r(.03,.041),pick(ochre),false)
  }
  mat(g,[-.277,.001,.018],1.121,.807)
  for(let j=0;j<17;j++){
    const m=j%8
    const x=-.652+m*.112
    const z= j<8?-.318:j<16?-.034:.176
    cob(g,[x,.069,z],[r(-.267,.251),.033,1],r(.166,.238),r(.031,.049),pick(ochre),g.chance(.31))
  }
  for(let i=0;i<30;i++){
    const x=r(-.668,.145),z=r(.219,.456)
    const dx=r(-.077,.204),dz=r(-.074,.078),curl=r(.011,.077)
    g.sheet(2,4,(u,v)=>{
      const b=(u-.5)*.037*(.31+sin(v*PI))
      return [[x+dx*v,.033+v*curl*sin(PI*v)+abs(b)*.427,z+dz*v+b],[u*.411,.417*v],.9+.097*u]
    },S.harvest,pick(grass),true)
  }
  g.seat([-.314,0,.011],.287,.109,.431)
}
function repair(g){
  const tone=[0xb98153,0xc3a183,0xba8b5e,0xa87654,0xf3cb88]
  const timbers=[]
  for(let row=0;row<3;row++)for(let j=0;j<5-row;j++){
    const a=g.r(-.047,.063),x=g.r(-.89,-.684)
    const len=g.r(.787,1.08),h=.049+.077*row,z=(j-(4-row)*.5)*.094
    const rad=g.r(.033,.052),color=g.pick(tone)
    const loc=place([x,h,z],a)
    g.tube([[...loc(0,0,0),rad,rad*.937,.914],[...loc(len*.367,.006,.006),rad*.938,rad*.86,.78],
      [...loc(len*.871,0,-.007),rad*.866,rad*.92],[...loc(len,.003,-.011),rad*.814,rad*.847]],8,S.timber,color,{end:true,wrap:.237,repeat:.57,twist:.431,facets:.15})
    if(row===0)timbers.push(x+len*.5)
  }
  for(let j=0;j<5;j++){
    const x=timbers[j],z=(j-2)*.094
    g.seat([x-.288,.003,z],.073,.123,.644);g.seat([x+.288,.003,z],.073,.123,.644)
  }
  coil(g,[.58,.006,.102],.176,7,.011)
  ceramic(g,[.601,.003,-.227],.121,.151,3,0,0,0xdfa572)
  for(let j=0;j<43;j++){
    const x=g.r(-.811,.419),z=g.r(.241,.379),w=g.r(.006,.03)
    g.panel([[x,.004,z],[x,.011,z+w],[x+g.r(.013,.111),.006,z+w*.14]],S.plain,g.pick(tone),[[0,0],[0,1],[1,0]])
  }
}
function service(g){
  const pigment=g.pick([0,1,3])
  for(const [x,z,r,h,t] of [[-.591,-.017,.19,.267,1],[-.249,.086,.136,.148,3],[-.021,-.124,.147,.125,2],[.386,-.096,.211,.139,2],[.687,.14,.12,.073,2]]){
    ceramic(g,[x,.004,z],r,h,t,pigment,t===1?2:0)
    if(t===2&&r>.17)for(let j=0;j<3;j++)ceramic(g,[x,.008+.046*(j+1),z],r*.976,h*.974,2,pigment)
  }
  const c=g.pick(clay)
  for(let j=0;j<13;j++){
    const a=j*2.39996,x=.033+.192*sin(a)*sqrt(j/13),z=.217+.116*cos(a)
    const u=g.r(-.083,.05),v=g.r(-.041,.043)
    const rise=g.r(.008,.031)
    g.panel([[x,.004,z],[x+u,rise,z+.017],[x+u*.52,rise+.003,z+v],[x+.004,.005,z+v*.417]],S.plain,c,[[0,0],[1,0],[1,1],[0,1]],[.83,1,.93,.71])
  }
}
export function housework(mesh){
  for(const [kind,build] of [textiles,reeds,corn,repair,service,textiles].entries()){
    const g=workshop(91241+kind*809)
    build(g,kind)
    const name='terrace_lot'+kind,art=g.finish()
    // Retain the complete near footprint for the contact light. The
    // cheaper tiers never enqueue a duplicate patch at the same point.
    mesh(name,art,S.plain,role.trade)
    mesh(name+'L',simplify(art,447),S.plain,role.trade)
    mesh(name+'D',simplify(art,83,true),S.plain,role.trade)
  }
}
