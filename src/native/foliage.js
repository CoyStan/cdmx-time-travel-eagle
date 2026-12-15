import {STRIDE,surf} from './materials.js'

// The scene packs the same strengths into o.motion.y for treeBend.
// Wood, mid branches, leaf sprays, fine cards and distant meshes.
export const crownStrength=[.31,.71,.83,.977,1.28,.19,.624,.346]
export function crownWind({x,z,wind},time){
  const phase=x*.197+z*.084-time*1.187
  return .471+.562*sin(phase)+.281*sin(1.73*phase+wind)
}

const {sin,cos,max,min,exp,sqrt}=Math
const unit=x=>min(1,max(0,x))

// The centre of the trunk stays planted. The longer the lever beyond
// it, the more the stem can bend. Fine shoots bend under a smaller load.
export function branchFreedom(x,z,strength,flex){
  const reach=unit((x*x+z*z-.0014)*19)
  const tip=reach*(2-reach)
  if(strength<.5)return .013+.342*tip
  const stem=.154+.361*tip
  return stem+(.963-stem)*flex
}

// Same wind, slipstream and spring displacement as rig.wgsl. A branch
// ring is narrow. Across a wide spray one edge may be in the wash
// while the other is clear. Average those points *after* deformation.
export function windPoint(out,point,o,drive,time,s,events,strength=crownStrength[0]){
  if(point.edges){
    let x=0,y=0,z=0
    for(const edge of point.edges){
      windPoint(out,edge,o,drive,time,s,events,strength)
      x+=out.x;y+=out.y;z+=out.z
    }
    const n=point.edges.length
    out.x=x/n;out.y=y/n;out.z=z/n
    return out
  }
  const {x,y,z,w,h,d,type,wind}=o.grove
  const [a,b,c,flex=0]=point
  const bough=.42*sin(1.83*time+wind+b*4.61+c)+.175*sin(3.1*time+3*a+7*b+5*c)
  const stem=(.0118*drive+.0071*bough)*unit(b)**2
  let i=stem,j=-.086*stem,k=.417*stem
  if(flex*strength>.0001){
    const ripple=sin(6.46*time+12*a+19*b+8*c+wind)+.44*cos(10.81*time+8*a+21*b+16*c)
    const stream=strength*flex*(.52+.48*flex)*(type===1||type===3?1.24:1)
    i+=stream*(.00161*ripple+.0028*bough)
    j+=stream*(.00247*drive+.0035*bough)
    k+=stream*(.0033*bough-.0009*ripple)
  }
  const X=x+o.c*w*a+o.s*d*c,Y=y+h*b,Z=z+o.c*d*c-o.s*w*a
  let u=X+o.c*w*i+o.s*d*k,v=Y+h*j,r=Z+o.c*d*k-o.s*w*i
  const freedom=flex*flex*strength
  if(freedom>.001){
    const l=X-s.p.x,m=Y-s.p.y,n=Z-s.p.z
    const f=freedom*unit(s.speed*.058)*max(0,1-(l*l+m*m+n*n)*.206)**2
    u+=f*l*.181;v+=f*(m*.137-.068);r+=f*n*.181
  }
  out.x=u;out.y=v;out.z=r
  for(let n=0;n<24&&events[n+7]>0;n+=8){
    const i=u-events[n],j=v-events[n+1],k=r-events[n+2]
    const r2=i*i+j*j+k*k
    if(r2>3.43)continue
    const age=time-events[n+3]-.046*sqrt(r2)
    if(age<=0)continue
    const f=.48+.52*flex,code=events[n+7]
    const power=(code>=2?unit((code-2)/17):code)*exp(-5.69*age)*max(0,1-.293*r2)**2
    const osc=branchFreedom(a,c,strength,flex)*power*(sin(age*24.3)*(.71+.48*f)+.27*f*sin(age*52.71))
    out.x+=osc*(events[n+4]+.54*i)
    out.y+=osc*(events[n+5]+.54*j)
    out.z+=osc*(events[n+6]+.54*k)
  }
  return out
}

// Each fine spray has a triangular stem with four rings, then two
// lateral shoots and a terminal fan. Keep a single bud for all 122
// vertices in the otherwise unused last word. Blades and twigs then
// converge onto their parent spray together.
// Run on the upload copy after contact strips have been extracted.
export function markBuds(pack,v){
  // 12 vertices on the main stem, 6 on each lateral axis,
  // then 14 blades with 7 vertices each. See scenery/leaflets.mjs.
  const stride=STRIDE,group=24+14*7
  const data=new DataView(v.buffer,v.byteOffset,v.byteLength)
  const word=x=>Math.max(0,Math.min(255,Math.round(255*x)))
  let written=0
  for(const type of [0,1,2,3,5]){
    const tips=pack.models['crown'+type+'4']
    if(!tips||tips.nv%group)continue
    for(let i=0;i<tips.nv;i+=group){
      const offset=(tips.v+i)*stride
      if(v[offset+27]!==surf.bark||v[offset+24*stride+27]!==surf.blade)continue
      // Row one is about a third of the way along the stem.
      const axis=lane=>data.getInt16(offset+3*stride+28+2*lane,true)/16384
      const x=word(.5+axis(0)*.625),y=word(.15625+axis(1)*.625),z=word(.5+axis(2)*.625)
      const phase=1+((i*37+type*4031)%253)
      const packed=(phase<<24)|(z<<16)|(y<<8)|x
      for(let j=0;j<group;j++)data.setUint32(offset+j*stride+36,packed,true)
      written++
    }
  }
  return written
}
