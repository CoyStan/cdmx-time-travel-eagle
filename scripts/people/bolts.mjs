// Folded mantle cloth and a pyramid of bolts on the carrying frame.
// Signed dye marks distinguish textiles from the wearer's huipil and
// straps. Keep a separate hem, twill wrappings, and a strip wound up
// inside each circular end of the roll.
import {workshop,tau} from '../scenery/workshop.mjs'
import {surf as S} from '../../src/native/materials.js'
const {sin,cos,abs,exp,sign,pow,PI}=Math
const bend=(a,p)=>sign(a)*pow(abs(a),p)
const grain=0xf3eadc
export function bolts(w,h,z){
  const seed=workshop(60723)
  const {r,pick}=seed
  // A flat pack has repeated layers compressed together at the lashings.
  function parcel(b,dh,breadth,width,key){
    const x=r(-.018,.019),tilt=r(-.009,.008),lean=r(-.055,.055),phase=r(0,tau)
    const g=workshop(8162+key)
    function sample(u,t,e=1){
      const a=(u-.5)*width,k=abs(u-.5)
      const cinch=exp(-2027*(k-.112/width)**2)
      const fray=sin(31*u+phase+2*t)*.0036+cos(23*u-9*t)*.0021+cos(12*u+t+phase)*.0038
      const f=.5*breadth*bend(cos(t),.43),y=.5*dh*bend(sin(t),.486)
      const end=cos(12*u+t*3.)*.005
      const n=e*(1.-.083*cinch-.051*(2*k)**13)
      return [x+a+lean*f+e*end,b+dh*.5+n*(y+.28*fray)+tilt*(u-.5)+.003*sin(7*u+phase),
        z-.027-lean*a+n*(f+.71*fray)]
    }
    g.sheet(18,22,(u,v)=>{
      const t=tau*(v+.224),fold=sin(19*v+phase)*.076
      return [sample(u,t),[u+.017*sin(v*6),v],.686+fold+.196*sin(t)]
    },S.brocade,grain)
    for(const s of [-1,1]){
      const side=.5+s*.5
      g.sheet(18,4,(u,v)=>{
        const p=sample(side,u*tau,v)
        p[0]+=.009*sin(2.91*tau*u)*sin(PI*v)
        return [p,[u*.317,v],.316+.419*v-.171*sin(4*PI*v)]
      },S.brocade,grain,s===-1)
      for(const t of [.092,.553]){
        const edge=Array.from({length:10},(_,j)=>{
          const p=sample(side,t*tau+.153*sin(j*2.991),.86-.076*j)
          return [p[0]+s*.004,p[1]+.003,p[2],.0031]
        })
        seed.tube(edge,4,S.loom,0xab8664)
      }
    }
    const line=Array.from({length:29},(_,i)=>{
      const q=sample(i/28,PI+.162+.126*sin(i*.679),1.014)
      return [...q,.0027]
    })
    seed.tube(line,5,S.loom,pick([0xc49b59,0xe7d5ac,0x6a3424]))
    w.three(g.finish(),S.brocade,grain,2,-key/9)
  }
  parcel(h+.005,.109,.293,.393,1)
  parcel(h+.109,.089,.285,.418,2)
  parcel(h+.193,.117,.277,.423,3)

  function roll(b,d,length,R,key){
    const g=workshop(176541+key)
    const x=r(-.018,.021),incline=r(-.105,.067),slip=r(-.026,.011)
    function surface(u,a,e=1){
      const pinch=exp(-1790*(abs(u-.5)-.112/length)**2)
      const k=e*R*(1.+.024*sin(4*a+u*5.99)+.019*cos(11*a-19*u)-.093*pinch)
      const f=cos(a)*k,t=sin(a)*k
      return [x+length*(u-.5)+incline*f+.0034*e*cos(3*a+key),
        b+t*.96+slip*(u-.5)+.004*sin(3*PI*u),z+d+f-incline*length*(u-.5)]
    }
    const start=r(-.76,.76)
    g.sheet(19,23,(u,v)=>[surface(u,v*tau+start),[v,u],.82+.17*sin(v*tau+start)],S.brocade,grain)
    for(const s of [-1,1]){
      const end=(s+1)*.5
      g.sheet(24,7,(u,v)=>{
        const a=u*tau
        const p=surface(end,a,v)
        p[0]+=s*(.002*sin(v*11.)-.006*(1.-v))
        return [p,[.177+.167*cos(a)*v,.164+.14*sin(a)*v],.281+.449*v]
      },S.loom,grain,s<0)
      const path=[]
      for(let i=0;i<92;i++){
        const t=i/91.
        const p=surface(end,tau*t*4.32+start,.094+.856*t)
        path.push([p[0]+s*.0039,p[1],p[2],.0036+.0007*sin(t*5.12)])
      }
      g.tube(path,4,S.loom,0xfff9df,{repeat:.061})
    }
    w.three(g.finish(),S.brocade,grain,2,-key/9)
    // Tie each bolt at either side of the frame so it travels as one.
    w.parcel?.(seed,'roll',key)
    for(const sign of [-1,1]){
      if(sign===-1&&key===4)continue
      const u=.5+sign*.334
      for(const move of [-.009,.011]){
        const cord=[]
        for(let j=0;j<=16;j++){
          const theta=j*tau/16
          cord.push([...surface(u+move+.0043*sin(theta*7),theta,1.022),.0031])
        }
        seed.tube(cord,4,S.plait,0xefce95,{repeat:.21})
      }
    }
  }
  roll(h+.371,-.099,.519,.074,4)
  roll(h+.377,.039,.414,.076,5)
  roll(h+.505,-.038,.568,.081,6)

  // Soft wrapping cords slide across the edges of the top bolt. One
  // pair of loops hangs loose at the knots.
  w.parcel?.(seed,'ties')
  for(const s of [-1,1]){
    const x=.112*s
    for(let j=0;j<3;j++){
      const X=x+(j-1)*.0053
      const path=[[.14,.137],[-.001,.106],[-.041,.057],[-.044,-.168],[.059,-.186],
        [.274,-.183],[.393,-.174],[.498,-.139],[.565,-.094],[.588,-.041],[.573,.022],
        [.446,.109],[.308,.139],[.14,.137]]
      seed.tube(path.map(([y,v])=>[X+.0027*sin(y*41+j),h+y,z+v,.0049]),6,S.plait,0xe0b574,{repeat:.057})
    }
    const knot=[]
    for(let k=0;k<29;k++){
      const t=k/28,a=tau*3.4*t
      knot.push([x+.015*sin(a),h+.252+t*.026,z-.187-.012*cos(a),.0042])
    }
    seed.tube(knot,5,S.plait,0xc18c49)
    for(let n=0;n<2;n++){
      const loop=Array.from({length:15},(_,k)=>{
        const a=k/14*PI,c=n?.037:-.027
        return [x+c*sin(a)*(1.+.51*cos(a)),h+.26-.046*sin(a)+.013*cos(a),z-.194-.021*sin(a),.0031]
      })
      seed.tube(loop,5,S.plait,0xe1c688)
    }
  }
  w.three(seed.finish(),S.plain,0xffffff,2)
}
