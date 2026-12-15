// Emit into the same 12-float air stream as spray. A grazing primary
// frees the outer leaves. Only a hard catch dislodges a fine twig.
// A local random sequence preserves the fan when seeking a replay.
import {random} from './math.js'
const {min,max,round,sin,cos}=Math

// A stem bends once. Individual florets leave its head a fraction later
// from different sides, with the tint of the disk that shed them.
export function shedPetals(buffer,first,slots,offset,e,at){
  const r=random(e.seed)
  let n=0
  for(const head of e.heads){
    for(let i=0;i<head.count&&n<slots;i++){
      const angle=6.2831853*r(),x=sin(angle),z=cos(angle)
      const force=.41+.59*head.force
      const radius=.017+.028*r(),speed=force*(1.731+2.74*r())
      const carry=(.126+.217*r())*force
      let j=first+((offset+n++)%slots)*12
      buffer[j++]=head.x+radius*x
      buffer[j++]=head.y+.019*r()
      buffer[j++]=head.z+radius*z
      buffer[j++]=at+head.at-e.at+.024*r()
      buffer[j++]=carry*e.vx+x*speed
      buffer[j++]=force*(1.774+4.85*r())
      buffer[j++]=carry*e.vz+z*speed
      buffer[j++]=.791+.613*r()
      buffer[j++]=.017+.021*r()
      buffer[j++]=.88+.12*r()
      buffer[j++]=min(.996,max(0,(head.hue-.063)*1.77+.167*(r()-.5)))
      buffer[j]=10
    }
  }
  return n
}

// Air trapped in the feathers comes free against wet stone or wood.
// Eject along the face. The bubble pass applies drag and buoyancy.
function aerate(buffer,first,slots,offset,e,at){
  const {nx,ny,nz,closing}=e
  const tx=e.vx+nx*closing,ty=e.vy+ny*closing,tz=e.vz+nz*closing
  const strength=min(1,e.force)*(e.kind==='wing'?.46:1)
  const n=min(slots,round(5+61*strength))
  const r=random(e.id*4273+16173)
  for(let i=0;i<n;i++){
    const j=first+((offset+i)%slots)*12
    const delay=i?.081*r()**2:0
    const inset=.041+r()*.238
    const a=r()*6.283185,d=(.89+4.4*strength)*r()
    const x=d*cos(a),z=d*sin(a),y=d*(1.38*r()-.42)
    const outward=.74+strength*(1.2+3.63*r())-(x*nx+y*ny+z*nz)
    const drift=.09+.421*r()
    buffer[j]=e.x+nx*inset+tx*delay*.287
    buffer[j+1]=e.y+ny*inset+ty*delay*.287
    buffer[j+2]=e.z+nz*inset+tz*delay*.287
    buffer[j+3]=at+delay
    buffer[j+4]=x+nx*outward+tx*drift
    buffer[j+5]=y+ny*outward+ty*drift
    buffer[j+6]=z+nz*outward+tz*drift
    buffer[j+7]=.384+.623*r()
    buffer[j+8]=.003+(.011+.025*strength)*r()**2
    buffer[j+9]=.35+.567*r()
    buffer[j+10]=r()
    buffer[j+11]=7
  }
  return n
}

