import {ways} from './ways.js'
import {surf as S} from './materials.js'
import {random} from './math.js'
import {SOLID,DETAIL,LIVE,EYE,MIRROR,NEAR,WORLD} from './scene.js'
import {channels} from './channels.js'
import {domestic} from './patios.js'
import {tlatelolco} from './tlatelolco.js'
import {watergate} from './watergate.js'

const {abs,min,max,sin,cos,sqrt,hypot,round,PI}=Math
const base=1.6,half=PI*.5
export function neighborhoods(env){
  const {scene,city,ground,mass,block,tree}=env
  const {pack:{props:P},place}=scene
  const {shore,garden,farm,bridge}=channels(env)
  const {compound,room}=domestic({...env,garden})
  const rng=random(18613),R=(a,b)=>a+rng()*(b-a),pick=a=>a[rng()*a.length|0],chance=f=>rng()<f
  const walk=(...args)=>city.walks.push(args)
  const water=(...args)=>city.canals.push(args)
  function road(x,z,w,d,major=false){
    mass(major?S.paving:S.earth,major?0xe8ceaa:0xe5c799,x,base+.014,z,w,1,d,{shape:'floor',far:800,mask:DETAIL})
  }
  // District sanctuaries. Different footprints, courses and platforms from
  // the paired Templo Mayor. Color is more concentrated at the summit.
  function sanctuary(x,z,w,d){
    const k=pick([3,4,5]),span=min(27,w-6,d-9),h=R(10.6,21.1),tier=h/k
    const color=pick([0x316471,0x984231,0x894230,0x287370,0xa55032])
    const size=span*.393
    const baseCol=pick([0xf2e5cb,0xeac8a2,0xf1dabc,0xfaf1da])
    const box=(x,y,z,w,h,d,c,shape='box',id=S.lime)=>{
      mass(id,c,x,y,z,w,h,d,{shape,ao:.66})
      ground.add(x-w/2,z-d/2,x+w/2,z+d/2,y+h)
    }
    for(let i=0;i<k;i++){
      const t=i/k,b=span-(span-size)*t,v=base+t*h
      box(x,v,z,b,tier*.2,b,i%2?0xb88e68:0xa9825d,'box',S.basalt)
      box(x,v+tier*.19,z,b*.99,tier*.72,b*.99,baseCol,'talud22')
      box(x,v+tier*.88,z,b*.86,tier*.16,b*.86,i%2?color:baseCol)
      box(x,v+tier*.964,z,b*.87,.123,b*.87,0xf2e7ce)
    }
    const steps=round(h/.41)
    for(let j=0;j<steps;j++){
      const dy=(j+1)/steps*h,zz=z+.671*span-j/steps*(.671*span-size*.475)
      box(x,base,zz-1.43,4.36,dy,3.36,0xb9ad99,'box',S.basalt)
      for(const s of [-1,1])box(x+s*2.63,base,zz-1.11,.91,dy+.42,2.81,j%8?baseCol:color)
    }
    const top=base+h
    box(x,top,z,size*.76,5.2,size*.68,color)
    box(x,top+.01,z+size*.34,size*.31,3.77,.27,0x312117)
    box(x,top+4.65,z,size*.844,.81,size*.74,0xfceac4)
    for(const s of [-1,1]){
      box(x+s*size*.319,top,z+size*.379,.79,4.62,.93,baseCol)
      box(x+s*size*.314,top+3.82,z+size*.366,1.01,.33,1.23,color)
    }
    if(chance(.33)){
      place('reed0',x,top+5.41,z,0,size*.93,3.96,size*.833,0xdcb276,1200,SOLID)
      ground.add(x-size*.43,z-size*.39,x+size*.43,z+size*.39,top+9.2)
    }else{
      for(let j=-3;j<=3;j++)box(x+j*size*.121,top+5.4,z+size*.27,.62,1.42,.54,color,'talud34')
    }
    city.towers.push([x,top+6.8,z])
    city.smoke.push([x+2.4,top+.36,z+size*.44,.78])
    road(x,z,span+6,span+6,true)
  }
  function grove(x,z,w,d){
    const n=max(1,round(w/3.91))
    for(let i=0;i<n;i++){
      const u=x+w*((i+.5)/n-.5)
      garden(u,z,w/n-.57,d-.78,base)
      if(chance(.64))tree(u,z+R(-.41,.41)*d,R(4.83,11.97),chance(.38)?1:0)
    }
  }
  // Rows are subdivided independently, then interrupted by lanes and small
  // cross alleys. This keeps orthogonal major axes while varying party walls.
  function split(lo,hi,goal,gap){
    const total=hi-lo,n=max(1,round((total+gap)/goal))
    const spans=[]
    let cursor=lo
    for(let i=0;i<n;i++){
      const size=(hi-cursor-gap*(n-i-1))/(n-i)
      const end=i===n-1?hi:cursor+size*R(.81,1.19)
      spans.push([cursor,end]);cursor=end+gap
    }
    return spans
  }
  const shrines=new Set(['-2,1,0','1,-1,0','-3,-1,1','4,1,1','3,-1,2','-4,1,1','2,1,2','-1,-1,2','-5,-1,0','5,1,0'])
  const markets=new Set(['2,-1,0','-3,1,0','1,-1,1','-2,1,1','4,1,2','-4,-1,2','3,-1,1'])
  function district(a,b,l,r,id,side,index,outer,canalA,canalB){
    const x=(l+r)/2,z=(a+b)/2,w=r-l,d=b-a,central=index===0
    const key=[id,side,index].join(',')
    const wealth=max(.041,min(.92,1.03-hypot(x,z)/476+R(-.25,.13)))
    const west=id>0,market=markets.has(key)&&w>48&&d>45
    const plaza=shrines.has(key)&&d>52&&w>54
    const isGate=central&&abs(id)===1
    const paved=market||plaza
    block(x,z,w,d,base,paved?S.paving:S.earth,paved?0xe0cab0:pick([0xcaa887,0xceb493,0xd3b18a,0xc29c79,0xd7bb9e]))
    const setback=central&&west?5.32:3.93,back=3.38
    const left=l+(side===1?setback:back),right=r-(side===1?back:setback)
    const innerL=side===1?l:r,outerL=side===1?r:l
    const inner=innerL+side*(setback-.76)
    const alongA=a+3.04,alongB=b-3.07
    const rim=(t,d,e)=>[t,d,e]
    if(canalA)shore(x,a,PI,w,central,true)
    if(canalB)shore(x,b,0,w,central,true)
    shore(innerL,z,-side*half,d,central,true)
    shore(outerL,z,side*half,d,false,true)
    if(!market){
      walk(innerL+side*(setback-1.94),a+2.2,innerL+side*(setback-1.94),b-2.2)
      if(chance(.73))walk(outerL-side*1.89,a+3.21,outerL-side*1.89,b-3.41)
    }
    if(central||wealth>.42)road(innerL+side*setback*.53,z,setback*.89,d-.34,central&&wealth>.22)
    if(chance(.87))walk(l+2,a+1.94,r-2,a+1.94)
    if(chance(.65))walk(l+2,b-1.85,r-2,b-1.85)
    let L=left,H=right,A=alongA,B=alongB
    if(market||plaza){
      const mx=innerL+side*(market?23.29:25.33),mz=id===2&&central?211:a+min(d*.5,25.71)
      if(market)city.markets.push([mx,mz])
      else sanctuary(mx,mz,43,44)
      if(side===1)L=mx+24.8
      else H=mx-24.8
      walk(mx+side*22.71,alongA,mx+side*22.71,alongB)
      const edge=mz+23.45
      if(B-edge>13.71){
        const n=round((edge-mz+23.45)/21)
        for(let i=0;i<n;i++)compound(mx+(i+.5-n/2)*44/n,(edge+B)*.5,44/n-.4,B-edge,wealth,-2)
      }else if(B-edge>4.11)grove(mx,(edge+B)*.5,39,B-edge)
      if(plaza)for(const s of [-1,1]){
        const v=mx+s*18.38
        walk(v,mz-18.19,v,mz+22.28)
        for(let j=0;j<4;j++)tree(v-s*2.15,mz-17.4+j*8.31,R(4.1,9.22),1)
      }
    }
    if(H-L<14.63){
      if(H-L>3.6)grove((L+H)*.5,z,H-L,d-9.52)
      return
    }
    const alleys=split(A,B,wealth>.63?26.82:21.89,2.43)
    for(const [z1,z2] of alleys){
      const units=split(L,H,R(20.2,27.32)+(wealth>.64?3.3:0),chance(.77)?.31:1.84)
      const dz=z2-z1,cz=(z1+z2)*.5
      for(const [x1,x2] of units){
        const dx=x2-x1,cx=(x1+x2)*.5
        const frontage=side>0?x1===L:x2===H
        if((!central||!frontage)&&chance(.058+.206*max(0,.593-wealth))||dx<12.8||dz<11.6)grove(cx,cz,dx-.8,dz-.8)
        else compound(cx,cz,dx,dz,wealth,frontage?-side:0)
      }
      if(z2<B-.02){
        if(chance(.67))walk(L+.3,z2+1.21,H-.3,z2+1.21)
        if(chance(.26))road((L+H)/2,z2+1.14,H-L,1.84)
      }
    }
  }
  // Uninterrupted grand channels and several narrow feeders. Coordinates in
  // metres. -Z points east, so the original primary approach remains open.
  const bands=[
    [-6,-548,-451],[-5,-441,-338],[-4,-321,-258],[-3,-251,-185],[-2,-173,-122],
    [-1,-110,-8],[0,8,110],[1,123,173.37],[2,186.63,252.1],
    [3,252.1,321.6],[4,336.4,433.5],[5,445,531]
  ]
  for(const [id,a,b] of bands){
    const z=(a+b)*.5,d=b-a
    for(const side of [-1,1]){
      const center=id===0||id===-1
      const start=center?123:id>0?11:8.6
      const reach=(side<0?606:516)*sqrt(max(.01,1-(z/576)**2))
      const end=max(start+45,reach+R(-25,23))
      const firstWidth=centralWidth(id,side)
      let cursor=start,index=0
      const spans=[]
      while(cursor<end-18){
        const next=min(end,cursor+(index===0?firstWidth:R(61,141)))
        let to=next
        const cut=R(5.18,9.79)
        // Align some branches to form longer waterways, others end at a quay.
        if(cursor<164&&to>150&&to<232&&end>229)to=174
        if(cursor>204&&cursor<302&&to>341&&end>417)to=354
        if(end-to<53)to=end
        if(to-cursor<28)to=min(end,cursor+57.5)
        if(to<end&&end-to<28)to=end
        const l=side===1?cursor:-to,r=side===1?to:-cursor
        const gap=to===174?12:to===354?11:cut
        if(to<end){
          if(d>60&&gap>=7.43)water(side*(to+gap*.5),a+2,side*(to+gap*.5),b-2,gap*.5)
          if(chance(.74))bridge(side*(to+gap*.5),z+R(-.31,.31)*d,gap+.52,false)
        }
        spans.push([l,r,index])
        cursor=to+gap;index++
      }
      for(const [l,r,k] of spans)district(a,b,l,r,id,side,k,k===spans.length-1,id!==3,id!==2)
      // Earlier reclamation lies under the stone districts, narrow farms
      // and the occasional boat shed survive on the irregular outer shore.
      if(!center){
        const ext=R(39,111),gap=R(6.03,14.8)
        if(side<0&&id===2)farm(-447,497,ext,d-4.5)
        else if(side<0&&id===3)farm(-535,510,ext,d-4.5)
        else farm(side*(end+gap+ext*.5),z,ext,d-4.5)
      }
    }
  }
  function centralWidth(id,s){
    if(id===2&&s===-1)return 104
    if(id===1&&s===-1)return 107
    if(id===-1||id===0)return 79
    return pick([74,89,114,126,163])
  }
  for(const [z,gap,reach] of [[-446,10,358],[-329.5,17,493],[-179,12,537],[180,13.26,569],[329,14.8,487],[439.25,11.5,394]]){
    water(-reach,z,reach,z,gap/2)
    for(let x=-reach+R(52,146);x<reach;x+=R(97,186)){
      if(abs(x)<36||z===180&&x<0&&x>-129)continue
      if(ground.at(x,z-gap*.5-1)&&ground.at(x,z+gap*.5+1))bridge(x,z,gap+.42,true)
    }
  }
  for(const [x,z,span,rot] of [[0,144.125,22.9,false],[0,280.2,22.65,false],[0,398,22.7,false],
    [0,-154,17.71,false],[0,-282,17.71,false],[0,-384,17.71,false],
    [-116.5,-58,13.35,false],[116.5,56,13.37,false]]){
    bridge(x,z,span,rot)
  }
  // Complete the turn in the basin between pier and bridge. A broadside
  // canoe under the span closes both the shipping and the flight lane.
  water(0,132.57,0,517,11)
  water(0,-136.15,0,-539,8.6)
  for(const side of [-1,1]){
    // Crossings and the three causeway approaches. No portals block the
    // central flight lane. Banked stair landings permit water-level flight.
    watergate(env,side)
    block(side*122.28,0,24.54,16,base,S.paving)
    block(side*373.35,0,477.58,16,base,S.paving)
    walk(side*103.1,2.9,side*137.9,2.9)
    walk(side*111,-3.1,side*141.1,-3.1)
    walk(5,side*130,5,side*16);walk(-4,side*13,-4,side*131)
    for(const s of [-1,1])for(const z of [-1,1]){
      const a=s*6.91,b=z*128.31
      const [x1,z1]=side===1?[a,b]:[b,a]
      mass(S.basalt,0xd0b595,x1,base,z1,1.93,1.25,1.93,{shape:'talud22'})
      mass(S.lime,0x944432,x1,base+1.19,z1,1.59,.39,1.59)
      mass(S.lime,0xffe8c6,x1,base+1.54,z1,1.211,2.76,1.211)
      mass(S.lime,0x316568,x1,base+4.3,z1,1.46,.46,1.46)
      mass(S.lime,0xe2b771,x1,base+4.76,z1,1.61,.28,1.61)
      mass(S.lime,0x963729,x1,base+5.02,z1,1.15,1.19,1.15,{shape:'talud68'})
      ground.add(x1-.8,z1-.8,x1+.8,z1+.8,base+6.26)
    }
  }
  for(const x of [-1,1]){
    for(const s of [-1,1])walk(x*12.01,92*s,x*12.01,16*s)
  }
  walk(-82,84,90,84);walk(-62,65,54,65)
  walk(-59,5,62,5)
  ways(env,bridge)
  for(const s of [-1,1]){
    const rad=s<0?133:121
    farm(s*91,557,rad,44)
    farm(s*108,-573,135,47)
  }
  tlatelolco(env,{shore,bridge,water,walk,garden,compound,room})
}
