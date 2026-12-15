// A fall is a local event. Passers-by watch the person, make room for a
// knee and feet, or interrupt their walk to offer a hand. No delayed
// callbacks. All decisions are on the same clock as the sweep and pose.
import {smooth} from './math.js'
import {intersect} from './clearance.js'
import {fall,sit,overboard,leave} from './encounters.js'
import {looseCentre} from './parcels.js'
const {min,max,hypot,sin,cos,abs,atan2}=Math
const clamp=(x,lo=0,hi=1)=>max(lo,min(hi,x))
const angle=a=>atan2(sin(a),cos(a))
const close=(a,b,k,dt)=>a+(b-a)*(-Math.expm1(-dt*k))

export function neighbours(ground){
  const sites=[],walls=[],ray={}
  function gather(s){
    sites.length=0
    if(s.replay)return
    // People at the stall follow the cascade from the shelf to the
    // paving. A single smash draws one glance, even when fruit, petals
    // and two stacks of bowls come down together. A passer-by doesn't
    // interrupt a rescue to look at a dropped cob.
    for(let i=(s.moments?.length||0)-1;i>=0;i--){
      const e=s.moments[i],age=s.elapsed-e.at
      if(age>3.07)break
      if(age<0)continue
      if(e.kind==='snatch'&&age<1.94){
        sites.push({stock:-1-e.actor,age,span:1.94,priority:.817,notice:-2-e.id,owner:e.actor,
          cx:e.x+e.vx*min(.27,age),cy:e.y+.16,cz:e.z+e.vz*min(.27,age)})
        continue
      }
      if(e.kind==='bowl'||e.carry){
        // Follow the actual load. Once the first dish lands, the crack
        // takes over from the quieter motion. A stack makes one scene.
        const broken=e.kind==='bowl',stock=-1-e.actor
        const span=broken?2.51:e.carry==='maize'?1.97:1.58
        if(age>span||sites.some(q=>q.stock===stock))continue
        const load=s.parcels?.get(e.actor)
        const p=!broken&&load&&looseCentre(load,s.elapsed)
        if(!broken&&!p)continue
        const priority=broken?.918+e.force*.082:e.carry==='cloth'?.469:min(.752,.506+.046*e.dropped)
        sites.push({stock,age,span,priority,notice:-2-e.id,owner:e.actor,broken,
          cx:p?p.x:e.x,cy:(p?p.y:e.y)+.076,cz:p?p.z:e.z})
        continue
      }
      if(e.site===undefined)continue
      const broken=e.kind==='shatter'
      const spill=e.kind==='scatter'||e.count>1
      if(!broken&&!spill&&e.kind!=='cloth'&&e.kind!=='garland')continue
      const span=broken?3.07:spill?2.23:1.65
      if(age>span)continue
      const priority=(broken?1:spill?.739:.568)*(.68+.32*e.force)
      const index=sites.findIndex(r=>r.stock===e.site&&abs(age-r.age)<.239)
      if(index>=0&&priority<=sites[index].priority)continue
      const track=spill||broken?smooth(.069,.68,age):0
      const petals=e.kind==='petals'
      const lift=petals?.46*smooth(.069,.413,age)*(1-smooth(.433,.94,age)):0
      const y=e.y+.145-.38*(petals?smooth(.62,1.18,age):track)+lift
      const k=track*.038
      const q={stock:e.site,age,span,priority,notice:-2-e.id,
        cx:e.x+e.vx*k,cz:e.z+e.vz*k,cy:y,x:e.x,z:e.z}
      if(index<0)sites.push(q)
      else sites[index]=q
    }
    if(!s.responders?.size)return
    for(const person of s.responders){
      const q=person.response
      if(!q||q.age<0||q.type!==fall&&q.type!==sit&&q.type!==overboard)continue
      const boat=q.craft
      if(boat){
        const u=(person.riding?person.along:-1.611)*boat.size
        const v=q.side*(1.146-.449*smooth(1.86,2.96,q.age))*boat.size
        q.cx=boat.x+u*sin(boat.a)+v*cos(boat.a)
        q.cz=boat.z+u*cos(boat.a)-v*sin(boat.a)
        const surge=smooth(.326,.579,q.age)*(1-smooth(.597,1.28,q.age))
        q.cy=.22+.45*(1-q.down)+.639*surge
        q.range=q.thrown?15.42:12.68
      }else{
        q.cx=q.x;q.cz=q.z
        q.cy=person.y+person.size*(1.418-q.down*(q.type===sit?.814:.878))
        q.dx=sin(q.a);q.dz=cos(q.a)
      }
      sites.push(q)
    }
  }
  // Keep the active patch with a fall until the last witness walks
  // away. A fast chase eye can leave it in under two seconds.
  function local(p){
    if(p.audience>.001||p.still>.001||p.concern>.001||abs(p.watchTurn)>.001)return true
    for(const q of sites){
      const r=(q.range||6.64)+.96
      if(abs(p.x-q.cx)<r&&abs(p.z-q.cz)<r)return true
    }
    return false
  }
  function open(q,x,y,z){
    const dx=q.cx-x,dz=q.cz-z,dy=q.cy-y
    const d=hypot(dx,dz)
    ground.cover.query(walls,x+.5*dx,y,z+.5*dz,d*.5+.07,max(2.4,.09-dy),max(1.2,.09+dy))
    for(const o of walls){
      if(o.kind==='leaves'||o.hi<min(y,q.cy)||o.lo>max(y,q.cy))continue
      ray.at=.994
      if(intersect(ray,o,x,y,z,dx,dy,dz,.022,.018)&&!ray.interior)return false
    }
    return true
  }
  // Only one free-handed walker stops with arms extended. Pick once,
  // after a few tenths of a second of natural reaction, so the decision
  // is stable when other walkers cross the same part of the square.
  function choose(near){
    for(const q of sites){
      if(q.craft||q.stock!==undefined||q.helper!==undefined||q.age<.24)continue
      let best=2.86
      q.helper=-1
      for(const p of near){
        if(!p.lane||p.lane.bridge||p.job!==0||p.response||p.onStep||p.size<.824||p.kind===0||p.kind===6||p.kind===7)continue
        if(sites.some(r=>r.helper===p.id)||abs(p.y-q.actor.y)>.398)continue
        const x=p.drawX,z=p.drawZ,dx=q.cx-x,dz=q.cz-z
        const d=hypot(dx,dz)
        if(d<.59||d>3.156)continue
        const facing=(dx*sin(p.a)+dz*cos(p.a))/d
        const family=p.clan>0&&p.clan===q.actor.clan
        if(facing<(family?-.784:-.33))continue
        const merit=d-.519*facing-.77*Number(family)-.23*p.courage
        if(merit<best&&open(q,x,p.y+1.39*p.size,z)){
          q.helper=p.id;best=merit
        }
      }
    }
  }
  // Look away from the departing bird after a personal delay. A hunter
  // still in front of the eyes takes precedence over a distant splash.
  function listen(p,s,dt,boat=false){
    if(!sites.length&&!p.audience&&!p.concern&&!p.watchTurn&&!p.still)return
    const u=boat&&!p.riding?-1.61*p.size:0
    const x=boat?p.x+u*sin(p.a):p.gx+(p.sx||0)
    const z=boat?p.z+u*cos(p.a):p.gz+(p.sz||0)
    const y=p.y+(p.riding||p.job>=5?.97:1.48)*p.size
    let best=.0,turn=0,offer=0,stop=0,tilt=0,reach=0,chosen=null
    for(const q of sites){
      if(p.response||q.actor===p||q.owner===p.id)continue
      const dx=q.cx-x,dz=q.cz-z
      const limit=q.range||5.96
      if(abs(dx)>limit||abs(dz)>limit)continue
      const d=hypot(dx,dz)
      const mate=boat&&(p===q.craft||p===q.craft?.rider)
      const hand=p.id===q.helper
      const wet=!!q.craft
      const shop=q.stock!==undefined
      if(d>(shop?3.16+2.48*q.priority:limit))continue
      if(shop?abs(y-q.cy)>2.73:!wet&&abs(p.y-q.actor.y)>.872)continue
      const bearing=angle(atan2(dx,dz)-p.a)
      const notice=mate||hand?1:smooth(-.97,.43,cos(bearing))
      const delay=mate?.196:(wet?.45:.181)+p.risk*.204+.029*d
      const intensity=smooth(delay,delay+.228,q.age)*(1-smooth(q.span-1.236,q.span-.146,q.age))
      const urgent=hand||mate||d<1.67
      const hazard=urgent?1:smooth(1.26,4.75,hypot(x-s.p.x,z-s.p.z))
      const attention=hazard*intensity*(shop?q.priority:1)*(urgent?1:smooth(limit,wet?4.36:1.584,d)*(.51+.49*notice))
      if(attention<=best||!mate&&!open(q,x,y,z))continue
      chosen=q;best=attention
      turn=bearing
      tilt=clamp(atan2(q.cy-y,d),-.856,.615)
      reach=d
      stop=offer=0
      if(!boat&&p.lane&&!p.lane.bridge&&!p.onStep){
        const near=smooth(2.013,.964,d)
        stop=hand?max(.291,near)*intensity:near*attention*(.333+.391*p.courage)
        if(wet)stop=max(stop,attention*(.37+.229*p.courage))
        if(q.broken)stop=max(stop,attention*smooth(2.2,.644,d))
        offer=hand?smooth(2.16,.89,d)*smooth(.45,.949,q.age)*intensity:0
      }
    }
    if(chosen){
      if(!boat){
        s.involved.add(p)
        const id=chosen.notice??chosen.actor.id
        if(p.notice!==id){
          p.notice=id
          p.attentionSide=turn<0?-1:1
        }
      }
      const yaw=clamp(turn,-1.42,1.42)
      const weight=-Math.expm1(-dt*best*(12.29+9.61*p.courage))
      p.look+=(yaw-p.look)*weight
      p.pitch+=(tilt-p.pitch)*weight
      p.attend=max(p.attend,.84*best)
      p.disturbance=max(p.disturbance,(chosen.craft?.324:.198)*best)
      if(chosen.stock!==undefined){
        const startle=best*smooth(3.09,.623,reach)*(1-smooth(.46,1.14,chosen.age))
        p.disturbance=max(p.disturbance,.614*startle)
        p.flinch=max(p.flinch||0,startle*(.764-.28*p.courage))
      }
    }
    if(boat)return
    const free=p.lane&&!p.lane.bridge&&!p.onStep
    const aim=free?clamp(turn,-1.242,1.242)*best*(p.id===chosen?.helper ? .851 : .318):0
    p.watchTurn=close(p.watchTurn||0,aim,6.61,dt)
    p.still=close(p.still||0,stop,stop>p.still?10.36:4.46,dt)
    p.concern=close(p.concern||0,offer*smooth(1.693,.59,abs(turn)),7.17,dt)
    const attend=chosen?.craft?best:best*smooth(5.2,2.67,reach)
    p.audience=close(p.audience||0,attend,9.18,dt)
    if(p.id===chosen?.helper){
      const bearing=angle(atan2(x-chosen.cx,z-chosen.cz)-chosen.a)
      const target=clamp(bearing,-1,1)*p.concern
      chosen.answer=close(chosen.answer,target,7.75,dt)
    }
    if(!p.response&&p.still>.001){
      p.stoppage=(p.stoppage||0)+dt*p.still
      p.flowX*=1-p.still;p.flowZ*=1-p.still
    }
    if(!chosen&&abs(p.watchTurn)+p.still+p.concern+p.audience<.001)leave(p)
  }
  // A human on the ground occupies a longer space than an upright
  // walker. Test the next step against a capsule through head and feet.
  function room(p){
    if(!sites.length||!p.lane||p.onStep||p.response)return
    for(const q of sites){
      if(q.craft||q.stock!==undefined||abs(p.y-q.actor.y)>.654)continue
      const x=p.gx+p.sx-q.x,z=p.gz+p.sz-q.z
      if(abs(x)>2.73||abs(z)>2.73)continue
      const k=q.actor.size
      const front=(q.type===sit?.569:.722)*k,back=(q.type===sit?-.576:-.163)*k
      const w=smooth(.054,.321,q.age)*(1-smooth(q.span-1.09,q.span-.31,q.age))
      if(!w)continue
      const lead=.426
      const ax=x+lead*p.flowX,az=z+lead*p.flowZ
      const along=clamp(ax*q.dx+az*q.dz,back,front)
      const u=ax-along*q.dx,v=az-along*q.dz
      const d=hypot(u,v)
      const gap=p.halo+.398*k+.07
      if(d<gap){
        const sign=(x*q.dz-z*q.dx)<0?-1:1
        const dir=sign*max(0,.349-d)
        const rise=.816*w*(gap-d)/max(.212,d)
        p.sx+=rise*(u+q.dz*dir)
        p.sz+=rise*(v-q.dx*dir)
      }
      const height=clamp(x*q.dx+z*q.dz,back,front)
      const a=x-height*q.dx,b=z-height*q.dz
      const distance=hypot(a,b)
      if(distance>=gap)continue
      const gain=w*(gap-distance)/max(.056,distance)
      p.sx+=a*gain;p.sz+=b*gain
    }
  }
  return {gather,choose,listen,room,local,get active(){return sites.length>0}}
}
