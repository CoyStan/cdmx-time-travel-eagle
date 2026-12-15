// Passive bend after the active shoulder and wrist reflex. Bind-space
// support points come from the two-weight feathers in sculpt.bin.gz.
// All views and the water shader consume the resulting joint palette.
import {balance} from './settle.js'
import {intersect,legRelief} from './clearance.js'
const {abs,max,min,exp}=Math

const mode=[]
for(let j=0;j<25;j++){
  const r=j>=18?1:min(1,j/14.86),u=1-r
  // Cubic basis with the root pinned. Differential bend of a primary
  // has a weaker spring than the shared arm.
  mode.push([3*r*u*u,3*r*r*u,r*r*r,j>=18?.35:0])
}
function node(j,k,t,x,y,z,base){
  function weight(i){return mode[j][i]*(1-t)+mode[k][i]*t}
  const a=weight(0),b=weight(1),c=weight(2),d=weight(3)
  const n=1/max(.088,a*a+b*b+c*c+d*d)
  return {j:16*(base+j),k:16*(base+k),t,w:1-t,x,y,z,a,b,c,d,n,id:9+3*(k-18),u:0,v:0,r:0}
}
// Only used for stand-alone dynamics tests without a loaded art pack.
function simple(sign){
  const list=[]
  for(let j=1;j<=13;j++){
    const x=(.058+.077*j)*sign
    for(const q of [[.009,j<6?-.159:-.248],[-.015,.028],[-.021,.33]])list.push([j,j,0,x,...q])
  }
  for(let j=0;j<7;j++)list.push([11,18+j,1,sign*(1.32-.024*(j-3)**2),.092-.018*j,-.189+.092*j])
  return list
}
function prepare(samples,k){
  const points=samples||simple(k?1:-1)
  const cloud=points.map(p=>node(...p,k?26:1))
  // Leading edge, arm and wrist before individual vanes. Further
  // iterations are seldom necessary except at an inside corner.
  cloud.sort((a,b)=>abs(a.x)-abs(b.x))
  return cloud
}
function deform(c,m,x,y,z){
  const j=c.j,k=c.k,t=c.t,w=c.w,u=c.x,v=c.y,r=c.z
  c.u=w*(m[j]*u+m[j+4]*v+m[j+8]*r+m[j+12])+t*(m[k]*u+m[k+4]*v+m[k+8]*r+m[k+12])-x
  c.v=w*(m[j+1]*u+m[j+5]*v+m[j+9]*r+m[j+13])+t*(m[k+1]*u+m[k+5]*v+m[k+9]*r+m[k+13])-y
  c.r=w*(m[j+2]*u+m[j+6]*v+m[j+10]*r+m[j+14])+t*(m[k+2]*u+m[k+6]*v+m[k+10]*r+m[k+14])-z
}
function move(k,d,j){
  return d.a*k[j]+d.b*k[j+3]+d.c*k[j+6]+(d.d?d.d*k[j+d.id]:0)
}
function impulse(k,d,j,x){
  const f=x*d.n
  k[j]+=d.a*f;k[j+3]+=d.b*f;k[j+6]+=d.c*f
  if(d.d)k[j+d.id]+=d.d*f
}
// Cloth, skin and feathers share the compression. The visible fan can
// keep yielding while the person starts to move. Limit only that part
// of the elastic motion, independent of rigid surfaces or water.
function press(bend,soft,d,nx,ny,nz,correction,limit){
  const scale=d.n*correction
  for(let k=0;k<(d.d?4:3);k++){
    const j=k===3?d.id:k*3
    const strength=scale*(k===0?d.a:k===1?d.b:k===2?d.c:d.d)
    if(!strength)continue
    const x=soft[j]+nx*strength,y=soft[j+1]+ny*strength,z=soft[j+2]+nz*strength
    const f=min(1,limit/Math.sqrt(1e-12+x*x+y*y+z*z))
    bend[j]+=x*f-soft[j];bend[j+1]+=y*f-soft[j+1];bend[j+2]+=z*f-soft[j+2]
    soft[j]=x*f;soft[j+1]=y*f;soft[j+2]=z*f
  }
}
function translate(m,n,knots){
  for(let j=1;j<25;j++){
    const [a,b,c,d]=mode[j],idx=9+3*(j-18)
    for(let i=0;i<3;i++){
      m[16*(n+j)+12+i]+=a*knots[i]+b*knots[i+3]+c*knots[i+6]+(d?d*knots[i+idx]:0)
    }
  }
}
export function compliance(){
  const terminal=balance(),soft=new Float32Array(30)
  const near=[],hit={},test={},knots=[new Float32Array(30),new Float32Array(30)]
  const tip=[{x:0,y:1,z:0},{x:0,y:1,z:0}]
  let samples,cloud
  function reset(){
    terminal.reset()
    for(const v of knots)v.fill(0)
    for(const v of tip)v.y=1
  }
  function apply(s,eagle,objects,dt){
    const m=eagle.palette
    if(!m)return
    const data=eagle.wingData?.contact
    if(!cloud||data!==samples){
      samples=data;cloud=[prepare(data?.[0],0),prepare(data?.[1],1)]
    }
    eagle.vanes=tip
    const {x,y,z}=s.p
    const rate=exp(-15.71*dt)
    near.length=0
    for(const o of objects){
      if(o.lo>y+1.52||o.hi<y-1.52||o.x0>x+1.53||o.x1<x-1.53||o.z0>z+1.53||o.z1<z-1.53)continue
      // A struck person follows their recovery pose. Projecting the
      // feathers out of the old solid cylinder after that step would
      // drive the primaries across the breast as the actor gives way.
      if(!o.yielding&&o.kind!=='leaves'&&o.kind!=='cloth')near.push(o)
    }
    let grazing=0
    for(let k=0;k<2;k++){
      const start=k?26:1,bend=knots[k],points=cloud[k],edge=tip[k]
      let weight=0
      edge.y=1.6
      for(let j=0;j<bend.length;j++)weight+=abs(bend[j]*=rate)
      if(!near.length&&y>1.56&&weight<.0001)continue
      if(near.length||y<=1.56){
        for(let i=0;i<points.length;i++)deform(points[i],m,x,y,z)
        soft.fill(0)
        for(let pass=0;pass<3;pass++){
          let solved=true
          for(let i=0;i<points.length;i++){
            const d=points[i]
            const b=d.v+move(bend,d,1)
            // Elastic reaction of the wetted plane. The distal vanes
            // can groove the surface, the forearm cannot.
            const clearance=.014-.028*min(1,abs(d.x)**3)
            // A rising wrist can still carry its primaries through
            // the crest for a few frames after the body emerges.
            if(!s.waterRun&&!s.entryPitch&&!(s.breach>.784)&&y+b<clearance-.0002){
              impulse(bend,d,1,clearance-y-b)
              solved=false
            }
            if(!near.length)continue
            const a=d.u+move(bend,d,0),c=d.r+move(bend,d,2)
            hit.at=1
            for(let l=0;l<near.length;l++){
              const o=near[l]
              test.at=hit.at
              if(intersect(test,o,x,y,z,a,b,c,.024-legRelief(o,y+b),.024)&&!test.interior){
                hit.at=test.at;hit.nx=test.nx;hit.ny=test.ny;hit.nz=test.nz
                hit.living=o.kind==='crowd'||o.kind==='paddler'
              }
            }
            if(hit.at>=1)continue
            const {nx,ny,nz}=hit
            const correction=max(.001,-(nx*a+ny*b+nz*c)*(1-hit.at)+.003)
            if(hit.living)press(bend,soft,d,nx,ny,nz,correction,dt*7.64)
            else{
              impulse(bend,d,0,nx*correction)
              impulse(bend,d,1,ny*correction)
              impulse(bend,d,2,nz*correction)
            }
            solved=false
          }
          if(solved)break
        }
      }
      translate(m,start,bend)
      if(y>1.56)continue
      // The trailing edge can reach the water before the leading primary.
      // Return these final posed points to the GPU wave contact pass.
      for(let i=0;i<points.length;i++){
        const d=points[i]
        const h=y+d.v+move(bend,d,1)
        if(h<edge.y){
          edge.y=h;edge.x=x+d.u+move(bend,d,0);edge.z=z+d.r+move(bend,d,2)
        }
      }
      grazing=max(grazing,min(1,(.019-edge.y)/.032))
    }
    terminal.settle(s,eagle,near,dt)
    s.wingDip+=(grazing*s.skim-s.wingDip)*(1-exp(-dt*29))
  }
  return {apply,reset}
}
