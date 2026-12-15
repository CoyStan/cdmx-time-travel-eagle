import {attend} from './attention.js'
// Only the contact neighbourhood is solved locally. At street scale the
// WebGPU cell list handles separation and gaze (passers.wgsl). Agents
// travel on the same routes while off screen so a view change is cheap.
import {smooth,random} from './math.js'
import {leave} from './encounters.js'
import {clamp,damp} from '../flight.js'
const {min,max,PI,abs,sin,cos,sqrt,floor,hypot,atan2,sign}=Math
const tau=PI*2
const hash=v=>v-floor(v)
const angle=(a,b)=>atan2(sin(a-b),cos(a-b))

export function manner(p,i){
  const n=hash(p.seed*79.37)
  p.risk=hash(p.seed*17.784)
  p.courage=hash(p.seed*9.396)
  leave(p)
  p.id=i
  p.gazeRate=p.nodRate=p.pivot=p.greeting=p.pitch=p.hurry=p.fidget=p.talk=p.listen=0
  p.avoidX=p.avoidZ=p.attend=p.alarm=p.eyeHeight=0
  p.flinch=p.turnAway=0
  p.flowX=p.flowZ=p.drawX=p.drawZ=p.speedX=p.speedZ=0
  p.prevX=p.prevZ=p.sx=p.sz=p.svx=p.svz=p.gx=p.gz=0
  p.holdUntil=p.reserve=0
  p.prepared=false;p.pause=null;p.clan=0;p.stop=0
  p.grade=p.scare=p.lean=p.task=p.work=0
  p.halo=p.width*([.39,.332,.336,.322,.27,.347,.405,.394,.317,.338,.327][p.kind]||.332)
  p.freedom=p.lane?1:p.job>=5?0:p.job===1?.094:.19
  return n
}

export function orient(people,boats){
  // On a long journey, one or more members of a household keep a
  // common pace. A partner at a stall faces in to the goods.
  const rng=random(12211)
  let leader=null
  for(let i=0;i<people.length;i++){
    const p=people[i],l=p.lane
    if((p.job===1||p.job===3||p.job===5||p.job===6||p.y>3.6&&!l)&&[0,6].includes(p.kind))p.kind=rng()<.51?5:2
    if(p.kind===6&&rng()<.218)p.kind=1
    const n=manner(p,i)
    if(!l){
      if(p.exchange){
        p.clan=p.exchange.id
        p.partner=p.exchange.yaw
      }
      continue
    }
    if(p.travel){
      p.clan=p.travel.clock*5.4+1
    }else if(l.market&&!l.cross&&n<.322&&p.size>.84&&p.kind!==0&&p.kind!==6){
      // A circuit with a stop next to one of the six bays. Use travelled
      // distance for animation, including a smooth brake and restart.
      const first=rng()<.5
      const bays=l.bays||[-16.9,-11.28,-5.65,5.68,11.24,16.87]
      const bay=bays[floor(rng()*bays.length)]
      const d=first?l.length*.5+bay:l.length*1.5+PI*p.radius-bay
      const period=2*(l.length+PI*p.radius)/p.speed
      const duration=2.8+rng()*6.2
      p.pause={period,duration,where:d,turn:l.market*PI*.5}
      p.phase=hash(rng()*81.89)*(period+duration)*p.speed
      // The circular turn remains on the same side of the stall.
    }else if(l.length>12&&!l.bridge&&l===leader?.lane&&rng()<(l.market?.46:.34)&&!leader.clan){
      p.clan=leader.clan=1300+i
      p.speed=leader.speed;p.rate=p.speed*tau/(p.size*1.38)
      // The lateral room to both sides is measured while tracing street
      // lanes. Stagger a pair where a full second file would hit a wall.
      const rad=leader.radius
      const slim=l.corridor<.8
      const inner=slim?.402:min(.816,max(.432,rad*.736))
      const outer=min(l.corridor||2,inner+min(.743,.54*rad+.291))
      leader.radius=p.radius=(inner+outer)*.5
      leader.companion=-(outer-inner)*.5;p.companion=-leader.companion
      p.phase=leader.phase+(rng()-.5)*(slim?.331:.8)+(slim?1.086:0)
      p.partner=-1;leader.partner=1
      if(p.kind===leader.kind)p.kind=p.kind===1?3:1
    }
    leader=p.pause?null:p
  }
  // Pick additional physical builds after route construction. A change
  // of clothing must not reseed another household's walk or work.
  for(const p of people){
    const v=hash(p.seed*531.395)
    if(p.procession)p.kind=p.procession.type
    else if(p.preparing)p.kind=p.preparing<4||v<.484?12:11
    else if(p.job>=5)p.kind=v<.494?11:12
    else if(v<.367){
      if(p.kind===1||p.kind===5)p.kind=8
      else if(p.kind===0||p.kind===6)p.kind=7
      else p.kind=v<.206?9:10
    }
    if(p.kind===7)p.halo=.407*p.width
  }
  for(let i=0;i<boats.length;i++){
    const b=boats[i]
    manner(b,i+people.length)
    b.halo=.25;b.freedom=0;b.approach=0;b.disturbance=b.look=0
  }
}

