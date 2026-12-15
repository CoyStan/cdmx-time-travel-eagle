import {cargoPose} from './cargo.js'
import {readHull} from './hulls.js'
// One force at the contact, carried into the relative velocities of the
// two chines. Cut timber retains the boat's transform right up to impact.
// Evaluate at flight time so focus, pause and backward seeks all agree.
import {random,smooth} from './math.js'
import {turn,dot} from './pieces.js'
const {sin,cos,exp,expm1,sqrt,max,min,abs,atan2}=Math
const travel=(k,t)=>-expm1(-k*t)/k
export function launchPieces(e,groups){
  const r=random(e.seed),side=()=>2*r()-1
  const {size,heading,force}=e,c=cos(heading),s=sin(heading)
  const length=max(3,e.length),speed=max(1,e.speed)
  const fx=e.vx/speed,fz=e.vz/speed
  const run=Math.hypot(fx,fz)||1,ux=fx/run,uz=fz/run
  // Project the existing fractures onto the crossing. In a broadside
  // hit, separating port from starboard alone left a whole wall of
  // deck planks directly ahead of the bird.
  const beam=c*uz+s*ux,keel=s*uz-c*ux
  return groups.map((group,i)=>{
    const {centre:[x,y,z],span,kind}=group
    const chip=kind==='chip',load=kind==='load'
    const left=chip?i%2?1:-1:x<0?-1:1
    const px=chip?e.x+.196*side():e.cx+size*(x*c+z*s)
    const pz=chip?e.z+.196*side():e.cz+size*(z*c-x*s)
    const py=chip?max(.115,min(e.y,e.deck))+.079*r():y*size
    const dist=Math.hypot(px-e.x,pz-e.z)
    const pressure=force*(1.07-.66*smooth(.12,length*.84,dist))
    const lead=pressure*(chip?1.3+9.6*r():load?2.86+4.27*r():1.74+3.85*r())
    const gap=pressure*left*(chip?1.89+7.5*r():load?1.34+3.87*r():1.59+2.24*r())
    const drive=pressure*(chip?side()*6.8:side()*1.38+z*size/length*2.71)+e.cruise
    const vx=fx*lead+gap*c+drive*s
    const vz=fz*lead-gap*s+drive*c
    let vy=(chip?1.2+8.1*r():load?2.62+4.19*r():1.44+4.21*r())*pressure+.45
    let fanX=0,fanZ=0
    if(!chip){
      const dx=px-e.x,dz=pz-e.z,across=uz*dx-ux*dz
      const width=.5*size*(abs(beam)*span[0]+abs(keel)*span[2])
      const side=(abs(across)<.056?beam*x+keel*z:across)<0?-1:1
      const depth=abs(dx*ux+dz*uz)
      const overlap=smooth(.934,.048,abs(across)-width)
      const thrust=e.force*overlap*smooth(4.71,1.61,depth)
      const spread=min(15.4,speed*0.566)*thrust*(.796+min(.517,width*.33))
      const impulse=side*max(0,spread-side*(vx*uz-vz*ux))*overlap
      fanX=uz*impulse;fanZ=-ux*impulse
      if(load&&py>e.y+.34)vy+=2.59*thrust
    }
    const spin=(chip?22:load?9:3.8)*pressure
    const radius=min(.291,max(.015,span[1]*size*.39))
    const water=(vy+sqrt(max(0,vy*vy+19.62*py)))/9.81
    return {x,y,z,px,py,pz,vx,vy,vz,fanX,fanZ,water,radius,size,heading:heading+(chip?side()*2.93:0),
      roll:spin*(.41*side()-.78*left),pitch:spin*side(),yaw:spin*side(),
      chip,air:chip?.987:load?.484:.316,seed:r()*6.28,life:chip?water+1.96+2.81*r():5.92+1.89*r()}
  })
}

