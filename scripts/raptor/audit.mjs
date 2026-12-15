// Offline check against the packed vertices and exact two-joint skinning
// used by the colour/depth/mirror passes. Each vertex belongs to one bin.
// Conservatively transform each bin by both endpoints of its weight range
// before testing individual vertices against the shipped solid colliders.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {STRIDE} from '../../src/native/materials.js'
const {min,max,sqrt,abs}=Math
const cache=new Map()
function read(name){
  if(cache.has(name))return cache.get(name)
  const data=gunzipSync(readFileSync('public/art/sculpt.bin.gz'))
  const meta=JSON.parse(data.toString('utf8',4,4+data.readUInt32LE(0)))
  const {nv,v}=meta.models[name],base=((data.readUInt32LE(0)+7)&~3)+v*STRIDE
  const list=new Map()
  for(let i=0,o=base;i<nv;i++,o+=STRIDE){
    let j=data.readInt16LE(o+28),k=data.readInt16LE(o+30),t=data.readInt16LE(o+32)/16384
    const x=data.readFloatLE(o),y=data.readFloatLE(o+4),z=data.readFloatLE(o+8)
    if(t===1||j===k){j=k;t=0}
    if(t===0)k=j
    const key=j*256+k
    let b=list.get(key)
    if(!b)list.set(key,b={j:j*16,k:k*16,l:[],t0:1,t1:0,x0:1e3,x1:-1e3,y0:1e3,y1:-1e3,z0:1e3,z1:-1e3})
    b.t0=min(t,b.t0);b.t1=max(t,b.t1)
    b.x0=min(x,b.x0);b.x1=max(x,b.x1);b.y0=min(y,b.y0);b.y1=max(y,b.y1);b.z0=min(z,b.z0);b.z1=max(z,b.z1)
    b.l.push(x,y,z,t,i)
  }
  const batch=[]
  for(const b of list.values()){
    const h={j:b.j,k:b.k,l:Float32Array.from(b.l),a:b.t0,b:b.t1}
    for(const c of ['x','y','z']){
      h[c]=(b[c+'0']+b[c+'1'])*.5
      h[c+'r']=(b[c+'1']-b[c+'0'])*.5
    }
    batch.push(h)
  }
  cache.set(name,batch)
  return batch
}
export function inspectBird(parts=['wings']){
  const models=parts.map(name=>[name,read(name)])
  const candidates=[],region=[]
  const areas={}
  let worst=0,low=100,count=0,touch=0,dip=0,frameHit,frameLow,samples=0
  const corner=new Float64Array(6)
  function check(m,p,objects,time){
    candidates.length=0
    for(const o of objects){
      if(o.hi<p.y-1.6||o.lo>p.y+1.6||o.x0>p.x+1.6||o.x1<p.x-1.6||o.z0>p.z+1.6||o.z1<p.z-1.6)continue
      if(!['paddler','crowd','cloth','leaves'].includes(o.kind))candidates.push(o)
    }
    let water=false,hit=''
    if(!candidates.length&&p.y>1.6)return [hit,water]
    for(const [name,bins] of models){
      const wet=name==='wings'&&p.y<1.6
      if(!wet&&!candidates.length)continue
      for(const b of bins){
        const {j,k,x,y,z,xr,yr,zr,l}=b
        for(let axis=0;axis<3;axis++){
          const n=j+axis,q=k+axis
          const a=x*m[n]+y*m[n+4]+z*m[n+8]+m[n+12]
          const c=x*m[q]+y*m[q+4]+z*m[q+8]+m[q+12]
          const ex=xr*abs(m[n])+yr*abs(m[n+4])+zr*abs(m[n+8])
          const ey=xr*abs(m[q])+yr*abs(m[q+4])+zr*abs(m[q+8])
          const u=c-a,d=ey-ex
          corner[axis]=a-ex+min((u-d)*b.a,(u-d)*b.b)
          corner[axis+3]=a+ex+max((u+d)*b.a,(u+d)*b.b)
        }
        region.length=0
        for(const o of candidates){
          if(o.hi<corner[1]||o.lo>corner[4]||o.x0>corner[3]||o.x1<corner[0]||o.z0>corner[5]||o.z1<corner[2])continue
          region.push(o)
        }
        if(region.length===0&&(!wet||corner[1]>max(low,0)))continue
        for(let n=0;n<l.length;n+=5){
          const X=l[n],Y=l[n+1],Z=l[n+2],t=l[n+3],w=1-t
          const h=(m[j+1]*X+m[j+5]*Y+m[j+9]*Z+m[j+13])*w+(m[k+1]*X+m[k+5]*Y+m[k+9]*Z+m[k+13])*t
          samples++
          if(wet){
            if(h<low){
              low=h;frameLow={name,time,vertex:l[n+4],j:j/16,k:k/16,t,point:[X,Y,Z]}
            }
            if(h<-.023)water=true
          }
          if(region.length===0)continue
          const px=(m[j]*X+m[j+4]*Y+m[j+8]*Z+m[j+12])*w+(m[k]*X+m[k+4]*Y+m[k+8]*Z+m[k+12])*t
          const pz=(m[j+2]*X+m[j+6]*Y+m[j+10]*Z+m[j+14])*w+(m[k+2]*X+m[k+6]*Y+m[k+10]*Z+m[k+14])*t
          for(const o of region){
            if(h<o.lo||h>o.hi)continue
            const a=px-o.x,c=pz-o.z,u=abs(a*o.c-c*o.s),v=abs(a*o.s+c*o.c)
            let gap=o.round?min(o.w,o.d)*(1-sqrt((u/o.w)**2+(v/o.d)**2)):
              min(o.w-u-(h-o.lo)*(o.leanX||0),o.d-v-(h-o.lo)*(o.leanZ||0))
            gap=min(gap,h-o.lo,o.hi-h)
            if(gap<=0)continue
            count++
            const sector=areas[name]??={frames:0,depth:0,contacts:{}}
            if(sector.last!==time){
              sector.frames++;sector.last=time
              sector.contacts[o.kind]=(sector.contacts[o.kind]||0)+1
            }
            if(gap>sector.depth){sector.depth=gap;sector.at=time;sector.kind=o.kind;sector.bones=[j/16,k/16];sector.pos=[X,Y,Z];sector.surface=[o.lo,o.hi] }
            hit=o.kind
            if(gap>worst){
              worst=gap;frameHit={name,time,vertex:l[n+4],kind:o.kind,point:[X,Y,Z],j:j/16,k:k/16,t,at:[px,h,pz]}
            }
          }
        }
      }
    }
    if(hit)touch++
    if(water)dip++
    return [hit,water]
  }
  function result(){
    return {touch,dip,count,samples,worst,areas,frameHit,low:low>10?undefined:low,frameLow}
  }
  return {check,result}
}
