import {timberLanding} from './landing.js'
// Broad flight of steps and projecting piers. The east landing and the
// ceremonial terrace inform this composition. The western water entry is
// an invention for the central flight lane, not an excavated floor plan.
import {surf as S} from './materials.js'
import {random} from './math.js'
import {SOLID,DETAIL,LIVE} from './scene.js'
const pi=Math.PI

export function watergate({scene,city,ground,mass,block},side){
  const {place,pack:{props:P}}=scene
  const rng=random(792+side), R=(a,b)=>a+rng()*(b-a)
  const pick=a=>a[Math.floor(rng()*a.length)]
  const theta=side>0?0:pi
  const width=side>0?9.45:8.9
  const throat=width*.5
  const arm=8.42-throat
  const center=8.42-arm*.5
  const pier=side>0?131.54:133.08
  const top=side>0?116.62:119.48
  const run=side>0?5.98:6.64
  const light=[0xc7bda7,0xb1a898,0xbfae94,0xb2ab98,0xd5c6ae,0xb3a08a]
  const dark=[0xb8a997,0xb7a58f,0x8f8776,0xaba297,0xa49a86,0x958875]
  const stone=(x,y,z,w,h,d,c=pick(light),yaw=0,shape='ashlar',far=236)=>{
    mass(S.basalt,c,x,y,side*z,w,h,d,{shape,far,yaw,mask:DETAIL,size:2.41+rng()*.52})
  }
  const prop=(key,x,y,z,a=0,s=1,c=0xffffff)=>{
    place(key,x,y,side*z,a+theta,s,s,s,c,165,DETAIL)
  }
  // The collision flight has the same tread heights as the individual
  // rough-edged capstones. Submerged courses deepen toward the canal.
  block(0,side*(110+top)*.5,16.84,top-110,1.6,S.paving,0xede4cc)
  const risers=10
  for(let k=0;k<risers;k++){
    const z=top+(k+.5)*run/risers,h=(risers-k)*1.6/risers
    const step=run/risers
    block(0,side*z,width+.027,step+.01,h-.018,S.basalt,0xb5ab9d,false)
    let x=-throat
    while(x<throat){
      const span=throat-x,w=span<1.78?span:R(.72,1.43)
      stone(x+w*.5,h-.253,z,w-.005,.253+R(-.007,.009),step+.064,pick(light),R(-.014,.014))
      x+=w
    }
    mass(S.basalt,0xaf9f8c,0,h-.261,side*z,width,.249,step+.025,{far:2000,ao:.517})
    ground.add(-throat,side*z-step*.5,throat,side*z+step*.5,h)
    for(const s of [-1,1]){
      stone(s*(throat-.261),h-.056,z,.513,.375,step+.038,0xc9b899)
      if(k%2===0)stone(s*(throat-.268),h+.284,z,.383,.084,.391,0xd5b18b,.06*rng())
    }
  }
  for(const s of [-1,1]){
    const x=s*center
    const depth=pier-top
    block(x,side*(top+pier)*.5,arm,depth,1.6,S.paving,0xe8d3b3)
    // Staggered stone courses. Inner faces are visible from down in a boat.
    for(let row=0;row<5;row++){
      const h=row*.37-.226, w=R(.871,1.213)
      const lo=Math.max(top,pier-depth+run-row*.693)
      for(let u=lo;u<pier;u+=w){
        const dz=Math.min(pier-u,w)
        stone(s*(throat+.095),h,u+dz*.5,.45,.377,dz-.002,pick(dark),R(-.019,.019))
      }
      const n=Math.round(arm/w)
      for(let k=0;k<n;k++){
        const a=s*(throat+arm*(k+.5)/n)
        stone(a,h,pier-.062,arm/n-.013,.382,.42,pick(dark),R(-.013,.013))
      }
    }
    for(let i=0;i<2;i++){
      const z=top+(i+.5)*depth*.5
      place('Basalt'+Math.floor(rng()*3),8.35*s,0,z*side,s*pi*.5,depth/12,1,.938,0xd5c6b4,179,DETAIL)
    }
    for(let j=0;j<4;j++)stone(s*(throat+(j+.5)*arm/4),1.526,pier-.081,arm/4,.213,.56,0xd3bc9f)
    const offset=.11+(s<0?.34:0)
    for(const a of [-1,1]){
      const bx=x+a*1.21
      const by=R(2.18,2.59)
      ground.cover.post(bx,-.28,side*(pier+.336),.153,by)
      mass(S.timber,0xa0886b,bx,-.28,side*(pier+.336),.249,by,.236,{shape:'stake',mask:DETAIL,far:129,yaw:rng()})
      for(let j=0;j<4;j++)mass(S.timber,0xead2a4,bx,by-.42-.044*j,side*(pier+.336),.302,.047,.294,{shape:'stake',mask:LIVE,far:74})
    }
    // A painted lintel and woven emblem face arriving canoes.
    place(P.band[s>0?0:1],s*6.91,5.385,side*128.958,theta,1.45,.76,1,0xf0ca8e,120,DETAIL)
    mass(S.timber,0xba985f,s*6.91,5.89,side*129.16,1.627,.093,.121,{far:234,mask:DETAIL})
    place(s===-1?'pendant1':'pendant0',s*6.91,5.9,side*129.23,theta,1.236,2.39,1.26,0xffffff,327,DETAIL,0,[3.11*rng(),0,0,0])
    ground.cover.block(s*6.91,5.829,side*129.16,1.719,.212,.191,0,'post')
    ground.cover.block(s*6.91,3.45,side*129.25,1.38,2.449,.271,0,'cloth')
    const brazier=s*(throat+.537)
    mass(S.basalt,0x847868,brazier,1.58,side*(pier-.864),.923,.55,.949,{shape:'talud22',mask:SOLID})
    stone(brazier,2.079,pier-.864,.887,.22,.887,0xa3442e)
    mass(S.basalt,0x6b5342,brazier,2.28,side*(pier-.864),.74,.284,.74,{shape:'stake',far:197,mask:DETAIL})
    ground.add(brazier-.41,side*(pier-.864)-.436,brazier+.41,side*(pier-.864)+.436,2.562)
    city.smoke.push([brazier,2.52,side*(pier-.864),.513])
    prop(P.jars,x+.217,1.61,pier-.851,offset,.94,pick([0xc96842,0xe5a966,0xd69861]))
    prop(P.basket,s*(throat+.953),1.616,123.727,s*1.43,.934,0xcb9346)
    prop(P.jars,s*7.617,1.608,122.129,s*1.31,1.117,0xb5794c)
    timberLanding(ground.cover,s*6.942,0,side*(pier+.11),theta,.804,1,.961)
    place('Steps',s*6.942,0,side*(pier+.11),theta,.804,1,.961,0xe7cfb2,161,DETAIL)
    city.standing.push([s*7.58,1.618,side*(pier-1.565),theta-.88*s,3])
    city.standing.push([s*6.61,1.618,side*(124.14+.85*rng()),theta+1.269*s,2])
    city.standing.push([s*5.31,1.618,side*(126.92+.32*rng()),theta+.421*s,3])
    city.standing.push([s*3.36,.49,side*(top+7.51*run/risers),theta+.413*s,2])
    if(s!==side)city.standing.push([s*2.914,1.614,side*(top-.748),theta-.66*s,0])
  }
  // Lanes quayside and across the head of the stairs.
  city.walks.push([-7.02,side*113.58,7.02,side*113.58])
}