export function piecePose(out,j,p,age){
  if(age>p.life){out[j+12]=-1;return}
  const t=max(0,age),air=min(p.water,t),wet=t-air
  const slide=travel(p.air,air)+exp(-p.air*air)*travel(3.31,wet)
  const down=air+travel(4.63,wet),settle=smooth(.02,.67,wet)
  const wave=p.seed+wet*5.135,level=settle*(.061*sin(wave))
  // Water drag arrests the split first. The old longitudinal carry
  // still sends the lighter splinters past the big pieces.
  const fan=travel(2.28,air)+exp(-2.28*air)*travel(5.08,wet)
  const px=p.px+p.vx*slide+(p.fanX||0)*fan+.064*wet*cos(p.seed)
  const pz=p.pz+p.vz*slide+(p.fanZ||0)*fan+.081*wet*sin(p.seed)
  const py=p.py+p.vy*air-4.905*air*air+level+settle*.206*p.radius
    -(.069+.381*p.radius)*sin(wet*13.04)*exp(-3.846*wet)-2.61*smooth(p.life-1.42,p.life,t)
  // Settle to the nearer face instead of snapping to upright at splash.
  const pitch=p.pitch*down,roll=p.roll*down
  const flat=a=>a-.5*settle*atan2(sin(2*a),cos(2*a))
  turn(out,j,p.heading+p.yaw*down,flat(pitch)+level,flat(roll)+.13*settle*cos(wave),p.size)
  out[j+3]=px-dot(out,j,p.x,p.y,p.z)
  out[j+7]=py-dot(out,j+4,p.x,p.y,p.z)
  out[j+11]=pz-dot(out,j+8,p.x,p.y,p.z)
  out[j+12]=1
}

// The live cargo simulation also makes the ripples and splash
// particles. Before a particular item releases, carry it on the
// capsizing deck whose pose was used to compute its launch.
export function releasedItem(out,j,item,hull,piece,e,time){
  if(!item){
    if(piece)piecePose(out,j,piece,time-e.at)
    else out[j+12]=-1
    return
  }
  if(time>=item.start){cargoPose(out,j,item,time);return}
  if(!hull||hull.id!==item.event){cargoPose(out,j,item,item.start);return}
  const wait=max(0,time-hull.at)
  const deck=readHull(hull,time)
  const heading=hull.heading+hull.spin*wait
  turn(out,j,heading,deck.pitch,deck.roll,item.size)
  out[j+3]=e.cx+hull.cruise*wait*sin(heading)
  out[j+7]=deck.heave*item.size
  out[j+11]=e.cz+hull.cruise*wait*cos(heading)
  out[j+12]=1
}

export function flotsam(scene){
  const fleet=scene.pack.brokenFleet||{},cache=new WeakMap()
  for(const {tag} of Object.values(fleet))scene.reserve(tag,5)
  let last=0
  return (s,camera)=>{
    const dt=max(0,min(.083,s.elapsed-last))
    last=s.elapsed
    if(!s.wrecks?.size||!scene.fragments)return
    const eye=camera.position
    let left=5
    for(const e of s.wrecks.values()){
      const age=s.elapsed-e.at
      if(age<0||age>7.84||(e.cx-eye.x)**2+(e.cz-eye.z)**2+eye.y**2>82**2)continue
      const mesh=fleet[e.model]
      if(!mesh)continue
      let bodies=cache.get(e)
      if(!bodies){bodies=launchPieces(e,mesh.groups);cache.set(e,bodies)}
      const h=scene.place(mesh.tag,e.cx,0,e.cz,e.heading,e.size,e.size,e.size,e.color,88,19,0,[e.craft,0,e.craft,0],3)
      const cargo=mesh.cargo
      const span=scene.fragments(h,2*(bodies.length+(cargo?.length||0)),21)
      if(!span)break
      let j=span.start*20
      for(const p of bodies){
        // An authored hull has its own broken mesh. The small
        // hand-split laths still fly out around the same puncture.
        if(e.rio&&!p.chip){
          span.values[j+12]=span.values[j+32]=-1
          j+=40
          continue
        }
        piecePose(span.values,j,p,age)
        piecePose(span.values,j+20,p,age-dt)
        j+=40
      }
      if(cargo?.length){
        let craft
        if(s.freight)for(const boat of s.freight)if(boat.id===e.craft){craft=boat;break}
        for(const slot of cargo){
          const item=craft?.cargo?.items[slot.item],parent=bodies[slot.parent]
          releasedItem(span.values,j,item,craft?.hull,parent,e,s.elapsed)
          releasedItem(span.values,j+20,item,craft?.hull,parent,e,s.elapsed-dt)
          j+=40
        }
      }
      if(!--left)break
    }
  }
}
