import {crossing} from './puente.js'
import {concourse} from './concourse.js'
import {coverFlowers} from './sunmarket.js'
import {lostHull} from './wreck.js'
import {hallPeople} from './pillars.js'
import {crossings} from './waders.js'
import {walkDistrict} from './precinct.js'
import {placeParcels} from './parcels.js'
import {file,fitArcades} from './arcades.js'
import {kitchens} from './kitchens.js'
import {roofOf,coverBay,sunshades} from './sunshades.js'
import {workmen} from './stores.js'
import {bargains} from './exchange.js'
import {anchor,advanceResponses,rollDeck} from './encounters.js'
import {placeCargo} from './cargo.js'
import {oar} from './stroke.js'
import {neighbours} from './neighbours.js'
import {terraces,ascend} from './procession.js'
import {orient,manner,journey,converge,reaction,contacts} from './commons.js'
import {role} from './materials.js'
import {casting} from './company.js'
import {random,smooth} from './math.js'
import {SOLID,DETAIL,LIVE} from './scene.js'
import {clamp,damp} from '../flight.js'

const {min,max,abs,hypot,cos,sin,PI,atan2,floor}=Math
const tau=PI*2
import {pigments} from './palette.js'
const awnings=[0xf6e5c6,0xe4c59e,0xe5b573,0xceb39a,0xc16c47,0xeee3c5,0xc3996b,0x608884,0xe9d2b7,0xf3d0ab,0xb65437,0xe7d8ab,0xdbc7ae]
const strideKinds=[0,1,2,3,4,5,6,7,8,9,10,11,12]
const blocked=(ground,x,z)=>{
  const y=ground.at(x,z)
  return y<1.5||y>1.76
}

// Closed lanes, with circular end turns. Heading follows the tangent all the
// way around the end. Each canoe has room for its stern to pivot in the water.
export function position(p,time){
  if(p.moored)return
  const l=p.lane,r=p.radius,arc=PI*r
  const path=2*l.length+2*arc
  const elapsed=(p.walker?journey(p,time):p.phase+time*p.speed)%path
  const s=elapsed<0?elapsed+path:elapsed
  let u,v,a
  if(s<l.length){u=s;v=r;a=l.yaw}
  else if(s<l.length+arc){
    const theta=(s-l.length)/r
    u=l.length+sin(theta)*r;v=r*cos(theta);a=l.yaw-theta
  }else if(s<2*l.length+arc){
    u=2*l.length+arc-s;v=-r;a=l.yaw-PI
  }else{
    const theta=(s-2*l.length-arc)/r
    u=-r*sin(theta);v=-r*cos(theta);a=l.yaw-PI-theta
  }
  p.x=l.x+u*l.dx+v*l.dz
  p.z=l.z+u*l.dz-v*l.dx
  p.a=a
  p.spin=(s>l.length&&s<l.length+arc||s>2*l.length+arc)?-p.speed/r:0
  if(p.walker)converge(p,u)
  if(l.halls)file(p)
  if(l.spans){
    const amp=p.travel.wave
    const k=.13*time+.059*u+p.travel.clock
    const w=.17*u+.11*time+p.seed
    // The bundle, family or returning pair follows one route. Members
    // keep the same speed, leaving room for people passing the other way.
    const spread=smooth(0,9,min(u,l.length-u))
    const extra=p.travel.side+spread*(amp*sin(k)+.157*sin(w))
    p.x+=cos(a)*extra;p.z-=sin(a)*extra
    const forward=cos(a-l.yaw)
    p.a+=spread*(amp*.059*cos(k)+.027*cos(w))*forward
    p.y=1.616
    for(const b of l.spans){
      const q=abs(b.rot?p.z-b.z:p.x-b.x)-b.span*.5
      if(q<4){p.y=max(1.617,3.438-max(0,q-.021)*.477);break}
    }
  }
}

