// Loose cargo stays in the model it came from. One tag in the unused
// second joint lane identifies each object, from the nearest flower to
// the low-detail basket seen in the lake. No geometry is duplicated.
import {turn,dot} from './pieces.js'
import {cargoParts} from './cargo-parts.js'
import {readHull} from './hulls.js'
import {random,smooth} from './math.js'
import {STRIDE} from './materials.js'
const {sin,cos,abs,min,max,exp,sqrt,PI}=Math
const bound=(x,a=0,b=1)=>max(a,min(b,x))

export function tagCargo(pack,vertices){
  const view=new DataView(vertices.buffer,vertices.byteOffset,vertices.byteLength)
  let tagged=0
  for(const [type,b] of cargoParts.entries()){
    for(const [lod,[n,encoded]] of b.layers.entries()){
      const name='dugout'+type+lod,m=pack.models[name]
      if(!m)continue
      if(m.nv!==n)throw Error('Reindex cargo for '+name)
      const code=atob(encoded)
      let index=0
      for(let i=0;i<code.length;){
        const id=code.charCodeAt(i++)
        let count=0,shift=0,v
        do{v=code.charCodeAt(i++);count|=(v&127)<<shift;shift+=7}while(v>=128)
        if(id>b.parts.length||!count||index+count>m.nv)throw Error('Part range in '+name)
        if(id){
          tagged+=count
          for(let j=0;j<count;j++)view.setInt16(STRIDE*(m.v+index+j)+30,id,true)
        }
        index+=count
      }
      if(index!==n)throw Error('Missing cargo in '+name)
    }
  }
  return tagged
}

export function clearCargo(s){
  if(s.freight)for(const b of s.freight)b.cargo=null
  s.freight=new Set()
  s.lostGoods=0
}

const drive=(drag,t)=>-Math.expm1(-drag*t)/drag
const group=new Set(['basket','jar','roll','bundle'])
const ceramics=new Set(['cup','jar'])

function release(b,q,part,rng){
  const [kind,x,y,z,w,h,d]=part
  const size=b.size||1,bulk=group.has(kind),sinks=ceramics.has(kind)
  const across=(x-q.u)**2+(z-q.v)**2*.42
  const direct=exp(-1.15*across)
  const force=.368+.632*q.force
  const wait=(q.flip?.047:.009)+(.053+.085*rng())*(1-direct)+(bulk?.083:0)+.04*rng()
  const deck=readHull(q,q.at+wait)
  const moving=(b.moving??1)*(1-(b.drift||0))
  const speed=(b.speed||0)*moving
  const heading=b.a+(b.spin||0)*moving*wait
  const a=sin(heading),c=cos(heading)
  const base=new Float64Array(12)
  turn(base,0,heading,deck.pitch,deck.roll,size)
  const px=b.x+speed*a*wait+dot(base,0,x,y,z)
  const py=deck.heave*size+dot(base,4,x,y,z)
  const pz=b.z+speed*c*wait+dot(base,8,x,y,z)
  const side=q.side
  const along=bound((q.vz*c+q.vx*a)*.14,-2.78,2.78)
  const light=kind==='chile'||kind==='flower'||kind==='reed'
  const drop=bulk?.682:light?1.16:1
  const radius=size*(kind==='flower'?.047:kind==='reed'?.028:kind==='bundle'?.29:kind==='roll'?.15:min(.33,(w+d+h)/3))
  const outward=side*(1.417+drop*(.531+1.941*rng())+.92*direct)*force
  const forward=(rng()-.5)*drop*3.16+(z-q.v)*.391+speed+along*(.53+.47*direct)
  const vx=c*outward+a*forward,vz=c*forward-a*outward
  const vy=force*(.583+drop*(.636+2.22*rng())+.73*direct)-.47*side*x
  const air=light?.73:bulk?.181:.35
  const water=bound((vy+sqrt(max(0,vy*vy+19.62*(py-.34*radius))))/9.81,.031,1.54)
  const travel=drive(air,water)
  const splashX=px+vx*travel,splashZ=pz+vz*travel
  const roll=-side*(1.92+4.83*drop*rng()),pitch=(rng()-.5)*(bulk?5.3:12.8)
  const spin=(rng()-.5)*drop*9.3
  const settle=kind==='flower'?side*PI*.5:kind==='basket'?side*.91:kind==='roll'?0:kind==='reed'?.055:undefined
  const life=sinks?3.62:7.71+3.93*rng()
  return {kind,event:q.id,x,y,z,px,py,pz,vx,vy,vz,heading,size,air,water,radius,splashX,splashZ,
    start:q.at+wait,heel:deck.roll,tilt:deck.pitch,pitch,spin,roll,settle,sinks,life,seed:rng()*6.283}
}

