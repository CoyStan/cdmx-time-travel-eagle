// Cut a second, *unposed* copy of the actual craft. No hull vertices
// move in the normal game. The cuts add coincident vertices on each
// side of every seam, so a long panel cannot stretch across two pieces.
// The joint and current/previous transform layout are the same as cargo.
import {cleave,sapwood} from './split-wood.js'
import {STRIDE} from './materials.js'
const {min,max,round,abs,sin,cos,hypot}=Math
const plane=(v,p)=>v[0]*p[0]+v[1]*p[1]+v[2]*p[2]-p[3]
const point=(a,b,w)=>a.map((x,i)=>i===13?x:x+(b[i]-x)*w)
function split(poly,p,emit){
  let above=false,lo=[],hi=[],a=poly.at(-1),u=plane(a,p)
  for(const b of poly){
    const v=plane(b,p)
    if(u<0&&v>0||u>0&&v<0){
      const q=point(a,b,u/(u-v))
      lo.push(q);hi.push(q)
    }
    if(v<=0)lo.push(b)
    if(v>=0)hi.push(b)
    if(v>0)above=true
    a=b;u=v
  }
  if(lo.length>=3)emit(lo,0)
  if(hi.length>=3&&above)emit(hi,1)
}
function bounds(){
  return {min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]}
}
function include(b,v){
  for(let i=0;i<3;i++){b.min[i]=min(b.min[i],v[i]);b.max[i]=max(b.max[i],v[i])}
}
function unpack(raw,i){
  const k=i*STRIDE
  return [raw.getFloat32(k,true),raw.getFloat32(k+4,true),raw.getFloat32(k+8,true),
    raw.getInt8(k+12),raw.getInt8(k+13),raw.getInt8(k+14),raw.getInt8(k+15),
    raw.getFloat32(k+16,true),raw.getFloat32(k+20,true),
    raw.getUint8(k+24),raw.getUint8(k+25),raw.getUint8(k+26),raw.getInt16(k+28,true),
    raw.getUint8(k+27),raw.getUint8(k+36),raw.getUint8(k+37),raw.getUint8(k+38),raw.getUint8(k+39),raw.getInt16(k+30,true)]
}
export function fractureMesh(pack,streams,v0,e0){
  const port=pack.models['E/launch/0-1']!=null
  const lookup=pack.brokenFleet={}
  let vertices=new Uint8Array(65536*STRIDE),raw=new DataView(vertices.buffer)
  const indices=[]
  let count=0
  function write(a,part){
    if(count*STRIDE>=vertices.length){
      const next=new Uint8Array(vertices.length*2)
      next.set(vertices);vertices=next;raw=new DataView(vertices.buffer)
    }
    const i=count++*STRIDE
    for(let j=0;j<3;j++)raw.setFloat32(i+4*j,a[j],true)
    const normal=127/max(1,hypot(a[3],a[4],a[5]))
    for(let j=0;j<3;j++)raw.setInt8(i+12+j,round(normal*a[j+3]))
    raw.setInt8(i+15,round(a[6]))
    raw.setFloat32(i+16,a[7],true);raw.setFloat32(i+20,a[8],true)
    for(let j=0;j<3;j++)vertices[i+24+j]=round(a[9+j])
    vertices[i+27]=a[13]
    raw.setInt16(i+30,part+1,true)
    for(let j=0;j<4;j++)vertices[i+36+j]=round(a[14+j])
  }
  for(const [key,model] of Object.entries(pack.models)){
    if(!(port?/^E\/launch\/\d+-1$/:/^dugout\d1$/).test(key))continue
    const data=streams.find(q=>model.v>=q.v0&&model.v<q.v0+q.vertices.byteLength/STRIDE)
    if(!data)continue
    const view=new DataView(data.vertices.buffer,data.vertices.byteOffset,data.vertices.byteLength)
    const p0=model.v-data.v0,i0=model.e-data.e0
    const source=new Array(model.nv)
    const vertex=i=>source[i]??=unpack(view,p0+i)
    const tag='broken/'+key,start=count,first=indices.length,groups=[],tags=new Map(),box=bounds()
    const length=model.max[2]-model.min[2]
    const section=[-.32,-.108,.086,.277].map((q,i)=>[.19*cos(i*4.65),.12*sin(i*4.79),1,length*q])
    const chine=[1,.065,.017,-.033]
    const rail=port?.61:.417
    function draw(poly,slot){
      const first=count-start
      for(const a of poly)write(a,slot)
      for(let j=2;j<poly.length;j++)indices.push(first,first+j-1,first+j)
    }
    function mass(label,kind,points){
      let slot=tags.get(label)
      if(slot==null){slot=groups.length;tags.set(label,slot);groups.push({...bounds(),kind})}
      for(const a of points){include(groups[slot],a);include(box,a)}
      return slot
    }
    const seams=[...section,chine]
    const cargo=[],loads=new Map()
    let parcel=null
    function piece(poly,label,kind='wood'){
      const slot=mass(label,kind,poly)
      // Retain the original inertia box and slot even if some cargo
      // is driven by its own independent body. It must not be sawn
      // into fragments or appear twice on the submerged hull.
      if(parcel){
        if(parcel.parent<0)parcel.parent=slot
        return
      }
      draw(poly,slot)
      if(kind==='wood')sapwood(poly,seams,port,q=>draw(q,slot))
    }
    function slice(poly,i){
      const emit=(q,n)=>piece(q,'rib'+i+n)
      if(i===section.length)return split(poly,chine,emit)
      split(poly,section[i],(p,d)=>d?slice(p,i+1):split(p,chine,emit))
    }
    for(let j=i0;j<i0+model.ne;j+=3){
      const ids=data.indices
      const a=vertex(ids[j]),b=vertex(ids[j+1]),c=vertex(ids[j+2])
      if(a[12]===7||a[12]===8)continue // the separate moving paddle
      parcel=null
      const item=a[18]
      if(!port&&item>0&&item===b[18]&&item===c[18]){
        parcel=loads.get(item)
        if(!parcel){
          parcel={item:item-1,parent:-1,faces:[]}
          loads.set(item,parcel)
          cargo.push(parcel)
        }
        parcel.faces.push(a,b,c)
      }
      const z=(a[2]+b[2]+c[2])/3,x=(a[0]+b[0]+c[0])/3
      const avg=(a[1]+b[1]+c[1])/3
      if(avg>rail&&max(a[2],b[2],c[2])-min(a[2],b[2],c[2])<length*.13){
        const label='deck'+Math.floor(7*z/length+.5)+'/'+(x<0)
        piece([a,b,c],label,'load')
      }else slice([a,b,c],0)
    }
    // Hand-split laths with an uneven, freshly exposed end. A separate
    // rigid body per chip so they follow the hit, not the boat's yaw.
    for(let j=0;j<35;j++){
      const w=.007+.021*(.5+.5*cos(j*2.1)),d=(.046+.286*(.5+.5*sin(j*1.78))**2)
      const slot=mass('chip'+j,'chip',[[-w,-.26*w,-1.04*d],[w,1.31*w,d]])
      cleave(j,w,d,poly=>draw(poly,slot))
    }
    // Preserve each original triangle and tag, including a long stem
    // that passes through several of the fracture planes.
    for(let i=0;i<cargo.length;i++){
      const item=cargo[i],slot=groups.length+i
      for(const v of item.faces){
        indices.push(count-start)
        write(v,slot)
      }
      delete item.faces
    }
    if(count<=start)continue
    const m=pack.models[tag]={name:tag,behavior:3,v:v0+start,e:e0+first,nv:count-start,ne:indices.length-first,...box,
      passMask:19,material:0,cutout:model.cutout||false}
    lookup[key]={tag,cargo,groups:groups.map(q=>({kind:q.kind,centre:q.min.map((n,i)=>.5*(n+q.max[i])),
      span:q.min.map((n,i)=>q.max[i]-n)}))}
  }
  return {vertices:vertices.subarray(0,count*STRIDE),indices:Uint32Array.from(indices)}
}
