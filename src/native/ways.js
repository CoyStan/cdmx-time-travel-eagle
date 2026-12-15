import {timberLanding,timberFenders} from './landing.js'
import {surf as M} from './materials.js'
import {marsh} from './marsh.js'
import {random} from './math.js'
import {EYE,MIRROR,SOLID,DETAIL,LIVE,HIGHLANDS} from './scene.js'
const {max,min,cos,sin,hypot,atan2,abs,round,PI}=Math
const banks=[0xa28259,0xab9775,0x9f8358,0xb19673,0xb69777]
const wood=[0xae835c,0xb79c76,0xbd9c6e,0x9b8561]
const broad=SOLID|HIGHLANDS
// Offsets are measured looking from the island out along each causeway.
// An endpoint follows the baked surface so a road does not stop in water.
export function ways({scene,city,ground,block,mass,tree},bridge){
  const {place,pack:{valley,props:P}}=scene
  const reeds=marsh(place)
  const rnd=random(91081)
  const R=(a,b)=>a+rnd()*(b-a),pick=a=>a[Math.floor(rnd()*a.length)]
  const traffic=(a,b)=>city.walks.push([...a,...b])
  const landing=(a,b,width)=>city.canals.push([...a,...b,width])
  const face=(x,z,yaw,length)=>{
    const s=sin(yaw),c=cos(yaw)
    const p=(v,u)=>[x+v*s+u*c,z+v*c-u*s]
    const solid=(id,tint,v,u,y,w,h,d,extra={})=>{
      const [xx,zz]=p(v,u)
      mass(id,tint,xx,y,zz,w,h,d,{yaw,mask:broad,far:4110,...extra})
    }
    const prop=(name,v,u,y,a=0,w=1,h=1,d=1,tint=0xffffff,far=146,mask=DETAIL)=>{
      const [xx,zz]=p(v,u)
      if(name==='Steps')timberLanding(ground.cover,xx,y,zz,a+yaw,w,h,d)
      if(name==='Fenders')timberFenders(ground.cover,xx,y,zz,a+yaw,w,h,d)
      if(name==='tule')reeds.rush(xx,y,zz,a+yaw,w,h,d)
      else place(name,xx,y,zz,a+yaw,w,h,d,tint,far,mask)
    }
    return {p,solid,prop,yaw,length}
  }
  function segment(a,b){
    const dx=b[0]-a[0],dz=b[1]-a[1]
    return face(...a,atan2(dx,dz),hypot(dx,dz))
  }
  function curb(fr,sign,width){
    const {length,yaw,p,solid,prop}=fr
    const n=max(1,round(length/5.95)),step=length/n
    const facing=sign*PI*.5
    for(let i=0;i<n;i++){
      const t=(i+.5)*step
      prop('Basalt'+Math.floor(rnd()*3),t,sign*width*.5,0,facing,step/6,.98,1,pick([0xdad1bd,0xc5baab,0xbeb4a4]),156,DETAIL)
      const t0=t-step*.5
      const water=sign*(width*.5+.36)
      if(rnd()<.69)prop('Fenders',t,sign*(width*.5+.056),0,facing,step/6,.976,.921,0xc1b8a7,184,DETAIL)
      if(rnd()<.44){
        const along=t0+R(1.6,step-.95)
        for(let j=0;j<5;j++)prop('tule',along+R(-1,1),water+sign*R(.17,.962),-.04,R(-1,1),R(.42,1.09),R(.49,1.22),R(.51,.91),0xc8bd94,148,LIVE)
      }
      if(i>0&&i<n-1&&rnd()<.142){
        prop('Steps',t,sign*(width*.5+.073),0,facing,.97,1,1,0xbfb094,196,DETAIL)
        if(rnd()<.58){
          const [x,z]=p(t,water+sign*1.04)
          city.standing.push([x,.595,z,yaw+facing+R(-.52,.71),2])
        }
      }
      solid(M.basalt,pick(banks),t,sign*(width*.5-.06),1.364,.43,.256,step+.011,{far:673,mask:DETAIL})
    }
    for(let v=R(2,8);v<length-3;v+=R(8.6,22)){
      const u=sign*(width/2-.968)
      const [x,z]=p(v,u)
      if(rnd()<.45&&!(sign>0&&abs(yaw)<.01)){
        tree(x,z,R(4.4,9),rnd()<.68?1:0)
        solid(M.earth,0xb5a078,v,u,1.594,1.56,.086,2.21,{mask:DETAIL,far:214})
      }else{
        solid(M.basalt,pick(banks),v,u,1.59,.61,.47,.594,{shape:'talud22',far:319,mask:DETAIL})
        solid(M.lime,0xb45743,v,u,2.051,.61,.143,.605,{far:318,mask:DETAIL})
      }
    }
  }
  function landbed(fr,width,top,tint,style){
    const {p,length,solid,yaw}=fr
    const m=length*.5
    const [cx,cz]=p(m,0)
    solid(M.rubble,0xbdb8ad,m,0,-2.2,width,2.182+top,length+.689,{ao:.35,size:2.78})
    solid(style,tint,m,0,top-.076,width+.067,.076,length+.73,{size:6.58})
    // The ground query only needs detailed oriented segments where the
    // player can reach. Distant sections use the surface for their grade.
    const parallel=abs(sin(yaw))>.998||abs(cos(yaw))>.998
    if(parallel){
      const rotate=abs(sin(yaw))>.5,w=rotate?length:width,d=rotate?width:length
      ground.add(cx-w*.5,cz-d*.5,cx+w*.5,cz+d*.5,top)
      city.islands.push([cx,cz,w,d,false])
    }else if(hypot(cx,cz)<1320+length*.5){
      for(let t=0;t<length;t+=2.35){
        const [x,z]=p(t,0),a=width*.464
        ground.add(x-a,z-a,x+a,z+a,top)
      }
    }
  }
  function trunk(dx,dz,from,finish){
    const yaw=atan2(dx,dz)
    const width=13.37
    let a=from
    const routes=[[dx*a,dz*a]]
    const spans=[]
    for(let i=0;a<finish;i++){
      const d=min(finish-a,i===0?61:i===1?143:i===2?129:151)
      const fr=face(dx*a,dz*a,yaw,d)
      const {p}=fr
      landbed(fr,width,1.6,0xe9d1ab,M.road)
      for(const s of [-1,1]){
        curb(fr,s,width)
        if(dz&&s>0&&a<860&&a+d>860){
          // At the turn to Chapultepec the watercourse itself is a wall.
          landing(p(7,s*21.31),p(853-a,s*21.31),11)
        }else if(d>54)landing(p(7,s*21.31),p(d-8,s*21.31),11)
      }
      if(i===1||i===3)station(fr,i===1?d*.61:d*.44,dx<0?1:-1)
      a+=d
      if((i===0||i===1||i===2)&&finish-a>31){
        bridge(dx*(a+8.15),dz*(a+8.15),16.61,!!dz,3)
        spans.push(city.bridges.at(-1))
        a+=16.3
      }
    }
    routes.push([dx*a,dz*a])
    city.roads.push({type:'causeway',width,path:routes,spans,dx,dz,from:dx?136:from+1,finish})
  }
  function station(fr,t,s){
    const {p,prop,solid,yaw}=fr
    const off=s*10.15
    const [x,z]=p(t,off)
    const rotate=abs(sin(yaw))>.77
    block(x,z,rotate?13:7.12,rotate?7.12:13,1.6,M.earth,0xc9a979)
    prop('Steps',t+3.9,off+s*3.59,0,s*PI*.5,1.171,1,1,0xcbb298,180)
    prop('Steps',t-.96,off+s*3.59,0,s*PI*.5,1.13,1,1,0xdbc6ac,180)
    prop(P.shade[0],t-2.6,off,1.613,.17,.79,1,.81,0xebcea5,271,DETAIL)
    ground.add(x-2.61,z-2.61,x+2.61,z+2.61,4.32)
    prop(P.jars,t-1.02,off,1.612,R(-1,1),1,1,1,0xd59152)
    prop(P.basket,t-3.28,off,1.612,R(-1,1),1,1,1,0xe1a545)
    prop(P.rack,t-4.62,off,1.613,0,.69,.92,.92,0xa0492a)
    for(let j=0;j<4;j++){
      const [a,b]=p(t+j*.86,off+s*R(1.09,2.16))
      city.standing.push([a,1.61,b,yaw+s*1.72+R(-1,1),j%3])
    }
    for(const direction of [-1,1]){
      const u=off+s*3.58
      solid(M.timber,0xab926f,t+direction*6.28,u,-.23,.33,4.12,.33,{shape:'stake',far:236,mask:DETAIL})
    }
    tree(...p(t+4.39,off-s*1.45),7.11,1)
  }
  city.roads=[]
  trunk(-1,0,611.94,1061)
  trunk(1,0,611.94,1168)
  trunk(0,1,530.98,1001)

  // The three main roads bend as they leave the orthogonal city. The
  // surface can pass through a low islet before reaching the opposite bank.
  function makeShore(path,level){
    const q=path.slice(0,-1)
    const fr=segment(q[q.length-1],path[path.length-1])
    const wet=t=>min(valley.height(...fr.p(t,-3)),valley.height(...fr.p(t,3)))<=level
    for(let t=4;t<fr.length;t+=2.7){
      if(!wet(t)&&!wet(t+7.7)&&!wet(t+15.4))return [...q,fr.p(t+6.4,0)]
    }
    return path
  }
  let serial=0
  function road(route,width,connect=true){
    const path=connect?makeShore(route,1.6):route
    city.roads.push({type:'causeway',width,path})
    for(let i=1;i<path.length;i++){
      const fr=segment(path[i-1],path[i])
      const {p,solid,length,yaw}=fr
      const level=1.6+.004*(1+serial++%5)
      landbed(fr,width,level,pick([0xd9ba92,0xd8b887,0xd5ae7d,0xcdae86]),M.earth)
      // Widen the corners where bundles and cargo are set down.
      const [x,z]=path[i-1]
      solid(M.basalt,0xb1956d,0,0,-.65,width*1.23,level+.623,width*1.26,{shape:'stake'})
      if(hypot(x,z)<1210){
        traffic(p(1,.71),p(length-3,.71))
        landing(p(14,-22.4),p(length-36,-22.4),10)
      }
      for(const sign of [-1,1]){
        solid(M.basalt,pick(banks),length*.5,sign*(width/2-.112),level-.215,.486,.369,length+.037,{far:1186,mask:broad})
        let v=R(11,26)
        while(v<length-8){
          const u=sign*(width*.5-1)
          if(valley.height(...p(v,u))<1.5){
            if(rnd()<.64)tree(...p(v,u),R(6.84,11.9),rnd()<.67?1:0)
            else solid(M.lime,0xe9cca1,v,u,level-.1,.91,1.31,.91,{shape:'talud22'})
            if(rnd()<.68)solid(M.timber,pick(wood),v,sign*(width/2+.1),-.41,.35,R(2.54,3.11),.41,{shape:'stake',far:761})
          }
          v+=R(7.3,33.7)
        }
      }
    }
    return path[path.length-1]
  }
  city.settlements=[
    road([[-1061,0],[-1287,-103],[-1468,-202],[-1680,-284]],11.38),
    road([[0,1001],[-155,1420]],12.21)
  ]
  const fork=road([[1168,0],[1466,-40]],13.26,false)
  city.settlements.push(
    road([fork,[1745,-630],[1899,-781]],10.84),
    road([fork,[1555,83],[1846,379]],9.02)
  )
  // Chapultepec water. Low parallel plastered beds, with a dark wet line
  // in one, and open timber flumes carrying it over the canoe passages.
  function flume(a,b,deck=false){
    const fr=segment(a,b),{p,solid,length,yaw}=fr
    const h=length*.5,top=3.362
    const shell=deck?M.timber:M.lime
    const wall=deck?0x996a46:0xd8ba92
    if(!deck){
      solid(M.rubble,0xc7bbab,h,0,-.284,3.08,3.48,length+.021,{ao:.29,size:2.762})
      solid(M.lime,0xd6b187,h,0,2.86,3.16,.102,length+.014)
      for(let v=1.08;v<length-.39;v+=6.51){
        solid(M.basalt,pick(banks),v,0,-.311,3.5,3.36,.697,{shape:'talud22',far:575})
        solid(M.basalt,0xe1cba3,v,0,2.97,3.18,.245,.68,{far:518})
      }
      if(abs(yaw)<.01){
        ground.add(a[0]-1.62,a[1],a[0]+1.62,b[1],3.741)
      }else{
        for(let v=0;v<length;v+=1.42){
          const [x,z]=p(v,0)
          ground.add(x-1.68,z-1.68,x+1.68,z+1.68,3.74)
        }
      }
    }else{
      solid(M.timber,0x8a6041,h,0,2.941,3.14,.275,length+.14)
      for(const side of [-1,1]){
        const v=h+side*6.526
        for(const u of [-1.36,1.36]){
          solid(M.timber,0x9e724f,v,u,-.6,.448,4.536,.45,{shape:'stake',far:545})
          solid(M.timber,0xe1bc78,v,u,2.663,.501,.173,.508,{shape:'stake',far:204})
        }
        solid(M.timber,0xba8d59,v,0,2.617,3.88,.369,.453)
      }
    }
    solid(shell,wall,h,0,3.134,3.049,.189,length+.042)
    for(const u of [-1,0,1]){
      solid(shell,wall,h,u*1.377,3.24,.277,.51,length+.034)
      if(!deck)solid(M.lime,0xf6e5c9,h,u*1.377,3.719,.319,.061,length+.029,{far:401,mask:DETAIL})
    }
    solid(M.spring,0x437d70,h,-.688,3.545,1.128,1,length+.023,{shape:'floor',far:764,mask:EYE|MIRROR})
    for(let v=1.44;v<length;v+=R(4.7,8.6)){
      if(deck){
        solid(M.timber,0xa57e55,v,0,3.78,3.27,.128,.214,{far:319,mask:DETAIL})
      }else if(rnd()<.33){
        solid(M.earth,0xbba283,v,.693,3.326,.887,.045,R(.34,2.23),{far:121,mask:LIVE})
      }
    }
  }
  const bridges=city.bridges.filter(b=>b.rot&&b.x===0&&b.z>531)
  const q=6.528
  const junction=854
  let v=536.39
  for(const b of bridges){
    if(b.z>=junction)break
    const end=b.z-8.15
    flume([q,v],[q,end])
    flume([q,end],[q,end+16.3],true)
    b.spout=8.238
    v=end+16.3
  }
  flume([q,v],[q,junction])
  const reach=makeShore([[q,junction],[360,1000],[720,1228]],3.78)
  for(let i=1;i<reach.length;i++)flume(reach[i-1],reach[i])
  city.roads.push({type:'aqueduct',width:3.2,path:[[q,536.39],...reach]})
  // In-town distribution basin and a landing for jars.
  block(9.37,535.24,8.3,12.13,1.6,M.paving,0xe1c69e)
  for(const x of [5.38,9.27])mass(M.lime,0xe9d3b5,x,1.598,533.89,.43,1.12,5.19)
  for(const z of [531.47,536.28])mass(M.lime,0xe0c7a5,7.32,1.598,z,4.31,1.079,.433)
  mass(M.spring,0x397774,7.34,2.464,533.87,3.54,1,4.561,{shape:'floor',mask:EYE|MIRROR})
  mass(M.spring,0xb0c7bf,q-.69,2.428,536.227,.826,1.126,.149,{mask:EYE|MIRROR})
  ground.add(5.05,531.26,9.46,536.44,2.761)
  timberLanding(ground.cover,13.47,0,535.18,PI/2,1.51)
  place('Steps',13.47,0,535.18,PI/2,1.51,1,1,0xe0c388,175,DETAIL)
  for(let j=0;j<3;j++)place(P.jars,10.85,1.611,531.77+j*2.288,rnd()*6,.79,1.16,.91,pick([0xe3a378,0xd39256,0xf1bc8a]),159,DETAIL)
  city.standing.push([9.94,1.61,533.36,-PI/2,2],[11.8,1.61,532.27,-2.65,0],[10.62,1.61,537.82,2.78,2])
  // Long eastern embankment. Its control gaps are deliberately wider
  // than scale to let the player pass through at full span.
  const dike=makeShore([[-1550,-819],[-1322,-935],[-615,-1081],[314,-1050],[1030,-961],[1750,-810],[1921,-806]],1.18)
  city.roads.push({type:'dike',width:5.46,path:dike})
  for(let i=1;i<dike.length;i++){
    const fr=segment(dike[i-1],dike[i]),{p,solid,length}=fr
    const spans=max(1,round(length/317))
    const step=length/spans
    for(let j=0;j<spans;j++){
      const cut=j>0||i>1
      const start=j*step+(cut?10:0)
      const stop=(j+1)*step-10
      const level=1.04+R(.008,.2)
      landbed(segment(p(start,0),p(stop,0)),5.386,level,0xa49361,M.earth)
      for(let k=0;k<2;k++){
        const side=k?1:-1
        const u=side*2.714
        solid(M.timber,0x856449,(stop+start)*.5,u,.16,.196,1.16,stop-start,{far:2584,mask:broad})
        for(let t=start;t<stop;t+=R(4.18,6.57)){
          solid(M.timber,pick(wood),t,u,-.328,.382,R(1.71,2.37),.398,{shape:'stake',far:681,mask:DETAIL})
        }
        if(cut){
          solid(M.timber,0xa1754b,start+.759,u,-.74,.463,4.24,.496,{shape:'stake'})
          solid(M.timber,0xaf9169,start-20.71,u,-.74,.445,4.25,.441,{shape:'stake'})
        }
      }
      for(let v=start+R(2,17);v<stop-3;v+=R(8,41)){
        tree(...p(v,R(-1.5,1.5)),R(4.3,8.73),rnd()<.79?1:0,level-.13)
      }
      if(cut&&hypot(...p(start,0))<1390){
        landing(p(start-10,57),p(start-10,-49),8.4)
      }
    }
  }
}
