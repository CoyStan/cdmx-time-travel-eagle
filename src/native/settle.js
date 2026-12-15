// A second set of unilateral constraints handles the short appendages.
// Elastic response along the shafts lets the rectrices clear a coping or
// paving stone independently during a flare. The same deflections go to
// the mirror, all shadow cascades, and the historical pose used for AA.
import {intersect} from './clearance.js'

const {min,max,exp}=Math
const head=12
function sample([j,k,t,x,y,z]){
  const part=j===57?head:j>=58&&j<70?j-58:13+Number(j<57?j>=54:j>=78)
  const follow=joint=>joint===51||joint===54?.112:joint===52||joint===55?.643:1
  const span=part<head?max(0,(z-.156)/.48):part===head?1:follow(j)*(1-t)+follow(k)*t
  return {part,j:j*16,k:k*16,t,w:1-t,x,y,z,span,dx:0,dy:0,dz:0}
}
function initialize(o){
  return [o.tail.map(sample),o.head.map(sample),o.feet.map(sample)]
}
function place(d,m,p){
  const {j,k,t,w,x,y,z}=d
  d.dx=w*(x*m[j]+y*m[j+4]+z*m[j+8]+m[j+12])+t*(x*m[k]+y*m[k+4]+z*m[k+8]+m[k+12])-p.x
  d.dy=w*(x*m[j+1]+y*m[j+5]+z*m[j+9]+m[j+13])+t*(x*m[k+1]+y*m[k+5]+z*m[k+9]+m[k+13])-p.y
  d.dz=w*(x*m[j+2]+y*m[j+6]+z*m[j+10]+m[j+14])+t*(x*m[k+2]+y*m[k+6]+z*m[k+10]+m[k+14])-p.z
}
function shift(m,j,d,n,scale=1){
  for(let i=0;i<3;i++)m[16*j+12+i]+=d[n+i]*scale
}
function shaft(m,j,d,n){
  const k=16*j
  for(let i=0;i<3;i++){
    const h=d[n+i]/.48
    m[k+8+i]+=h
    m[k+12+i]-=.156*h
  }
}
export function balance(){
  const def=new Float32Array(45),test={},hit={},list=[]
  let pack,groups
  function reset(){def.fill(0)}
  function settle(s,eagle,objects,dt){
    const {p}=s,m=eagle.palette
    if(!eagle.wingData?.tail)return
    if(pack!==eagle.wingData){pack=eagle.wingData;groups=initialize(pack)}
    const release=exp(-16.83*dt)
    let room=1
    list.length=0
    for(const o of objects){
      // Avoid solving the beak against someone's loose garment. The
      // swept capsule handles body contact with moving people first.
      if(o.kind==='crowd'||o.kind==='paddler')continue
      const r=max(p.y-o.hi,o.lo-p.y,p.x-o.x1,o.x0-p.x,p.z-o.z1,o.z0-p.z)
      if(r>.82)continue
      room=min(room,r)
      list.push(o)
    }
    for(let i=0;i<45;i++)def[i]*=release
    for(let group=0;group<3;group++){
      if(!list.length||room>[.81,.517,.486][group])continue
      const candidates=groups[group]
      for(let i=0;i<candidates.length;i++)place(candidates[i],m,p)
      const margin=group===0?.022:group===1?.025:.00154
      for(let iteration=0;iteration<4;iteration++){
        let done=true
        for(let i=0;i<candidates.length;i++){
          const d=candidates[i],f=d.span,n=3*d.part
          if(f<.026)continue
          const a=d.dx+f*def[n],b=d.dy+f*def[n+1],c=d.dz+f*def[n+2]
          hit.at=1
          for(let l=0;l<list.length;l++){
            const o=list[l]
            // The outer tips of the thatch bound a wing or chest,
            // but a loaded foot can press down onto the tied straw.
            // Still stop each claw independently at the compact layer.
            const grip=group===2&&s.slide?.roof&&s.slide.solid===o&&o.kind==='reed'
            if(grip&&b+p.y>=s.slide.plane+margin)continue
            if(b+p.y>o.hi+margin&&p.y>o.hi+margin||b+p.y<o.lo-margin&&p.y<o.lo-margin)continue
            test.at=hit.at
            if(grip){
              if(b>=0)continue
              const t=(s.slide.plane+margin-p.y)/b
              if(t<0||t>=hit.at)continue
              hit.at=t;hit.nx=hit.nz=0;hit.ny=1
              continue
            }
            if(!intersect(test,o,p.x,p.y,p.z,a,b,c,margin,margin)||test.interior)continue
            hit.at=test.at;hit.nx=test.nx;hit.ny=test.ny;hit.nz=test.nz
          }
          if(hit.at>=1)continue
          const {nx,ny,nz}=hit
          const depth=max(0,-(nx*a+ny*b+nz*c)*(1-hit.at))+.00065
          const step=min(.387,depth/max(.16,f))
          def[n]+=nx*step;def[n+1]+=ny*step;def[n+2]+=nz*step
          done=false
        }
        if(done)break
      }
    }
    for(let i=0;i<12;i++)shaft(m,58+i,def,i*3)
    shift(m,57,def,head*3)
    for(let k=0;k<2;k++){
      const n=(13+k)*3,hip=51+k*3
      shift(m,hip,def,n,.112)
      shift(m,hip+1,def,n,.643)
      shift(m,hip+2,def,n)
      for(let j=70+k*8;j<78+k*8;j++)shift(m,j,def,n)
      const p=eagle.talons[k]
      p.x+=def[n];p.y+=def[n+1];p.z+=def[n+2]
    }
  }
  return {settle,reset}
}