export function jettison(s,b,q){
  if(q.wing||b.cargo?.empty||(!q.flip&&q.roll<.47&&q.force<.717))return
  const layout=cargoParts[b.kind]
  if(!layout)return
  const rng=random(129007+137*b.id+q.id*1481)
  const before=b.cargo?.items||[]
  let lost=0,remaining=0,high=.353,until=0
  const items=layout.parts.map((part,i)=>{
    const [kind,x,y,z,,h]=part
    let item=before[i]
    if(!item){
      const fast=group.has(kind)
      const shake=q.force*(.812+.188*q.roll)
      const thrown=q.flip||q.roll>.74&&!fast||
        (kind!=='bundle'&&shake>(fast?.827:.47)+.152*rng()+.12*abs(z-q.v))
      if(!thrown){remaining++;high=max(high,y+h);return null}
      lost++
      item=release(b,q,part,rng)
    }
    until=max(until,item.start+item.life)
    return item
  })
  if(!lost)return
  const cargo=b.cargo={items,at:q.at,id:q.id,craft:b.id,remaining,high,until,empty:remaining===0}
  s.freight.add(b)
  s.lostGoods+=lost
  return {lost,cargo}
}

// Free flight until the first water contact, then rapid drag and
// different buoyancy for clay, stalks, woven fibre and floating fruit.
export function cargoPose(out,j,p,now){
  if(!p||now<p.start){out[j+12]=0;return}
  const t=now-p.start
  if(t>p.life){out[j+12]=-1;return}
  const {x,y,z,water,radius}=p
  const wet=max(0,t-water)
  const slide=drive(p.air,min(water,t))+exp(-p.air*water)*drive(4.816,wet)
  const bob=wet*5.52+p.seed
  const px=p.px+p.vx*slide+.054*wet*sin(p.seed)
  const pz=p.pz+p.vz*slide+.073*wet*cos(p.seed)
  const fall=min(t,water)
  const ride=radius*(p.kind==='basket'?.024:.34)
  let py=p.py+p.vy*fall-4.905*fall*fall
  if(wet>0){
    const level=smooth(0,.119,wet)
    const splash=(.048+.37*radius)*sin(12.36*wet)*exp(-4.7*wet)
    const sink=p.sinks?min(5.67,1.48*wet+.63*wet*wet):4.62*smooth(p.life-1.84,p.life,t)
    py+=(ride-py)*level-splash+.038*level*sin(bob)-sink
  }
  const spin=fall+drive(5.37,wet)
  const roll=p.heel+p.roll*spin,pitch=p.tilt+p.pitch*spin
  const settle=p.settle!==undefined?smooth(.033,.591,wet):0
  const angle=settle?roll+settle*Math.atan2(sin(p.settle-roll),cos(p.settle-roll)):roll
  turn(out,j,p.heading+p.spin*spin,pitch*(1-settle)+.064*sin(bob)*settle,angle+.09*settle*cos(bob),p.size)
  out[j+3]=px-dot(out,j,x,y,z)
  out[j+7]=py-dot(out,j+4,x,y,z)
  out[j+11]=pz-dot(out,j+8,x,y,z)
  out[j+12]=1
}

export function placeCargo(scene,b,hull,time,dt){
  const q=b.cargo
  if(!q||!scene.fragments)return
  if(q.empty&&time>q.until){scene.fragments(hull,0,0);return}
  const span=scene.fragments(hull,q.items.length*2,11)
  if(!span)return
  const {values,start}=span
  let j=start*20
  for(const p of q.items){
    cargoPose(values,j,p,time)
    cargoPose(values,j+20,p,time-max(0,min(dt,.086)))
    j+=40
  }
}

// A few of the largest, most recent splashes drive local water. Several
// dozen stems landing together should never starve paddle contacts.
export function cargoWaves(s,sources,dt){
  if(dt<=0||!s.freight?.size)return
  let n=0
  for(const b of s.freight){
    if(s.elapsed>b.cargo.until)continue
    for(const p of b.cargo.items){
      if(!p)continue
      const age=s.elapsed-p.start-p.water
      if(age<0||age>.199)continue
      const amplitude=(1-smooth(.039,.199,age))*(.203+8.37*p.radius)
      sources.push({kind:'cargo',x:p.splashX,z:p.splashZ,side:0,
        width:.117+.62*p.radius+.611*age,amplitude,foam:.107*amplitude})
      if(++n===5)return
    }
  }
}
