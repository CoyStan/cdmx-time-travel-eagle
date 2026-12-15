// Extend an existing object's final drawing range. The original scene
// stream and collision structures are untouched. Culling selects only one
// detail level per instance per view (including the planar reflection).
import {forestProfiles} from './monte.js'
import {farObjects} from './far-objects.js'
import {STRIDE} from './materials.js'
import {random} from './math.js'
export function fieldDistance(pack,firstV,firstE,source){
  const all=[]
  function extra(name,v,nv,data,far,wide,mask){
    const src=pack.models[name]
    const id=name+' · skyline'
    const model=pack.models[id]={v,nv,e:firstE+all.length,ne:data.length,behavior:src.behavior,
      min:src.min,max:src.max,material:src.material,cutout:mask,from:name,wide}
    all.push(...data)
    src.horizon={name:id,range:far,wide}
    return model
  }
  for(const [name,nv,ne,far,wide,code] of farObjects){
    const src=pack.models[name]
    if(!src||src.nv!==nv||src.ne!==ne)throw Error('Rebuild distance indices for '+name)
    if(!code){src.horizon={name,range:far,wide};continue}
    const bytes=Uint8Array.from(atob(code),q=>q.charCodeAt(0))
    const data=new Uint16Array(bytes.buffer)
    if(!data.length||data.length%3||data.some(i=>i>=nv))throw Error('Distance indices '+name)
    extra(name,src.v,nv,data,far,wide,src.cutout)
  }
  // Far plots need their actual row pattern even when a stalk is narrower
  // than a pixel. Fold the leaves into several little ridges per planting.
  // Use the cultivar, tint, turn, soil height and growth of the live crop.
  const crops=['Maize0','Squash0','Amaranth0']
  const rows=3,sides=5,count=rows*(sides+1)
  const v=new Uint8Array(crops.length*count*STRIDE)
  const f=new Float32Array(v.buffer),joints=new Int16Array(v.buffer)
  const {cos,sin,PI,sqrt,round}=Math
  const rng=random(291291)
  let used=0
  function point(x,y,z,nx,ny,nz,value,sun){
    const i=used++*STRIDE,k=i/4
    const length=Math.hypot(nx,ny,nz)
    f[k]=x;f[k+1]=y;f[k+2]=z
    v[i+12]=round(nx*127/length);v[i+13]=round(ny*127/length);v[i+14]=round(nz*127/length)
    f[k+4]=x;f[k+5]=z
    v[i+24]=round(127.5*sqrt(value*.88*sun))
    v[i+25]=round(127.5*sqrt(value))
    v[i+26]=round(127.5*sqrt(value*1.014))
    joints[i/2+15]=1
    v.fill(245,i+36,i+40)
  }
  for(const [n,name] of crops.entries()){
    const start=used,faces=[]
    const reach=[1.42,.361,1.133][n],base=[.337,.091,.248][n]
    for(let j=0;j<rows;j++){
      const top=used-start,z=(j-1)*.858
      const side=(j===1?1:-1)*.071
      const stain=.768+.388*rng()
      point(side,.86*reach+.133*reach*rng(),z,.274,.91,-.216,stain*1.154,n===2?1.468:1.056)
      const spin=rng()*2
      for(let k=0;k<sides;k++){
        const angle=k*2*PI/sides+spin
        const x=cos(angle),d=sin(angle)
        point(x*(.616+.118*rng()),base*(.66+1.3*rng()),z+d*.572,x,1.062,d,stain*(.283+.34*rng()),.932)
        faces.push(top,top+1+(k+1)%sides,top+1+k)
      }
    }
    extra(name,firstV+start,used-start,faces,1181,1,false)
  }
  const forests=forestProfiles(pack,source,firstV+used,firstE,all)
  const vertices=new Uint8Array(v.byteLength+forests.byteLength)
  vertices.set(v);vertices.set(forests,v.byteLength)
  return {vertices,indices:new Uint32Array(all)}
}