// A grazing vane lifts fine dust. A hard contact also strips bark,
// loose straw or the lime finish on the wall. Seed by the collision,
// launch from the actual face and carry along the tangential velocity.
export function scuff(buffer,first,slots,offset,e,at){
  if(!e.fixed||e.closing<.68||!e.force)return 0
  if(e.submerged&&e.y<-.036)return aerate(buffer,first,slots,offset,e,at)
  if(e.y<.081)return 0
  const reed=e.surface==='reed'||e.surface==='shade'
  const wood=['trunk','post','trestle','rail','bridge'].includes(e.surface)
  if(!wood&&!reed&&e.surface!=='wall')return 0
  const wing=e.kind==='wing'
  const load=min(1,e.force*(wing?.49:1))
  const chip=reed?8:wood?5:9
  const pieces=round((reed?13:wood?6:9)*max(0,load-(reed?.046:.245)))
  const n=pieces+(e.ny<-.45?0:round((wood?.7:1)*(1+load*4)))
  const r=random(203187+e.id*3617)
  const {nx,ny,nz}=e
  const tx=e.vx+nx*e.closing,ty=e.vy+ny*e.closing,tz=e.vz+nz*e.closing
  for(let i=0;i<n;i++){
    const k=first+((offset+i)%slots)*12,coarse=i<pieces
    const delay=i?.057*r()**2:0
    const inset=.013+.023*r()
    const drift=.032+.18*r()
    const spread=(.81+2.73*r())*(.211+.789*load)
    const a=r()*6.283185
    const u=cos(a)*spread,v=sin(a)*spread,w=(r()-.16)*spread
    const outward=.19+load*(.758+2.43*r())-(nx*u+ny*w+nz*v)
    buffer[k]=e.x+nx*inset+tx*delay*.131
    buffer[k+1]=e.y+ny*inset+ty*delay*.131
    buffer[k+2]=e.z+nz*inset+tz*delay*.131
    buffer[k+3]=at+delay
    buffer[k+4]=u+nx*outward+tx*drift
    buffer[k+5]=w+ny*outward+ty*drift
    buffer[k+6]=v+nz*outward+tz*drift
    buffer[k+7]=coarse?.28+.44*r():.24+.355*r()
    buffer[k+8]=coarse?(reed?.038+.083*r():wood?.019+.053*r():.008+.021*r()):.043+.093*r()
    buffer[k+9]=coarse?.973:.093+(.104+.183*r())*load
    buffer[k+10]=r()
    buffer[k+11]=coarse?chip:6
  }
  return n
}

// A dish flicks up fine earth on a dry landing. In open water its
// lip throws a wider crown than a single cob. Keep the seed and time
// on the impact so a backwards replay has the same spray.
export function scatterDust(buffer,first,slots,offset,e,at){
  const r=random(717781+e.id*1307+e.actor*43)
  const wet=e.kind==='plop',small=e.material==='cob'
  const speed=max(.21,min(1.19,-e.vy*.158))
  const n=wet?round((small?13:34)*speed):3
  for(let i=0;i<n;i++){
    const j=first+((offset+i)%slots)*12
    const a=(i+r())*6.283185/n
    const u=cos(a),v=sin(a),radius=(small?.013:.057)+.026*r()
    const push=(.281+.896*r())*speed,up=(.589+(wet?2.16:.344)*r())*speed
    buffer[j]=e.x+radius*u
    buffer[j+1]=e.y+(wet?.008:.026)
    buffer[j+2]=e.z+radius*v
    buffer[j+3]=at+.026*r()
    buffer[j+4]=.218*e.vx+push*u
    buffer[j+5]=up
    buffer[j+6]=.218*e.vz+push*v
    buffer[j+7]=wet?.204*up:.473+.246*r()
    buffer[j+8]=wet?.0026+.0074*r():.054+.055*r()
    buffer[j+9]=wet?.426+.49*r():speed*(.092+.127*r())
    buffer[j+10]=r()
    buffer[j+11]=wet?0:6
  }
  return n
}

export function shedLeaves(buffer,first,slots,offset,e,at){
  const r=random(30541+e.id*2371)
  const wood=e.kind==='branch'
  const load=min(1,max(0,e.force??(.62+.32*e.depth)))
  const n=wood?round(5+16*load):round(2+6*load+4*e.depth)
  const chips=wood&&load>.65?(load>.87?2:1):0
  const speed=.4+.6*load
  const nx=e.nx??0,ny=e.ny??0,nz=e.nz??0
  for(let j=0;j<n;j++){
    const k=first+((offset+j)%slots)*12,twig=j<chips
    const radius=j===0?.006:(.046+.166*r())*speed
    const push=(.24+.97*r())*speed
    const drift=(.064+.287*r())*speed
    const arc=6.283185*r(),energy=(.57+2.27*r())*speed
    const u=cos(arc),v=sin(arc)
    buffer[k]=e.x+radius*u
    buffer[k+1]=e.y+radius*(r()-.5)
    buffer[k+2]=e.z+radius*v
    buffer[k+3]=at+(j?.086*r()**1.65:0)
    buffer[k+4]=e.vx*drift+u*energy-nx*push
    buffer[k+5]=e.vy*drift+(3.46*r()-.58)*speed-ny*push
    buffer[k+6]=e.vz*drift+v*energy-nz*push
    buffer[k+7]=twig?.64+.37*r():1.24+.68*r()
    buffer[k+8]=twig?.037+.043*r():.026+.068*r()**1.43
    buffer[k+9]=.97
    buffer[k+10]=r()
    buffer[k+11]=twig?5:4
  }
  return n
}