function plan(scene,city,ground){
  let rng=random(314159)
  const R=(a,b)=>a+rng()*(b-a),pick=a=>a[floor(a.length*rng())]
  const people=[],boats=city.boats,stalls=[]
  function person(x,y,z,yaw,job=0,lane=null,speed=0,radius=0,phase=0){
    const kind=pick(job===2?[1,1,2,5,6]:job===3?[2,3,6]:[0,1,1,2,3,3,5,6,5,1,0])
    const child=!job&&kind!==2&&rng()<.096
    const size=child?R(.682,.812):R(.902,1.061)
    const q={
      x,y,z,a:yaw,lane,walker:true,job,kind,size,width:R(.91,1.12)*size,phase,speed,radius,
      seed:rng()*tau,paint:pick(pigments),rate:lane?speed*tau/(size*1.38):R(1.15,2.42),
      approach:0,disturbance:0,look:0,sx:0,sz:0,
      step:lane?min(1.06,.78*speed):[0,-.38,-.88,-.13][job],
      behavior:rng(),motion:[0,0,0,0],
      // Keep a shared record layout for a walker, a stationary merchant
      // and a visitor. The whole city is evaluated every tick. Adding
      // dozens of different properties on demand used to dominate CPU.
      id:0,risk:0,courage:0,pivot:0,greeting:0,pitch:0,gazeRate:0,nodRate:0,hurry:0,fidget:0,talk:0,listen:0,
      avoidX:0,avoidZ:0,attend:0,alarm:0,eyeHeight:0,flowX:0,flowZ:0,
      drawX:0,drawZ:0,drawA:0,speedX:0,speedZ:0,prevX:0,prevZ:0,svx:0,svz:0,gx:0,gz:0,
      holdUntil:0,reserve:0,prepared:false,pause:null,clan:0,stop:0,grade:0,scare:0,
      lean:0,task:0,work:0,halo:0,freedom:0,partner:0,exchange:null,travel:null,
      companion:0,procession:null,preparing:0,narrow:0,center:0,spin:0,tread:0,
      advance:0,walkTime:0,flee:0,awayX:0,awayZ:0,authority:0,ax:0,az:0,range:Infinity,resting:false,
      batch:0,slot:0,sample:-1,deal:0,onStep:false,ritual:undefined,court:false,
      household:undefined,atShop:undefined,counter:undefined,gallery:undefined,store:undefined,quayside:false
    }
    people.push(q)
    return q
  }
  function lane(x,z,u,v,spacing,maxRadius=.84,bridge=null,boat=false){
    const span=hypot(u-x,v-z)
    if(span<(boat?18:4.5))return
    const dx=(u-x)/span,dz=(v-z)/span
    const Rmax=min(maxRadius,boat?span*.2:span*.21)
    const margin=boat?Rmax+3.06:Rmax+.13
    const path={x:x+margin*dx,z:z+margin*dz,dx,dz,length:span-2*margin,yaw:atan2(dx,dz),bridge}
    const count=max(1,floor(span/spacing+rng()))
    const base=rng()
    const cruise=boat?R(1.49,2.21):R(.94,1.27)
    for(let i=0;i<count;i++){
      const radius=Rmax*(boat?.947:R(.5,1))
      const phase=((i+R(.01,.422))/count+base)*(2*path.length+tau*radius)
      if(boat){
        const size=R(.878,1.069)
        boats.push({x,z,a:0,lane:path,kind:floor(rng()*4),size,paint:pick(pigments),seed:rng()*tau,
          radius,phase,speed:cruise,stroke:0,rate:1.37+cruise*.81,moving:1,delay:0,motion:[0,0,0,0]})
      }else person(x,1.614,z,0,0,path,cruise*R(.895,1.116),radius,phase)
    }
    return path
  }
  // Break streets at temple platforms, buildings and bridge stairs. Keep
  // vendors and passing people outside the rows of market awnings.
  function street(x,z,u,v,spacing,width=.79){
    const n=Math.ceil(hypot(u-x,v-z)/.64),dx=(u-x)/n,dz=(v-z)/n
    let run=-1
    for(let i=0;i<=n+1;i++){
      const a=x+dx*i,b=z+dz*i
      const bad=i>n||blocked(ground,a,b)||blocked(ground,a+width*Math.sign(dz),b+width*Math.sign(dx))||
        blocked(ground,a-width*Math.sign(dz),b-width*Math.sign(dx))
      if(!bad&&run===-1)run=i
      if(bad&&run!==-1){
        const streetLane=lane(x+dx*run,z+dz*run,a-dx,b-dz,spacing,width)
        if(streetLane)streetLane.corridor=width
        run=-1
      }
    }
  }
  function stall(x,z,angle,kind){
    const tint=pick(awnings),width=R(.88,1.027),height=R(.915,1.061),depth=R(.92,1.03)
    const c=cos(angle),s=sin(angle),m=[rng()*12,0,0,0]
    const loc=(u,v)=>[x+c*u+s*v,z-s*u+c*v]
    stalls.push([x,z,angle,kind])
    const roof=roofOf(kind,m[0],stalls.length)
    const pitch=roof<0?0:roof
    const colour=(pitch===0||pitch===4||pitch===2||pitch===6)?tint:0xf1e1bd
    const lattice='trade_shade'+pitch
    // Leave the RNG sequence, population, secondary bundles, four draw
    // slots and damage addresses unchanged. All goods in the new booth
    // have separate rigid frames and three coarser meshes.
    const landing=kind===4&&abs(x+202.668)<.1&&abs(z+306.471)<.1
    const flowers=!!scene.pack.models.tianquiztli&&kind===4&&(landing||stalls.length%3===0)
    const lot=flowers?'tianquiztli':'trade_bay'+kind
    const front=landing?-Math.PI/2:angle
    const fx=landing?-202.719:x,fz=landing?-306.399:z
    const fw=landing?1:width,fh=landing?1:height,fd=landing?1:depth
    const split=!!scene.pack.models[lattice]
    function set(name,tone,offset=0){
      const tier=(tag,lo,hi,mask)=>flowers?
        scene.place(name+tag,fx,1.618,fz,front,fw,fh,fd,tone,hi,mask,lo,m):
        scene.place(name+tag,x,1.618,z,angle,width,height,depth,tone,hi,mask,lo,m)
      const near=flowers?8.3:offset+13,middle=flowers?18.7:34+offset,range=flowers?43:81+offset
      const ref=tier('',0,near,LIVE)
      scene.commonBounds?.(ref,tier('_mid',near,middle,DETAIL))
      scene.commonBounds?.(ref,tier('_low',middle,range,DETAIL))
      scene.commonBounds?.(ref,tier('_small',range,476,SOLID))
    }
    if(scene.pack.models[lot]){
      set(lot,flowers?[1,1,1]:split?0xf3e7c9:tint)
      if(split&&roof>=0)set(lattice,colour,sunshades[pitch].fibre?-3:1)
    }else for(let l=0;l<2;l++)scene.place('stall'+kind+l,x,1.612,z,angle,width,height,depth,tint,l?466:46,l?SOLID:DETAIL,l?46:0,m)
    const hw=(abs(c)*width*2.39+abs(s)*depth*1.73),hd=(abs(s)*width*2.39+abs(c)*depth*1.73)
    const h=flowers?2.543:roof<0?1.043:coverBay(ground.cover,loc,angle,width,height,depth,roof,kind,!!scene.pack.stock)
    ground.add(x-hw,z-hd,x+hw,z+hd,1.61+height*h,null,false)
    if(flowers){
      coverFlowers(ground.cover,fx,fz,front,fw,fh,fd)
    }else if(city.stock&&scene.pack.stock?.[lot]){
      // The pots above the board are free to move. Keep only the
      // matching trestle footprint in the rigid collision world.
      const table=[[-.484,.482,.839,3.01,1.076],[.602,.576,.842,2.91,1.081],
        [.018,.569,.847,4.244,1.059],[.882,.421,.816,2.31,1.088]][kind]
      if(table){
        const [u,y,v,w,d]=table,[tx,tz]=loc(u*width,v*depth)
        ground.cover.block(tx,1.618,tz,w*width,(y+.022)*height,d*depth,angle,'trestle')
      }
    }else{
      const [frontX,frontZ]=loc(0,.827*depth)
      ground.cover.block(frontX,1.621,frontZ,4.177*width,[.966,1.133,1.311,1.347,.675][kind]*height,1.041*depth,angle,'goods')
    }
    const booth=R(-.84,.57)
    const [vx,vz]=loc(flowers?-.997+.13*booth:booth,flowers?-.54:kind===4?-.283:-.186)
    const keeper=person(vx,1.618,vz,angle,1)
    keeper.exchange={id:stalls.length+32,yaw:angle,kind}
    if(kind===4&&!flowers)keeper.job=5
    const count=1+floor(rng()*3.44)
    for(let j=0;j<count;j++){
      let u=((j+.5)/count-.5)*3.74+R(-.2,.2),v=R(1.81,2.19)
      if(flowers){
        // Give the vendor room to hand over a basket, leave the centre
        // opening clear. Visitors retain their independent gaze and cues.
        u=count===1?-1.311:(j/(count-1)-.5)*(landing?3.664:3.245)
        v=1.248+(v-1.81)*.481
        // Buyers at the landing gather on the side of the bench. Clear
        // the approach to the counter without removing a single person.
        if(landing&&j===0){u=-2.009;v=-.269}
      }
      const [cx,cz]=loc(u,v)
      const q=person(cx,1.623,cz,angle+PI+R(-.39,.39),2)
      q.exchange={id:stalls.length+32,yaw:atan2(vx-cx,vz-cz),kind}
      if(!j)keeper.exchange.yaw=atan2(cx-vx,cz-vz)
    }
    if(rng()<.54){
      const [a,b]=loc(R(-1.24,1.24),-1.44)
      const mark=pick([scene.pack.props.basket,scene.pack.props.jars])
      const glaze=pick([0xd99f62,0xc97c3d,0xb5915b])
      if(kind!==2)scene.place(mark,a,1.62,b,angle,.69,.758,.642,glaze,68,LIVE)
    }
  }
  for(const [x,z] of city.markets){
    // Walkable alleys across and along the rows leave the market open to
    // a diving player. Each quarter specialises in a different commodity.
    const region=floor(rng()*5)
    for(const side of [-1,1]){
      for(const radius of [6.81,17.38]){
        const category=(region+floor(rng()*4))%5
        for(const d of [-16.9,-11.28,-5.65,5.68,11.24,16.87]){
          if(rng()<.116)continue
          const a=-side*PI/2+R(-.079,.079)
          stall(x+radius*side+R(-.25,.28),z+d+R(-.214,.227),a,rng()<.43?category:floor(rng()*5))
        }
      }
      for(const offset of [2.04,11.71]){
        lane(x+side*offset,z-21.39,x+side*offset,z+21.39,offset<3?2.35:2.95,.89).market=side
      }
      lane(x-20.5,z+side*21,x+20.5,z+side*21,3.86,.78)
    }
    lane(x-20.8,z,x+20.8,z,2.37,1.28)
  }
  for(const [x,z,u,v] of city.walks){
    const central=hypot(x,z)<205||abs(x)<25||abs(z)<15
    street(x,z,u,v,central?R(3.91,6.36):R(7.35,12.45),abs(x)<15&&x===u?1.123:.714)
  }
  for(const [x,y,z,yaw,job,goods] of city.standing){
    const local=person(x,y,z,yaw,job===6?2:job)
    local.job=job;local.household=goods
  }
  for(const b of city.bridges){
    const {x,z,rot,span}=b
    if(b.edge)continue
    const reach=.5*span+3.74,dx=rot?0:reach,dz=rot?reach:0
    lane(x-dx,z-dz,x+dx,z+dz,hypot(x,z)<265?3.94:6.26,.911,b)
  }
  for(const road of city.roads){
    const {dx,dz,spans,from,finish}=road
    if(!spans)continue
    rng=random(90177+41*dx+123*dz)
    const x=(from+4.2)*dx,z=(from+4.2)*dz,length=finish-from-9
    const lane={x,z,length,dx,dz,yaw:atan2(dx,dz),spans}
    for(let at=1;at<2*length;at+=R(3.8,13.42)){
      const count=pick([1,1,1,2,2,2,2,3,3,4])
      const speed=R(.832,1.477),radius=R(.691,3.442-.278*(count-1))
      const wave=R(.13,.484),clock=rng()*tau
      const gap=R(.79,1.18)
      for(let j=0;j<count;j++){
        const row=j>>1
        const offset=(count===1||count===3&&row)?0:(j%2-.5)*gap
        const dist=at+row*R(1.27,1.74)+R(.084,.652)
        const p=person(x,1.615,z,0,0,lane,speed,radius,dist)
        p.travel={side:offset,clock,wave}
      }
    }
  }
  for(const [x,z,u,v,radius] of city.canals){
    // Keep the lake timetable independent of street and market changes.
    rng=random(710321+Math.imul(roundLane(x),26423)+Math.imul(roundLane(z),43889)+
      Math.imul(roundLane(u),53461)+Math.imul(roundLane(v),17657))
    const main=x===0&&u===0
    const spacing=main?17.8:radius>5?26.49:39.35
    lane(x,z,u,v,spacing,main?min(4.61,radius*.47):min(radius*.429,2.94),null,true)
  }
  rng=random(106453)
  terraces(person)
  rng=random(27369)
  kitchens(scene,city,ground,stalls,people,person)
  rng=random(285911)
  city.porticoes?.(person)
  delete city.porticoes
  rng=random(462833)
  workmen(city,person)
  if(city.northernTrade){
    rng=random(1377205)
    const market=city.northernTrade({person,stall,lane})
    kitchens(scene,city,ground,stalls,people,person,market)
    delete city.northernTrade
  }
  // Finish the established cast before assigning the new household IDs.
  if(city.households){
    rng=random(228913)
    for(const [x,y,z,yaw,job,goods,kind,scale,pot] of city.households){
      const p=person(x,y,z,yaw,2)
      p.job=job;p.household=goods
      if(kind!==undefined)p.kind=kind
      if(scale)p.size=p.width=scale
      if(Number.isInteger(pot))p.preparing=pot+1
    }
  }
  rng=random(754133)
  city.hallCount=hallPeople((x,y,z,yaw,job,kind,goods,scale)=>{
    const p=person(x,y,z,yaw,2)
    p.job=job;p.kind=kind;p.ritual=goods;p.width=p.size=scale
  })
  if(city.warmth)city.smoke.push(...city.warmth)
  rng=random(594393)
  crossing(city,person)
  if(scene.pack.models.atrium_stairL00){
    rng=random(91756)
    concourse(person)
  }
  return {people,boats,stalls}
}
function roundLane(distance){return Math.round(20*distance)}

