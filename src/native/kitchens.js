// Low market lots along the back of covered shops. True occupied depth
// matters here. An open second aisle must remain for the through traffic.
// This stage appends to the route list so earlier actors keep their IDs.
import {random} from './math.js'
import {LIVE,DETAIL,SOLID} from './scene.js'
import {griddle,cauldron} from './ranges.js'
const {min,max,abs,cos,sin,PI,floor,hypot}=Math
export function kitchens(scene,city,ground,stalls,people,person,custom=null){
  const shops=custom?city.shops:city.shops=[]
  if(!scene.pack.models.trade_fire0)return
  const rng=random(177718)
  const rnd=(a,b)=>a+(b-a)*rng(),pick=a=>a[floor(rng()*a.length)]
  const space=ground.cover,y=1.618
  const near=[],out=[]
  function openPoint(x,z,r,h=.657){
    if(near.some(p=>hypot(p.x-x,p.z-z)<r+.32))return false
    if(scene.grounding.clearance(x,y,z,r)<-.026)return false
    for(const o of space.query(out,x,y,z,r,-.06,h)){
      const u=abs((x-o.x)*o.c-(z-o.z)*o.s),v=abs((x-o.x)*o.s+(z-o.z)*o.c)
      const d=o.round?hypot(u,v)-o.w:hypot(max(0,u-o.w),max(0,v-o.d))
      if(d<r-.018)return false
    }
    return true
  }
  const plan=custom?[[city.markets.length,[custom.x,custom.z]]]:city.markets.entries()
  for(const [market,[X,Z]] of plan){
    near.length=0
    for(const p of people)if(!p.lane&&abs(p.y-y)<.31&&abs(p.x-X)<26&&abs(p.z-Z)<26)near.push(p)
    function lot(x,z,yaw,kind,scale,stall){
      const s=sin(yaw),c=cos(yaw),cooking=kind<4
      const loc=(u,v)=>[x+scale*(c*u+s*v),z+scale*(c*v-s*u)]
      if(!openPoint(x,z,.334*scale,1.16))return
      for(const u of [-.778,0,.778]){
        const at=cooking?.471:.658
        if(!openPoint(...loc(u,at),.361*scale))return
        if(!openPoint(...loc(u,.083),.214*scale))return
      }
      const origin=cooking?[x,z]:loc(0,.731)
      const name=cooking?'trade_fire'+kind:'trade_mat'+(kind-4)
      const tint=rnd(.874,1.173)
      const color=[tint,tint*rnd(.864,1.102),tint*rnd(.805,1.125)]
      const step=(tag,lo,hi,mask)=>scene.place(name+tag,origin[0],y,origin[1],yaw,scale,scale,scale,color,hi,mask,lo)
      const first=step('',0,cooking?13:12,LIVE)
      if(cooking){
        scene.commonBounds(first,step('_mid',13,33,DETAIL))
        scene.commonBounds(first,step('_low',33,63,DETAIL))
        scene.commonBounds(first,step('_small',63,128,SOLID))
      }else{
        scene.commonBounds(first,step('_mid',12,34,DETAIL))
        scene.commonBounds(first,step('_small',34,93,DETAIL))
      }
      const worker=person(x,y+.003,z,yaw,2)
      worker.job=5
      worker.size=worker.width=scale
      worker.exchange={id:10800+shops.length,yaw,kind:[0,1,1,4,0,4,1,2,2,3][kind]}
      worker.counter=kind
      near.push(worker)
      const shop={x,y,z,yaw,kind,scale,market,stall,worker}
      shops.push(shop)
      function guard(u,v,w,h,d){
        const [px,pz]=loc(u,v)
        space.block(px,y,pz,scale*w,scale*h,scale*d,yaw,'goods')
      }
      if(cooking){
        worker.preparing=kind+1
        // Tallest objects are to the sides of the working surface.
        const center=[.27,.271,.472,.105][kind]
        guard(0,.613,.575,center,.578)
        for(const side of [-1,1])guard(side*.714,.314,.565,[.429,.373,.524,.532][kind],.739)
        if(kind===1||kind===2){
          const pot=kind===1?griddle:cauldron
          const [a,b]=loc(0,pot.z)
          city.smoke.push([a,y+.051*scale,b,(kind===1?.188:.157)*scale,'embers'])
          city.smoke.push([a,y+pot.top*scale,b,(kind===1?.154:.207)*scale,'steam'])
        }
      }else{
        guard(.741,.549,.487,[.402,.384,.461,1.191,1.236,.42][kind-4],.514)
        guard(-.142,.585,1.348,[.124,.096,.208,.528,.534,.836][kind-4],.679)
      }
      return shop
    }
    function assist(x,z,a,partner){
      if(!openPoint(x,z,.42,1.749))return
      const helper=person(x,y,z,a,2)
      helper.exchange={...partner.worker.exchange,yaw:Math.atan2(partner.x-x,partner.z-z)}
      helper.a=helper.exchange.yaw+rnd(-.26,.26)
      helper.atShop=partner.kind
      near.push(helper)
      return helper
    }
    if(custom){
      for(const p of people)if(!p.lane&&abs(p.y-y)<.31&&abs(p.x-X)<56&&abs(p.z-Z)<61&&
          (abs(p.x-X)>=26||abs(p.z-Z)>=26))near.push(p)
      custom.run(lot,assist)
      continue
    }
    // Food preparation takes two consecutive pitches, with a load of
    // raw material, hot dish or finished wares within the same group.
    for(const side of [-1,1])for(const [band,R] of [6.81,17.38].entries()){
      for(const end of [-1,1]){
        const set=pick([[0,1,2,4,5,3],[1,0,9,3,3,6],[2,5,4,1,0,9],[9,6,1,2,0,4],[3,5,6,9,7,8]])
        for(let j=0;j<3;j++){
          const pitch=5.645+j*5.62
          const idx=stalls.findIndex(([x,z])=>abs(x-X-side*R)<1&&abs(z-Z-end*pitch)<.77)
          const offset=R+2.482
          for(let t=0;t<2;t++){
            const k=set[2*j+t]
            const scale=rnd(.864,k<4?.998:.918)
            const yaw=side*PI*.5+rnd(-.082,.082)
            const z=Z+end*(pitch+(t-.5)*2.647+rnd(-.113,.139))
            const x=X+side*(offset+rnd(-.066,.097))
            if(t===1&&rng()<.24&&idx>=0){
              const prev=shops.at(-1)
              if(prev&&prev.stall===idx&&assist(x+side*.184,z-end*.31,yaw,prev))continue
            }
            lot(x,z,yaw,k,scale,idx)
          }
          if(idx<0){
            // In an open bay turn the sellers toward one another. A helper
            // stays out of the central lane and brings the next bowl.
            const yaw=-side*PI*.5
            const z=Z+end*pitch
            const q=lot(X+side*(R+.73),z+end*.884,yaw,pick([1,2,3,9,6]),.998,idx)
            if(q)assist(X+side*(R-1.27),z+end*.91,yaw,q)
            const r=lot(X+side*(R+.49),z-end*1.497,yaw+.071,pick([0,3,4,5,9]),.916,idx)
            if(r)assist(X+side*(R-1.24),z-end*1.364,yaw,r)
          }
        }
      }
    }
  }
}

