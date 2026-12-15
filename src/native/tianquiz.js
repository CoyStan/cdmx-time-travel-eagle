import {merchantsHall} from './covered.js'
import {random} from './math.js'
import {surf as S} from './materials.js'
import {DETAIL,LIVE,SOLID} from './scene.js'
const {sin,cos,PI,round,abs,hypot,floor}=Math
const X=-628,Z=254.115
const sides=[-1,1]
// Tlatelolco. Keep the public aisles unroofed on both axes, with a
// broader swathe through to the bridges in the southern frontage.
export function greatMarket(env,{walk,garden,compound,room}){
  const {city,ground,mass,tree,scene}=env
  const rng=random(15653),r=(a,b)=>a+(b-a)*rng(),pick=a=>a[floor(rng()*a.length)]
  const plan=[
    [-42.73,-26.14, PI*.5,42.63,8.95,12,4.43,1,4,true,2,4,0],
    [-42.73,26.071, PI*.5,42.39,8.95,11,4.43,1,6,false,0,0,0],
    [ 42.73,-19.467,-PI*.5,28.48,9.28,8,4.016,2,3,false,0,0,2],
    [ 42.73,18.922,-PI*.5,27.18,8.698,7,4.476,3,2,true,3,4,2],
    [-20.37,-51.798,0,30.99,8.718,8,4.113,2,3,false,0,0,1],
    [ 20.67,-51.798,0,31.46,8.718,9,4.249,2,2,true,0,3,1],
    [-20.84,51.667,PI,31.35,9.46,8,4.967,0,2,true,4,4,0],
    [ 20.671,51.667,PI,31.53,9.46,8,4.967,0,5,true,0,4,0]
  ]
  const halls=plan.map(([x,z,angle,span,depth,bays,height,hue,entry,upper,start,highBays,zone],style)=>
    merchantsHall(env,{x:X+x,z:Z+z,angle,span,depth,bays,highBays,height,hue,entry,upper,
      timber:style===1||style===4,zone,start,style}))
  city.greatMarket={x:X,z:Z,halls}
  const edgeLanes=city.greatMarket.tracks=[]
  function traffic({stall,lane,person}){
    const cooks=[]
    // A flight path and two ranks of moving traders through each
    // pavilion. The lane is low, clear of the steps and side openings.
    function track(x,z,u,v,spacing,width,side=0,pauses=null){
      const path=lane(x,z,u,v,spacing,width)
      if(!path)return
      path.corridor=width
      if(side){path.market=side;path.bays=pauses}
      edgeLanes.push([x,z,u,v,width])
    }
    function through(x,z,u,v,...p){track(X+x,Z+z,X+u,Z+v,...p)}
    for(const hall of halls){
      const a=hall.at(hall.lo+.09,-1.481),b=hall.at(hall.hi-.09,-1.481)
      track(...a,...b,5.611,.559)
    }
    // Keep the north / south traverse and the two southern gangways
    // open. Not every pitch needs a roof. Cooking, the fish trade,
    // folded cloth and ceramics tend to stay together in a quadrant.
    const wool=[2,2,2,1,2,4,1],flowers=[3,3,3,4,0,1,3],pots=[1,1,2,1,1,0,3],produce=[0,0,0,3,0,4,1]
    const pitches=[6.626,12.432,18.181,23.844,29.526,35.227,40.884,46.521]
    for(const sx of sides){
      for(const sz of sides){
        const az=-sx*PI*.5
        const market=sx<0?sz<0?[pots,wool,flowers,wool]:[wool,wool,flowers,pots]:
          sz<0?[flowers,produce,pots,produce]:[produce,pots,produce,flowers]
        const prepared=sx>0&&sz>0?[0,1,2,1,3,5,3,6]:sx>0?[4,1,2,3,6,5,4,5]:
          sz<0?[7,8,4,6,8,3,6,9]:[7,8,8,7,9,4,5,6]
        const holes=[[],[],[],[]]
        const walkway=[2.112,11.68,22.635,32.719,40.011]
        const rows=[6.889,17.698,27.863,37.07]
        const slots=[[],[],[],[]]
        for(const [col,dist] of rows.entries()){
          const direction=(col===2&&sx<0||col===3&&sx>0&&sz===-1)?-1:1
          const orient=direction*az
          const base=r(-.233,.21)
          for(const [j,pitch] of pitches.entries()){
            // Two outward breaks for berths, one shorter cross lane on
            // either side of the long court and a pair of open corners.
            if(sx>0&&col>1&&(j===5||j===6))continue
            if(col>0&&j===(sx===sz?3:4))continue
            const a=X+sx*(dist+base+r(-.128,.147)),b=Z+sz*pitch+r(-.174,.182)
            const low=col===3||col===1&&sx>0&&sz>0||rng()<.219
            const fromEdge=col===3
            if(low){
              if(rng()<.081){holes[col].push([a,b]);continue}
              for(const end of sides){
                const k=pick(prepared)
                const yaw=orient+r(-.107,.09)
                const tall=r(.867,1.019)
                const x=a+sx*r(-.113,.09),z=b+end*r(1.257,1.423)
                cooks.push({x,z,yaw,k,tall,helper:rng()<(fromEdge?.267:.478)})
              }
            }else{
              const type=pick(market[col])
              stall(a,b,orient+r(-.083,.067),type)
              // Stock on the less crowded side. Avoid shade posts and
              // give the keeper space to work under the roof.
              if(rng()<.651){
                const ak=pick(prepared),da=r(2.433,2.621),bz=b+r(-1.01,1.071)
                cooks.push({x:a+sx*da*direction,z:bz,yaw:-orient+r(-.087,.059),k:ak,tall:r(.838,.93),helper:false})
              }
            }
            slots[col].push(b)
          }
        }
        for(const [j,offset] of walkway.entries()){
          const length=j>=3&&sx>0?32.654:j===4?45.981:49.14
          const start=sz<0?-length:3.18,end=sz<0?-3.18:length
          const stops=j<4?slots[j].map(b=>b-Z-(start+end)*.5):null
          through(sx*offset,start,sx*offset,end,j===0?2.387:j===4?3.642:2.891,j===0?1.041:j===4?.63:.866,
            stops?.length&&j!==2?sx:0,stops)
        }
        const crossing=pitches[sx===sz?3:4]*sz
        through(sx*11.616,crossing,sx*40.329,crossing,3.667,.689)
        if(sx>0){
          const dest=sz>0?37.175:-39.445
          through(22.611,dest,51.66,dest,2.913,.971)
          for(const offset of [32.76,39.732])through(offset,sz*41.165,offset,sz*48.548,4.1,.656)
        }
        for(const [col,d]of rows.entries())for(const [a,b]of holes[col]){
          // A pair comparing a bolt. Their local look and hand transfer
          // share a transaction, separate from the nearest selling mat.
          const id=20316+cooks.length
          for(const end of sides){
            const p=person(a+end*.533,1.62,b+(end>0?.129:-.129),-end*1.865,2)
            p.exchange={kind:sz<0?2:3,id:id+col*67,yaw:p.a}
          }
        }
      }
    }
    // Public access and arrivals from the water.
    through(-52.712,-1.463,51.612,-1.463,2.571,1.003)
    through(-51.606,1.537,52.311,1.537,2.454,.986)
    for(const s of sides){
      through(0,46.411*s,0,61.601*s,3.213,.822)
      through(-39.57,s*49.342,39.27,s*49.342,3.477,.719)
      through(-42.76,s*64.174,47.606,s*64.174,3.872,.776)
      through(s*54.146,-56.361,s*54.146,55.925,4.626,.769)
    }
    return {x:X,z:Z,run(lot,assist){
      for(const {x,z,yaw,k,tall,helper}of cooks){
        const shop=lot(x,z,yaw,k,tall,-1)
        if(!helper||!shop)continue
        const a=x+sin(yaw)*1.891,b=z+cos(yaw)*1.891
        assist(a,b,yaw+PI,shop)
      }
    }}
  }
  city.northernTrade=traffic
}