function junctions(across,through,dt){
  for(const p of across){
    const dir=sin(p.a)
    let wait=0
    for(const q of through){
      const from=(q.lane.x-p.x)*dir-q.radius
      if(from<3.66||from>11)continue
      const gap=(p.z-q.z)*cos(q.a)
      const lane=(q.x-p.x)*dir
      if(gap<(lane-3.6)*q.speed/p.speed-3.72||gap>(lane+3.6)*q.speed/p.speed+3.72)continue
      wait=max(wait,clamp((10.1-from)*.308))
    }
    for(const q of across){
      if(q===p||abs(p.z-q.z)>1.26)continue
      const d=(q.x-p.x)*dir
      if(d>0&&d<11)wait=max(wait,clamp((11-d)*.31))
    }
    p.moving=damp(p.moving,1-wait,4.1,dt)
    p.delay+=dt*(1-p.moving)
  }
}

// The low fraction of the otherwise integer motion class carries the
// water film to the colour pass. Dry people keep the original class.
export function crewFinish(p,elapsed){
  if(p.wetAt===undefined)return role.citizen
  const age=elapsed-p.wetAt
  const wet=smooth(0,.163,age)*(1-smooth(3.09,18.14,age))
  return role.citizen+.5*wet
}
export function trade(scene,city,ground){
  const {people,boats,stalls}=plan(scene,city,ground)
  const riders=[]
  const firstGuest=people.length+boats.length
  orient(people,boats)
  fitArcades(city,people)
  const physical=city.nearby=[]
  for(const [i,b] of boats.entries()){
    const crew=(b.seed*7.337)%1
    b.rower=b.moored?-1:crew<.314?10:4
    b.body=[i+people.length,b.rower,0,0]
    b.sweep=new Float32Array(12)
    const trade=(b.seed*13.448)%1
    if(!b.moored&&scene.pack.models.dugout53&&trade<.311)b.kind=trade<.162?4:5
    b.motion[2]=b.id
    if(b.moored){
      b.motion[0]=b.id
      if(!b.attended)continue
    }
    if(b.kind>=4&&scene.pack.models.actor120){
      // A cross town journey or accompanying wares. Their seat and
      // clothes are independent of the person driving the boat.
      const id=firstGuest+riders.length
      const seed=(b.seed*11.727)%tau
      const kind=(seed*8.41)%1<.623?12:11
      const across=b.kind===4?.0:.017
      const along=b.moored?-1.458:b.kind===4?.876:.819
      const yaw=b.moored?.258*sin(2*seed):b.kind===4?(seed-.5*PI)*.17:PI+.197*cos(seed*3.)
      const size=b.kind===4?.876+.042*cos(seed*7):.922+.059*sin(seed*5)
      const sample=b.moored?[1,0,3][b.kind-6]:b.kind===4?((seed*9.124)%1<.5?1:2):[0,4,3][Math.floor(seed*9.136)%3]
      const seat=b.rider={seed,kind,job:6,riding:true,sample,body:[id,kind,0,-1-sample],
        along,across,localYaw:yaw,localSize:size,size:size*b.size,paint:pigments[floor(seed*8.772)%pigments.length],
        seat:[along,yaw,size,across],sweep:b.sweep}
      manner(seat,id)
      seat.authority=1;seat.halo=.25;seat.disturbance=seat.look=seat.approach=0
      riders.push(seat)
    }
  }
  const population=firstGuest+riders.length
  const parts=scene.company=casting(population,boats.length+riders.length)
  const groups=[]
  for(const type of strideKinds){
    if(!scene.pack.models['actor'+type+'0'])continue
    const cap=people.filter(p=>p.kind===type).length+8+boats.filter(b=>b.rower===type).length+riders.filter(p=>p.kind===type).length
    const tags=groups[type]=[0,1,2,3].map(l=>'actor'+type+l)
    for(let i=0;i<tags.length;i++)scene.reserve(tags[i],min(cap,[231,368,550,1350][i]))
  }
  const samples=Array.from({length:5},(_,i)=>{
    const name='trade_hold'+i
    if(!scene.pack.models[name])return null
    scene.reserve(name,80);scene.reserve(name+'_mid',168)
    return [name,name+'_mid']
  })
  for(const p of people){
    const keeper=p.exchange&&p.job===1||p.job===5
    const visitor=p.exchange&&p.job===2&&p.behavior<.294&&![0,6,7].includes(p.kind)
    const goods=p.ritual??p.household??p.exchange?.kind??Math.floor((p.seed*13.617%1)*5)
    p.sample=!p.preparing&&(keeper||visitor||p.job===6||p.ritual>=0||p.household>=0)&&samples[goods]?goods:-1
  }
  const utensils=Array.from({length:4},(_,i)=>{
    const name='trade_tool'+i
    if(!scene.pack.models[name])return null
    scene.reserve(name,48);scene.reserve(name+'_mid',68)
    return [name,name+'_mid']
  })
  const pairs=bargains(people)
  const boatGroups=[]
  for(let type=0;type<(scene.pack.models.dugout80?9:scene.pack.models.dugout53?6:4);type++){
    const tags=boatGroups[type]=(scene.pack.models.dugout53?[0,1,2,3]:[0,1,2]).map(l=>'dugout'+type+l)
    const cap=boats.filter(b=>b.kind===type).length
    for(const tag of tags)scene.reserve(tag,cap)
  }
  const district=walkDistrict(people),witness=neighbours(ground)
  const trace=city.arrivalShadows={count:0,points:new Float32Array(1024*4)}
  const waders=crossings(scene,LIVE)
  // The eyes can read the next footfall beyond the much smaller
  // neighbourhood in which people can actually touch the eagle.
  const ahead=[],across=[],near=city.sighted=[],region=[]
  for(const b of boats)position(b,0)
  let last=-1
  function update(time,dt,camera,state,boatsOnly=false,eye=camera.position){
    parts.reset()
    const playback=state.replay
    const fleet=playback?.boats??boats
    if(!boatsOnly&&!playback)advanceResponses(state,dt)
    // Steering, predictions and social contacts stay at the pilot even
    // during a held look. Only the visible level of detail follows it.
    const eyeDraw=camera.position,{p:eagle}=state
    const looking=eye!==eyeDraw
    const reset=abs(time-(playback?.last??last))>.25
    if(playback)playback.last=time
    else if(!boatsOnly)last=time
    ahead.length=across.length=near.length=region.length=0
    for(const b of fleet){
      if(b.moored)continue
      if(playback){position(b,time-b.delay);continue}
      if(reset){b.delay=0;b.moving=1;b.drift=0}
      const hold=max(b.response?.hold||0,b.rider?.response?.hold||0,b.tilt?.hold||0)
      if(hold||b.drift){
        const prior=b.drift||0
        b.drift=damp(prior,hold,hold>prior?4.66:2.19,dt)
        if(b.drift<.001)b.drift=0
        b.delay+=dt*b.drift*b.moving
      }
      position(b,time-b.delay)
      if((b.x-eye.x)**2+(b.z-eye.z)**2>172**2)continue
      if(b.lane.dx===0&&abs(cos(b.a))>.94)ahead.push(b)
      if(b.lane.dz===0&&abs(sin(b.a))>.94)across.push(b)
    }
    if(!playback)junctions(across,ahead,dt)
    if(boatsOnly)return
    parts.frame(eyeDraw,time,dt,reset,eagle)
    witness.gather(state)
    let waterReactions=0
    for(const b of fleet){
      const lost=lostHull(state,b)
      if(lost&&(b.moored||state.elapsed-lost.at>3.27))continue
      const range=(b.x-eye.x)**2+(b.z-eye.z)**2+eye.y**2
      const d=looking?(b.x-eyeDraw.x)**2+(b.z-eyeDraw.z)**2+eyeDraw.y**2:range
      if(d>403**2)continue
      if(!b.moored){
        b.stroke=b.seed+(time-b.delay*.87)*b.rate
        oar(b)
        b.motion[0]=b.stroke;b.motion[1]=b.moving
      }
      rollDeck(b)
      const spilling=b.cargo&&state.elapsed<=b.cargo.until
      const lod=d<(spilling?28:16)**2?0:d<40**2?1:d<115**2||boatGroups[b.kind].length<4?2:3,s=b.size
      const direction=b.angle=b.moored?b.a:b.a+.012*sin(time*1.32+b.seed)
      b.body[2]=b.stroke
      b.y=0
      const style=d<15**2?0:d<49**2?1:d<135**2?2:3
      const hull=lost?-1:scene.place(boatGroups[b.kind][lod],b.x,0,b.z,direction,s,s,s,b.paint,405,LIVE,0,b.motion)
      if(!lost&&b.cargo)placeCargo(scene,b,hull,state.elapsed,dt)
      if(b.moored){
        parts.cue(hull,b.seed,b.courage,9,0,0,time,0,b)
      }else{
        reaction(b,state,dt,time,reset,range,true)
        if(witness.active)witness.listen(b,state,dt,true)
        if(playback)playback.restore(b)
        if(b.disturbance>.34)waterReactions++
        const person=scene.place(groups[b.rower][style],b.x,0,b.z,direction,s,s,s,b.paint,405,LIVE,0,b.body,crewFinish(b,state.elapsed))
        parts.cue(person,b.seed,b.courage,4,b.look,b.disturbance,time,b.pitch,b)
      }
      if(b.rider){
        const q=b.rider
        const sinA=sin(direction),cosA=cos(direction)
        q.x=b.x+s*(sinA*q.along+cosA*q.across)
        q.z=b.z+s*(cosA*q.along-sinA*q.across)
        q.y=.117*s
        q.a=direction+q.localYaw
        q.body[2]=q.seed+time*(1.21+.482*q.courage)
        reaction(q,state,dt,time,reset,range,true)
        if(witness.active)witness.listen(q,state,dt,true)
        if(playback)playback.restore(q)
        if(q.disturbance>.34)waterReactions++
        const passenger=scene.place(groups[q.kind][style],b.x,0,b.z,direction,s,s,s,q.paint,405,LIVE,0,q.body,crewFinish(q,state.elapsed))
        parts.cue(passenger,q.seed,q.courage,8,q.look,q.disturbance,time,q.pitch,q)
        if(!lost&&d<42**2&&samples[q.sample]){
          scene.place(samples[q.sample][d<14**2?0:1],q.x,q.y+.482*q.size,q.z,q.a,1,1,1,0xffffff,47,LIVE,0,q.body)
        }
      }
    }
    trace.count=0
    const candidates=district(eye)
    stats.candidates=candidates.length
    for(const agent of candidates){
      const p=playback?playback.get(agent):agent
      if(p.lane)position(p,time-(p.stoppage||0))
      else if(p.procession)ascend(p,time)
      const d=(eye.x-p.x)**2+(eye.z-p.z)**2+(eye.y-p.y-.91*p.size)**2
      if(d>(p.court?448:297)**2){p.range=Infinity;continue}
      const bridge=p.lane?.bridge
      if(bridge){
        const u=abs(bridge.rot?p.z-bridge.z:p.x-bridge.x)-bridge.span*.5
        p.y=max(1.625,3.438-max(0,u-.021)*.477)
      }
      p.range=d
      region.push(p)
      const close=d<32**2
      const stay=!close&&!playback&&witness.local(p)
      reaction(p,state,dt,time,reset,d,false,stay)
      if(close||stay)near.push(p)
    }
    const active=playback?.physical??physical
    if(!playback){
      if(witness.active)witness.choose(near)
      for(const p of near)witness.listen(p,state,dt)
    }
    contacts(near,active,state,ground,scene.grounding,dt,witness)
    let reactions=0
    for(const p of region){
      const d=looking?(p.x-eyeDraw.x)**2+(p.z-eyeDraw.z)**2+(eyeDraw.y-p.y-.91*p.size)**2:p.range
      const lod=d<9.6**2?0:d<27**2?1:d<73**2?2:3
      if(p.disturbance>.34||p.response)reactions++
      const pose=p.motion
      pose[0]=p.id;pose[1]=p.kind;pose[2]=p.procession?p.tread:p.seed+(p.lane?p.walkTime:time)*p.rate;pose[3]=p.lane?(1-p.still)*(1-p.stop)*(1-(p.response?.hold||0)):p.sample>=0?-1-p.sample:0
      const turn=(p.pivot*(1-.77*p.still)+p.watchTurn)*p.authority
      p.drawA=p.a+(p.deal?.058*p.look:p.job>=5?0:p.lane?turn:.063*sin(p.seed+time*.73)+.181*p.look)
      if(p.response)anchor(p)
      if(playback)playback.restore(p)
      const x=p.drawX,z=p.drawZ,a=p.drawA
      // These people extend beyond the near dynamic shadow map.
      // Use the solver's final feet, including avoidance and stair pitch.
      if(p.court&&d>13**2&&trace.count<1024){
        const k=4*trace.count++
        trace.points[k]=x;trace.points[k+1]=p.y;trace.points[k+2]=z;trace.points[k+3]=p.size
      }
      const i=scene.place(groups[p.kind][lod],x,p.y,z,a,p.width,p.size,p.size,p.paint,p.court?459:306,LIVE,0,pose)
      const missing=state.parcels?.get(p.id)
      if(missing&&d<84**2&&scene.fragments)placeParcels(scene,i,p,missing,state.elapsed,dt)
      parts.cue(i,p.seed,p.behavior,p.job,clamp(p.look-turn*.882,-1.45,1.45),p.disturbance,time,p.pitch,p)
      if(p.preparing&&d<39**2){
        const prop=utensils[p.preparing-1][d<11**2?0:1]
        scene.place(prop,x,p.y+.446*p.size,z,a,1,1,1,0xffffff,43,LIVE,0,pose)
      }
      if(p.sample>=0&&d<42**2){
        const prop=samples[p.sample][d<12**2?0:1]
        scene.place(prop,x,p.y+(p.job===5||p.job===6?.486:1.112)*p.size,z,a,1,1,1,0xffffff,46,LIVE,0,pose)
      }
    }
    for(const {give,take,sample,phase} of pairs){
      if(playback){
        const a=playback.actors[give.id],b=playback.actors[take.id]
        if(a&&b)parts.match(a,b,sample,phase)
      }else parts.match(give,take,sample,phase)
    }
    stats.birds=waders(time,camera.position,state,!boatsOnly&&dt>0)
    stats.inRecovery=state.responders?.size||0
    stats.contacts=active.length;stats.active=region.length;stats.nearby=near.length;stats.reacting=reactions+waterReactions;stats.boatReactions=waterReactions
  }
  // Use a separate seed after planning. These few centimetres of
  // dressing affect neither obstacle bounds nor the population stream.
  city.booths=stalls
  if(scene.pack.models.trade_drift00){
    const scatter=random(253991)
    for(const [x,z,a,kind] of stalls){
      const model='trade_drift'+kind+(scatter()<.5?0:1)
      const w=.928+.12*scatter(),d=.922+.14*scatter(),h=.833+.458*scatter()
      const tone=.834+scatter()*.36
      scene.place(model,x,1.603,z,a,w,h,d,[tone,tone,tone],39,LIVE)
    }
  }
  const stats={people:people.length,passengers:riders.length,canoes:boats.length,stalls:stalls.length}
  return {update,people,pairs,boats,riders,population,stalls,stats,near,
    restart(){last=-Infinity;physical.length=0}}
}