export function journey(p,time){
  let d=p.phase+p.speed*time
  p.stop=0
  if(p.pause){
    const {period,duration,where}=p.pause
    // Integrate a trapezoidal speed profile. Ramp length .78 seconds.
    const v=d/p.speed,n=floor(v/(period+duration))
    const t=v-n*(period+duration)
    const ramp=.78,run=period-ramp
    const a=min(t,ramp)
    const b=min(ramp,max(0,t-run-ramp))
    const u=.5*a*a/ramp+clamp(t-ramp,0,run)+b-.5*b*b/ramp
    d=where+(period*n+u)*p.speed
    p.stop=1-clamp(min(t/ramp,(period+ramp-t)/ramp))
    p.listen=smooth(0,.83,p.stop)
  }
  p.walkTime=(d-p.phase)/max(.01,p.speed)
  return d
}

export function converge(p,u){
  const l=p.lane
  if(p.companion){
    // Members walk abreast, falling into file around a tight bend.
    const spread=smooth(-.45,2.1,min(u,l.length-u))
    const offset=p.companion*(.51+.49*spread)
    p.x+=cos(p.a)*offset;p.z-=sin(p.a)*offset
  }
  if(p.listen>0)p.a+=angle(p.pause.turn,p.a)*p.listen
}

function respond(p,x,y,z,state,dt,time,boat,back=0){
  const e=state.p
  const speed=state.speed
  const vx=state.manual?state.vx:-sin(state.yaw)*speed
  const vz=state.manual?state.vz:-cos(state.yaw)*speed
  const vy=state.manual?state.vy:sin(state.slope??state.glide)*speed
  const course=p.lane&&!boat?p.speed*(1-p.stop):0
  const u=sin(p.a)*course,w=cos(p.a)*course
  const dx=x-e.x+(vx-u)*back,dz=z-e.z+(vz-w)*back,dy=y-e.y+vy*back
  const horizontal=hypot(dx,dz)
  const inv=1/max(.1,hypot(vx,vz))
  const crossing=(dx*vx+dz*vz)*inv,side=(dz*vx-dx*vz)*inv
  const view=atan2(-dx,-dz)
  const facing=cos(p.a-view)
  const arrival=clamp((dx*vx+dz*vz+dy*vy)/max(1,speed*speed),0,.384+.311*p.risk+.134*facing)
  const climb=min(1.27,arrival*arrival*2.3)
  const r=hypot(dx-arrival*(vx-u),dz-arrival*(vz-w),dy-arrival*vy-climb)
  const direct=hypot(horizontal,dy)
  const range=min(r,direct)
  const surprise=max(p.alarm,smooth(4.5+1.5*p.risk,.97,range)*smooth(-3.17,-.3,crossing))
  const notice=smooth(10+2.73*p.risk,1.31,min(r*1.38,direct))*(.78+.22*facing)
  const intensity=surprise*max(.23,.59+.41*p.courage,.98*smooth(1.9,.21,range))
  const k=5.7+7.61*p.courage
  p.alarm=damp(p.alarm,0,2.84,dt)
  p.disturbance=damp(p.disturbance,max(intensity,.19*notice),intensity>p.disturbance?k:2.06+p.risk,dt)
  p.attend=damp(p.attend,max(notice,p.disturbance),notice>p.attend?9.26:1.57+p.courage,dt)
  const rel=angle(view,p.a)
  attend(p,rel,atan2(-dy,horizontal),dt)
  // Turn the near shoulder out of the predicted line. Someone busy
  // with the oar commits later, then has a faster, deeper recoil.
  const hurry=1-p.courage
  const alarm=smooth(2.01,.36,r)*smooth(-1.41,.21,crossing)
    *smooth(.64,.21,crossing/max(4,speed)+p.risk*.14)*smooth(4,13,speed)
  if(alarm>.083&&abs(p.flinch)<.086){
    const v=cos(p.a)*(dx-arrival*(vx-u))-sin(p.a)*(dz-arrival*(vz-w))
    p.turnAway=abs(v)>.091?sign(v):p.courage>.5?1:-1
  }
  const flinch=p.turnAway*alarm*(.79+.25*hurry)
  p.flinch=damp(p.flinch,flinch,alarm>abs(p.flinch)?12+7*hurry:3.17,dt)
  if(boat||p.procession)return
  // Commit to the chosen side until the tips clear. A human can take
  // one quick step, not move bodily with the camera as it banks.
  // On a fast wall ride the bird is still rolling, and can
  // leave the plane at any instant. Walkers who can see it start
  // their one step a little earlier, with the same foot limits.
  const rail=state.slide||state.wall
  const shove=p.lane&&state.manual&&!state.target&&rail?.side?
    smooth(21,29.8,speed)*smooth(2.67,1.03,abs(dy)):0
  const need=smooth(2.21+.217*shove,.586+1.219*shove,range)*smooth(-1.18,.93,crossing)*
    smooth(-.6,.073,state.speed*(.376+.227*p.courage+.047*shove)-crossing)
  // A crossing can now run through the very place a walker is
  // stepping to. Redirect only while a second step is possible.
  const release=state.lastPush
  const rethink=release?.foot&&p.lane&&state.elapsed-release.at<.119&&
    arrival>.19&&need>.46&&p.approach>.14&&abs(side)>.24&&
    side*(p.awayZ*vx-p.awayX*vz)*inv<-.147
  if(need>.092&&p.approach<.16&&time>p.holdUntil||rethink){
    const drift=(w*vx-u*vz)*inv
    const future=side+drift*(arrival+.194)
    p.flee=abs(future)<.214?(abs(drift)>.46?sign(drift):p.behavior>.5?1:-1):sign(future)
    p.awayX=-vz*inv*p.flee;p.awayZ=vx*inv*p.flee
  }
  const length=p.deal||p.onStep?0:p.lane?.894+.271*p.risk:p.job===1?.21:p.job===5||p.job===6?0:.24+.209*p.risk
  if(need>.092){
    if(time>p.holdUntil)p.reserve=0
    p.reserve=max(p.reserve,need)
    p.holdUntil=time+arrival+.145+.144*p.risk
  }
  const demand=time<p.holdUntil?p.reserve:need
  p.approach=damp(p.approach,demand,demand>p.approach?7.11:1.71,dt)
  const sweep=length*smooth(.048,.938,p.approach)
  const sentry=!p.lane&&p.job===1
  const ux=sentry?-sin(p.a):p.awayX||0
  const uz=sentry?-cos(p.a):p.awayZ||0
  let man=ux*sweep
  if(p.narrow){
    const edge=p.lane.halls.reach-.011+.109*(p.width-1)
    man+=p.narrow*(clamp(man,p.center-edge-p.x,p.center+edge-p.x)-man)
  }
  const a=man-p.avoidX,b=uz*sweep-p.avoidZ
  const step=min(1,(dt*(demand>p.approach?1.761:.791))/max(.001,hypot(a,b)))
  p.avoidX+=a*step;p.avoidZ+=b*step
}

