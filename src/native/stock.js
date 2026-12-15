// The same pottery, herbs, fibre and fruit sit on the quay and the
// rooftops. Keep a single local contact mesh per model. Instances in the
// city only need the transform and a reference to that shared surface.
import {stockParts} from './stock-parts.js'
import {STRIDE} from './materials.js'
import {cover} from './clearance.js'
const {cos,sin,min,max}=Math

function labels(form,layer){
  const [name,,n,,stream]=layer
  const data=atob(stream),ids=new Uint16Array(n)
  let i=0,base=0
  function read(){
    let v=0,shift=0,b
    do{b=data.charCodeAt(i++);v|=(b&127)<<shift;shift+=7}while(b>=128)
    return v
  }
  while(i<data.length){
    const id=read(),count=read()
    if(id>form.parts.length||!count||base+count>n)throw Error('Invalid object labels '+name)
    if(id)ids.fill(id,base,base+count)
    base+=count
  }
  if(base!==n)throw Error('Truncated object labels '+name)
  return ids
}

// Local coordinates and original faces are kept separately from the
// presentation vertices so UV seams do not count as impacts.
function contactMesh(form,m,v,e,ids){
  if(m.nv>65535)throw Error('Unexpected stock topology')
  const p=new Float32Array(m.nv*3),flex=new Float32Array(m.nv)
  for(let i=0;i<m.nv;i++){
    const k=(i+m.v)*STRIDE
    p[i*3]=v.getFloat32(k,true)
    p[i*3+1]=v.getFloat32(k+4,true)
    p[i*3+2]=v.getFloat32(k+8,true)
    flex[i]=max(0,v.getInt8(k+15)/127)
  }
  const counts=new Uint32Array(form.parts.length+1)
  for(const i of ids)if(i)counts[i]++
  let size=0
  const groups=form.groups.map(([kind,x,y,z,w,h,d,px,py,pz,length])=>({
    kind,x,y,z,w,h,d,parts:[],pivot:px===undefined?null:{x:px,y:py,z:pz,length}
  }))
  const parts=form.parts.map(([group,kind,x,y,z,w,h,d],id)=>{
    const start=size,end=size+=counts[id+1]*3
    const part={id,group,kind,x,y,z,w,h,d,start,end}
    groups[group].parts.push(part)
    counts[id+1]=start
    return part
  })
  const faces=new Uint16Array(size)
  for(let i=0;i<ids.length;i++)if(ids[i]){
    const k=m.e+i*3,j=counts[ids[i]]
    faces[j]=e[k];faces[j+1]=e[k+1];faces[j+2]=e[k+2]
    counts[ids[i]]+=3
  }
  // Locate each flower disk above its stem, using the original coloured
  // triangles. The part centre is halfway down the stalk. A gust at the
  // petals must not throw a plume out of the neck of the pot.
  const light=[]
  for(const part of parts){
    if(groups[part.group].pivot)continue
    if(part.kind==='flower'){
      const head={x:0,y:0,z:0,hue:0},root={x:0,y:0,z:0}
      let n=0,k=0
      for(let j=part.start;j<part.end;j++){
        const index=faces[j],offset=3*index
        const x=p[offset],y=p[offset+1],z=p[offset+2]
        if(y<part.y-.946*part.h){
          root.x+=x;root.y+=y;root.z+=z;k++
        }
        if(y<part.y+.709*part.h)continue
        const tint=(index+m.v)*STRIDE+24
        const r=v.getUint8(tint),g=v.getUint8(tint+1)
        if(g>r||!r)continue
        head.x+=x;head.y+=y;head.z+=z;head.hue+=(g/r)**2;n++
      }
      if(!n||!k)continue
      head.x/=n;head.y/=n;head.z/=n;head.hue/=n
      root.x/=k;root.y/=k;root.z/=k
      part.bloom=head;part.root=root
    }else if(part.kind!=='herb')continue
    light.push(part)
  }
  for(const g of groups)if(g.pivot){
    g.flex=0
    for(const q of g.parts)for(let i=q.start;i<q.end;i++)g.flex=max(g.flex,flex[faces[i]])
  }
  return {p,flex,faces,parts,groups,light,layers:form.layers.length}
}

// The untouched model still draws with the same vertex values. Where
// two neighbouring triangles have different trajectories they can no
// longer share a corner. Append that corner to the existing GPU stream.
// Only the fourth joint lane changes. The usual layer and dye survive.
export function stockGeometry(pack,vertices,indices,firstExtra=0){
  const view=new DataView(vertices.buffer,vertices.byteOffset,vertices.byteLength)
  const stock=pack.stock=Object.create(null)
  let size=0
  if(firstExtra)for(const [name,form] of Object.entries(stockParts))
    for(const [suffix,,,n] of form.layers)if(pack.models[name+suffix])size+=n
  const extra=new Uint8Array(size*STRIDE),patch=new DataView(extra.buffer)
  let used=0
  for(const [name,form] of Object.entries(stockParts)){
    for(const layer of form.layers){
      const [suffix,nv,n,added]=layer
      const m=pack.models[name+suffix]
      if(!m||!firstExtra&&suffix)continue
      if(m.nv!==nv||m.ne!==3*n)throw Error('Reindex goods for '+name+suffix)
      const ids=labels(form,layer)
      if(!suffix)stock[name]=contactMesh(form,m,view,indices,ids)
      if(!firstExtra)continue
      const base=new Uint16Array(nv),seams=new Map(),start=used
      for(let i=0;i<n;i++){
        const id=ids[i],code=id?id+(form.parts[id-1][0]<<9):0
        for(let j=m.e+i*3;j<m.e+i*3+3;j++){
          const k=indices[j],v=STRIDE*(m.v+k)
          if(!base[k]){
            base[k]=id+1
            if(id)view.setInt16(v+34,code,true)
          }else if(id+1!==base[k]){
            const key=k*512+id
            let index=seams.get(key)
            if(index===undefined){
              const d=STRIDE*used
              extra.set(vertices.subarray(v,v+STRIDE),d)
              patch.setInt16(d+34,code,true)
              index=firstExtra+used++-m.v
              seams.set(key,index)
            }
            indices[j]=index
          }
        }
      }
      if(used-start!==added)throw Error('Mesh seams changed for '+name+suffix)
    }
  }
  return extra
}

export function stockField(pack){
  const cells=cover()
  const sites=[]
  function add(label,id,x,y,z,yaw,w,h,d,radius){
    const form=pack.stock?.[label]
    if(!form)return
    const {layers,groups}=form
    const site={id,label,x,y,z,c:cos(yaw),s:sin(yaw),w,h,d,radius,layers,form}
    let x0=Infinity,z0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity,reach=0
    for(const q of groups){
      x0=min(x0,q.x-q.w);x1=max(x1,q.x+q.w)
      y0=min(y0,q.y-q.h);y1=max(y1,q.y+q.h)
      z0=min(z0,q.z-q.d);z1=max(z1,q.z+q.d)
      if(q.pivot)reach=max(reach,(q.pivot.length+.241)*h+.28)
    }
    const u=.5*w*(x0+x1),v=.5*d*(z0+z1)
    const b=cells.block(x+site.c*u+site.s*v,y+h*y0-reach,z-site.s*u+site.c*v,
      (x1-x0)*w+2*reach,(y1-y0)*h+2*reach,(z1-z0)*d+2*reach,yaw,'wares')
    b.site=site
    sites.push(site)
    return site
  }
  return {add,sites,query:cells.query}
}
