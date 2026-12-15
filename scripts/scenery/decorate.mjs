// Reproducible compiler for the graphics-only additions. Run from Source
// with node scripts/scenery/decorate.mjs. Work from the sealed production
// scene: occupied clearances and layouts are inputs, never modified.
import {course} from '../flight-bench.mjs'
import {districtPack} from './district-pack.mjs'
import {homeKits} from './households.mjs'
import {colors} from './workshop.mjs'
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
const {PI,sin,cos,floor,round,min,max,abs,hypot,atan2}=Math
const pack=districtPack()
homeKits(pack)
const world=course({cast:true})
const {city,ground,stage}=world
const {values,bounds}=stage
const lookup=Object.keys(world.pack.models)
const decks=[],walls=[]
const useMap=new Map()
const key=(i,j)=>i+j*4096
function mark(x,y,z,w,h,d,yaw){
  const c=cos(yaw),s=sin(yaw)
  const width=.5*(abs(c)*w+abs(s)*d),depth=.5*(abs(c)*d+abs(s)*w)
  const rec={x0:x-width,x1:x+width,z0:z-depth,z1:z+depth,lo:y,hi:y+h}
  for(let i=floor(rec.x0/8);i<=floor(rec.x1/8);i++)
    for(let j=floor(rec.z0/8);j<=floor(rec.z1/8);j++){
      const at=key(i,j)
      if(!useMap.has(at))useMap.set(at,[])
      useMap.get(at).push(rec)
    }
}
function empty(x,y,z,w,h,d,yaw,margin=.077){
  const c=abs(cos(yaw)),s=abs(sin(yaw))
  const dx=(c*w+s*d)*.5+margin,dz=(s*w+c*d)*.5+margin
  const overlaps=o=>x+dx>o.x0&&x-dx<o.x1&&z+dz>o.z0&&z-dz<o.z1&&o.hi>=y+.023&&o.lo<=y+h
  for(let i=floor((x-dx)/8);i<=floor((x+dx)/8);i++)
    for(let j=floor((z-dz)/8);j<=floor((z+dz)/8);j++){
      const near=useMap.get(key(i,j))
      if(near&&near.some(overlaps))return false
    }
  return !ground.cover.query([],x,y+.043,z,max(dx,dz),.019,h).some(overlaps)
}
for(let i=0;i<stage.count;i++){
  const j=i*8,k=i*20
  const name=lookup[bounds[j+6]]
  if(!(bounds[j+7]&1)||bounds[j+4]!==0)continue
  let x=values[k+3],y=values[k+7],z=values[k+11]
  if(y<1.46)continue
  const mode=values[k+15]
  const w=hypot(values[k],values[k+8]),h=values[k+5],d=hypot(values[k+2],values[k+10])
  const yaw=atan2(-values[k+8],values[k])
  if(mode===126||mode===127){
    if(name==='box'&&y>4&&h<.085&&min(w,d)>1.834)decks.push({x,y:y+h,z,w,d,yaw})
  }else if(name.startsWith('yard_coping')&&y>4&&d<.263&&w>2.831){
    walls.push({x,y:y+h,z,w,h,d,yaw})
  }else if(/^trade_mat|^terrace_lot|^terrace_mat|^yard_tub|^yard_rug|^terrace_print|^terrace_air/.test(name)){
    const m=world.pack.models[name]
    mark(x,y,z,(m.max[0]-m.min[0])*w,max(.19,(m.max[1]-m.min[1])*h),(m.max[2]-m.min[2])*d,yaw)
  }
}
for(const [x,y,z] of city.standing)mark(x,y,z,.826,1.872,.826,0)
const {r,pick,chance}=colors(44391213)
const colour=()=>pick([0xf2e7d4,0xfffbed,0xfce2c0,0xf7dfbb,0xfff6e3,0xd6c7be])
let rooms=0,working=0
for(const q of decks){
  const {x,y,z,w,d,yaw}=q
  const c=cos(yaw),s=sin(yaw)
  const count=min(4,floor(.87+w*d/43+r(.1,.99)))
  if(chance(.168))continue
  let added=0
  for(let t=0;t<19&&added<count;t++){
    const bed=t<8?chance(.651):chance(.197)
    const tName=(bed?'bed':'herb')+pick([0,1])
    const size=bed?r(.784,1.196):r(.766,1.119)
    const across=chance(.368)
    const angle=r(-.112,.112)+pick([0,PI])+(across?PI*.5:0)
    const a=(bed?2.34:1.941)*size,b=(bed?1.461:.863)*size
    const dx=.5*(abs(cos(angle))*a+abs(sin(angle))*b)+.139
    const dz=.5*(abs(sin(angle))*a+abs(cos(angle))*b)+.139
    if(w<2*dx||d<2*dz)continue
    const u=(w*.5-dx)*r(-1,1)
    const v=(d*.5-dz)*(chance(bed?.213:.778)?pick([-1,1]):r(-1,1))
    const px=x+c*u+s*v,pz=z-s*u+c*v
    const height=bed?.292:.513
    if(!empty(px,y,pz,a,height,b,yaw+angle))continue
    const scale=bed?r(.855,1.033):r(.617,.862)
    pack.place(tName,px,y+.004,pz,yaw+angle,size,scale,size,colour())
    assert(abs(u)+dx<=w*.5+.001&&abs(v)+dz<=d*.5+.001)
    mark(px,y,pz,a,height,b,yaw+angle)
    added++
  }
  if(added)working+=added,rooms++
}
// Associate the long course with the supporting deck before orienting
// either tail of the cloth. Reject inward-facing and shared parapets.
const cloth=[0xb5442b,0xe1bf72,0x446a77,0xf9f5de,0xecd3b2,0xad3523,0x569292,0xf7ead1,0xb2723d,0xdd7e59]
let hanging=0
for(const wall of walls){
  const {x,y,z,h,d,w}=wall
  if(h<.281||!chance(.319))continue
  const near=decks.find(a=>abs((y-h)-a.y)<.166&&
    abs(x-a.x)<.5*(abs(cos(a.yaw))*a.w+abs(sin(a.yaw))*a.d)+.231&&
    abs(z-a.z)<.5*(abs(sin(a.yaw))*a.w+abs(cos(a.yaw))*a.d)+.231)
  if(!near)continue
  let yaw=wall.yaw
  if((x-near.x)*sin(yaw)+(z-near.z)*cos(yaw)<0)yaw+=PI
  const c=cos(yaw),s=sin(yaw)
  if((x-near.x)*s+(z-near.z)*c<.841)continue
  for(let t=0;t<6;t++){
    const k=pick([0,1,1,2]),a=(k===2?1.81:k===1?1.351:1.751)
    const size=min((w-.573)/a,r(.686,1.294))
    const span=a*size
    const u=.5*(w-.49-span)*r(-1,1)
    const px=x+c*u,pz=z-s*u
    const H=r(.776,1.251)
    if(!empty(px+.38*s,y-.76*H,pz+.38*c,span,.96*H,.367,yaw,.019))continue
    if(!empty(px-.363*s,y-.148,pz-.363*c,span,.31,.346,yaw,.011))continue
    pack.place('fold'+k,px,y+.008,pz,yaw,size,H,d/.217,pick(cloth))
    mark(px,y-1.18*H,pz,span,1.271*H,.933,yaw)
    hanging++
    break
  }
}
const filename='public/art/domestic.bin.gz'
const summary=pack.save(filename)
const sha256=createHash('sha256').update(readFileSync(filename)).digest('hex')
console.log(JSON.stringify({sha256,doors:city.elevations.length,deck:decks.length,walls:walls.length,
  islands:city.islands.length,standing:city.standing.length,rooms,working,hanging,...summary},null,1))