function quiet(p,reset,dt){
  if(reset){
    leave(p)
    p.gazeRate=p.nodRate=p.pivot=p.avoidX=p.avoidZ=p.sx=p.sz=p.svx=p.svz=p.alarm=p.disturbance=p.look=p.attend=p.approach=p.pitch=0
    p.holdUntil=p.reserve=0
    p.flee=p.awayX=p.awayZ=p.flinch=p.turnAway=0
    p.prepared=false
  }else if(p.attend>.0001||p.approach>.0001){
    p.disturbance=damp(p.disturbance,0,3.52,dt)
    p.attend=damp(p.attend,0,2.79,dt)
    p.gazeRate=p.nodRate=0
    p.alarm=damp(p.alarm,0,3.83,dt)
    p.look=damp(p.look,0,4.16,dt)
    p.pitch=damp(p.pitch,0,3.78,dt)
    p.avoidX=damp(p.avoidX,0,3.9,dt);p.avoidZ=damp(p.avoidZ,0,3.9,dt)
    p.approach=damp(p.approach,0,3.34,dt)
    p.flinch=damp(p.flinch,0,4.51,dt)
  }
}
export function reaction(p,state,dt,time,reset,d,boat=false,stay=false){
  const eyeline=(p.job===5||p.job===6?.97:1.491)*p.size
  if(reset||d>41**2&&!p.resting&&!stay)quiet(p,true,dt)
  p.resting=d>41**2&&!stay
  if(abs(state.p.y-p.y)<15&&d<39**2){
    const u=boat&&!p.riding?-1.61*p.size:0
    if(!boat&&state.manual&&d<21**2&&dt>0){
      // At street speed a crossing can move by nearly a metre in one
      // long frame. Read the relative path at the middle of each short
      // interval, so the avoidance step starts at the same separation.
      const n=min(12,max(1,Math.ceil(dt*120-1e-6))),step=dt/n
      for(let j=0;j<n;j++){
        const back=dt-step*(j+.5)
        respond(p,p.x,p.y+eyeline,p.z,state,step,time-back,false,back)
      }
    }else respond(p,p.x+sin(p.a)*u,p.y+eyeline+(boat&&!p.riding?.197*p.size:0),p.z+cos(p.a)*u,state,dt,time,boat)
  }else if(!reset&&(stay||d<42**2))quiet(p,false,dt)
  if(boat)return
  const move=p.lane?p.speed*(1-p.stop):p.advance||0
  p.flowX=sin(p.a)*move;p.flowZ=cos(p.a)*move
  p.gx=p.x+p.avoidX;p.gz=p.z+p.avoidZ
  p.drawX=p.gx;p.drawZ=p.gz
  p.authority=0
}


// Keep an exact, small set of contacts at the bird with no GPU readback.
// Outside this core the same people participate in the compute solve.
// A transition over 9 m hides the difference in rates and precision.
// A frightened walker still needs room for the leading foot. Probe the
// next half stride at ankle, knee and shoulder height before committing
// to a side step. Clip the intended reach, then let the ordinary movement
// filter carry the hips to it. No snapping to the nearest wall.
const sides=[]
function footspace(p,x,z,ux,uz,length,ground){
  const reach=Math.hypot(ux,uz)
  if(reach<.016||length<.006||!p.lane||p.narrow)return length
  const base=p.y
  const r=p.size*(.423+.075*p.approach)
  const boxes=ground.cover.query(sides,x,base,z,1.819,.015,1.552*p.size)
  let stop=length
  const lead=.27
  const a=x+lead*p.flowX,b=z+lead*p.flowZ
  for(const o of boxes){
    if(o.hi<base+.064||o.lo>base+1.61*p.size||o.kind==='leaves')continue
    const dx=a-o.x,dz=b-o.z
    const u=dx*o.c-dz*o.s,v=dx*o.s+dz*o.c
    const du=ux*o.c-uz*o.s,dv=ux*o.s+uz*o.c
    const w=o.w+r,d=o.d+r
    if(abs(u)>w+abs(du)*stop||abs(v)>d+abs(dv)*stop)continue
    const tx=abs(du)>.01?(-Math.sign(du)*w-u)/du:-1e5
    const tz=abs(dv)>.01?(-Math.sign(dv)*d-v)/dv:-1e5
    const t=max(0,tx,tz)
    if(t>=stop||abs(u+t*du)>w+.003||abs(v+t*dv)>d+.003)continue
    if(t>0||(abs(u)-w>=abs(v)-d?u*du:v*dv)<0)stop=t
  }
  return stop
}
const nearby=[]
function pushout(p,ground,seats){
  const r=p.size*(p.lane?.corridor?.358:.247),base=p.y
  const x=p.gx+p.sx,z=p.gz+p.sz
  const obstacles=ground.cover.query(nearby,x,base,z,r,.03,1.68*p.size)
  for(const o of obstacles){
    if(o.kind==='leaves'||o.hi<base+.091||o.lo>base+1.566*p.size)continue
    const dx=x-o.x,dz=z-o.z
    if(o.round){
      const d=max(.004,hypot(dx,dz))
      if(d>=o.w+r)continue
      const f=(min(.16,o.w+r-d))/d
      p.sx+=f*dx;p.sz+=f*dz
    }else{
      const u=dx*o.c-dz*o.s,v=dx*o.s+dz*o.c
      const wx=o.w+r-abs(u),wz=o.d+r-abs(v)
      if(min(wx,wz)<=0||min(wx,wz)>.55)continue
      const a=wx<wz?sign(u)*min(wx,.141):0
      const b=wx>=wz?sign(v)*min(wz,.141):0
      p.sx+=a*o.c+b*o.s;p.sz+=b*o.c-a*o.s
    }
  }
  const list=seats?.near(x,z)
  if(list)for(const b of list){
    if(b.y>base+1.51||b.y+b.h<base+.114)continue
    const dx=x-b.x,dz=z-b.z,d=max(.017,hypot(dx,dz))
    if(d>=b.r+r)continue
    const f=min(.121,b.r+r-d)/d
    p.sx+=f*dx;p.sz+=f*dz
  }
}
function separate(p,q,dx,dz){
  const vx=p.flowX-q.flowX,vz=p.flowZ-q.flowZ
  const dot=dx*vx+dz*vz
  const time=clamp(-dot/(.16+vx*vx+vz*vz),0,.496)
  const u=dx+vx*time,v=dz+vz*time
  const gap=p.halo+q.halo+.057+.155*max(p.approach,q.approach)
  const d=max(.017,sqrt(dx*dx+dz*dz))
  const reach=max(.037,sqrt(u*u+v*v))
  if(d>=gap&&reach>=gap)return
  const close=max(0,gap-d)*1.61/d
  const early=max(0,gap-reach)*(.834-time)/reach
  const x=dx*close+u*early,z=dz*close+v*early
  const factor=p.freedom/max(.1,p.freedom+q.freedom)
  p.ax+=x*factor;p.az+=z*factor
  q.ax-=x*(1-factor);q.az-=z*(1-factor)
}
// The CPU stencil has the same distance and elevation bounds as the
// original all-pairs test. At two metres a 3x3 neighbourhood is enough.
// Keep the final bounds test even across the wrap at the domain edge.
const cells=new Int32Array(64*64)
let links=new Int32Array(512)
export function contacts(near,physical,state,ground,seats,dt,witness){
  physical.length=0
  cells.fill(-1)
  if(near.length>links.length)links=new Int32Array(near.length*2)
  const {p:bird}=state
  for(let i=0;i<near.length;i++){
    const p=near[i]
    const reach=max(.001,hypot(p.avoidX,p.avoidZ))
    if(reach>.016&&p.lane){
      const ux=p.avoidX/reach,uz=p.avoidZ/reach
      const step=footspace(p,p.x,p.z,ux,uz,reach,ground)
      p.gx=p.x+step*ux;p.gz=p.z+step*uz
    }
    const x=p.gx+p.sx,z=p.gz+p.sz
    p.ax=p.az=0
    const ix=floor(x*.5),iz=floor(z*.5)
    for(let v=iz-1;v<=iz+1;v++){
      const row=(v&63)*64
      for(let u=ix-1;u<=ix+1;u++){
        for(let j=cells[row+(u&63)];j>=0;j=links[j]){
          const q=near[j]
          const dx=x-q.gx-q.sx
          if(abs(dx)>1.97||abs(p.y-q.y)>.69)continue
          const dz=z-q.gz-q.sz
          if(abs(dz)>1.97)continue
          separate(p,q,dx,dz)
        }
      }
    }
    const slot=(iz&63)*64+(ix&63)
    links[i]=cells[slot];cells[slot]=i
  }
  for(const p of near){
    const core=1-smooth(13,22,hypot(bird.x-p.x,bird.z-p.z))
    const blend=max(core,p.audience||0)
    const limit=p.lane?.896:.284*p.freedom
    const response=dt>0?1-Math.exp(-dt*10.31):p.prepared?0:.63
    p.sx+=response*(p.ax-.197*p.sx)
    p.sz+=response*(p.az-.197*p.sz)
    const clip=min(1,limit/max(.0001,hypot(p.sx,p.sz)))
    p.sx*=clip;p.sz*=clip
    if(dt>0||!p.prepared){
      if(witness?.active)witness.room(p)
      if(p.lane||p.approach>.02&&p.job<5)pushout(p,ground,seats)
    }
    const scale=min(1,1.12/max(.01,hypot(p.sx,p.sz)))
    p.sx*=scale;p.sz*=scale
    if(p.narrow){
      const delta=p.gx+p.sx-p.center
      const reach=p.lane.halls.reach
      p.sx+=p.narrow*(clamp(delta,-reach,reach)-delta)
    }
    // Bound relocation during a tight squeeze, including corner contacts.
    if((!p.prepared||dt>.091)&&p.lane){
      p.svx=p.flowX;p.svz=p.flowZ
    }
    if(p.prepared&&dt>0&&!p.procession){
      const x=p.gx+p.sx-p.prevX,z=p.gz+p.sz-p.prevZ
      const mobility=p.lane?min(p.speed+.68+p.approach*.83,2.311*p.size):.71+p.approach*.558
      const q=max(0,1-dt*mobility/max(.0001,hypot(x,z)))
      p.sx-=x*q;p.sz-=z*q
      if(p.lane){
        // The planted foot pushes first, then the body gains lateral
        // speed. Ease abrupt changes of route velocity at tight crossings.
        const targetX=x*(1-q)/dt,targetZ=z*(1-q)/dt
        const ax=targetX-p.svx,az=targetZ-p.svz
        const ramp=hypot(ax,az)/(6.21+p.approach*2.79)
        const amount=ramp<dt?1:dt/ramp
        p.svx+=ax*amount;p.svz+=az*amount
        // The planted foot cannot impart the final velocity over the
        // entire display frame. Integrate the ramp, then the part at
        // steady speed if the body finished accelerating early.
        const halfStep=.5*amount*min(dt,ramp)
        p.sx+=dt*(p.svx-targetX)-ax*halfStep
        p.sz+=dt*(p.svz-targetZ)-az*halfStep
        // Turn the pelvis into a side step. The initial weight transfer
        // follows the chosen escape side before the route reaches it.
        const speed=(1-q)/dt
        const steer=smooth(.008,.273,p.approach)
        const anticipation=steer*clamp((p.reserve-p.approach)*1.43,0,1)*.58
        const ux=x*speed+(p.awayX||0)*anticipation
        const uz=z*speed+(p.awayZ||0)*anticipation
        const pace=hypot(ux,uz)
        const lateral=ux*cos(p.a)-uz*sin(p.a)
        const forward=ux*sin(p.a)+uz*cos(p.a)
        const yaw=atan2(lateral,max(.224,forward))
        const fraction=smooth(.128,.596,pace)*(.862+.139*steer)*(1-p.stop)
        const desired=clamp(yaw,-1.22,1.22)*fraction
        const next=damp(p.pivot,desired,8.11+steer*3.69,dt)
        const limit=dt*(2.64+.78*steer)
        p.pivot+=clamp(next-p.pivot,-limit,limit)
      }
    }
    p.authority=blend
    p.prevX=p.gx+p.sx;p.prevZ=p.gz+p.sz
    p.drawX=p.gx+p.sx*blend;p.drawZ=p.gz+p.sz*blend
    p.prepared=true
    if(core===1&&abs(bird.y-p.y)<4.53)physical.push(p)
  }
}

