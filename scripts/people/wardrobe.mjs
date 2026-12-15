import * as T from 'three'
import {MeshoptSimplifier as reduce} from 'meshoptimizer'
import {surf} from '../../src/native/materials.js'

await reduce.ready
const {abs,sin,cos,PI,max,min}=Math
const tau=2*PI
// A uint16 per influence, divided into 5 joint and 10 weight bits. The
// normal's fourth component selects natural colour or the garment dye.
function encode(ws){
  const list=(typeof ws==='number'?[[ws,1]]:ws).filter(([,q])=>q>0)
    .sort((a,b)=>b[1]-a[1]).slice(0,4)
  const total=list.reduce((n,[,w])=>n+w,0)
  let left=1023
  const out=[0,0,0,0]
  for(let k=0;k<list.length;k++){
    const [bone,w]=list[k]
    const amt=k===list.length-1?left:min(left,Math.round(w/total*1023))
    out[k]=bone*1024+amt
    left-=amt
  }
  return out
}
const color=c=>Array.isArray(c)?c:new T.Color(c).toArray()
const V=(...p)=>new T.Vector3(...p)
export class Workshop{
  p=[];indices=[];uv=[];colors=[];layer=[];joints=[];dye=[];seam=[]
  point(p,uv,c,layer,weights,dye=0){
    const i=this.p.length/3
    this.p.push(...p);this.uv.push(uv[0],uv[1]);this.colors.push(...color(c))
    this.layer.push(layer);this.joints.push(...encode(weights));this.dye.push(dye)
    return i
  }
  shape(g,layer,tint,joints,dye=0,trans=(u,v)=>[u,v],include=()=>true,record){
    const ids=new Map(),normal=new Map()
    for(const face of g.faces){
      if(!include(face))continue
      const indices=face.map(([i,k])=>{
        const key=i*1e6+k
        if(!ids.has(key)){
          const p=g.p[i].toArray(),st=g.uv[k]??[0,0]
          const value=typeof tint==='function'?tint(g.p[i]):tint
          const index=this.point(p,trans(...st),value,layer,typeof joints==='function'?joints(i,g.p[i]):joints,dye)
          if(record)record(index,i)
          ids.set(key,index)
          if(normal.has(i))this.seam.push([normal.get(i),index])
          else normal.set(i,index)
        }
        return ids.get(key)
      })
      for(let j=1;j<indices.length-1;j++)this.indices.push(indices[0],indices[j],indices[j+1])
    }
  }
  three(g,layer,tint,weights,dye=0){
    const off=this.p.length/3
    const {position:p,uv,color:c}=g.attributes
    for(let i=0;i<p.count;i++){
      const pt=V().fromBufferAttribute(p,i)
      this.point(pt.toArray(),[uv.getX(i),uv.getY(i)],c?[c.getX(i),c.getY(i),c.getZ(i)]:tint,g.attributes.layer?.getX(i)??layer,
        typeof weights==='function'?weights(pt):weights,dye)
    }
    for(const idx of g.index.array)this.indices.push(off+idx)
  }
  ball(x,y,z,w,h,d,c,bone,segments=8,dye=0,layer=0){
    const g=new T.SphereGeometry(1,segments,max(4,Math.floor(segments*.62)))
    g.scale(w,h,d);g.translate(x,y,z)
    this.three(g,layer,c,bone,dye)
  }
  strand(points,r,c,bone,steps=10,segments=6,dye=0,layer=0){
    const path=new T.CatmullRomCurve3(points.map(p=>V(...p)))
    this.three(new T.TubeGeometry(path,steps,r,segments,false),layer,c,bone,dye)
  }
  lock(points,r,c,bone,steps=36,radial=9){
    const path=new T.CatmullRomCurve3(points.map(p=>V(...p)))
    const guide=new T.TubeGeometry(path,steps,r,radial,false)
    const a=guide.attributes.position
    for(let i=0;i<=steps;i++){
      const s=i/steps,root=path.getPointAt(s)
      const taper=1.-.968*(max(0,(s-.889)*9.)**2)
      for(let j=0;j<=radial;j++){
        const idx=i*(radial+1)+j
        const p=V().fromBufferAttribute(a,idx).sub(root).multiplyScalar(taper*(1.+.062*sin(7*tau*s+3*tau*j/radial)))
        a.setXYZ(idx,...p.add(root).toArray())
      }
    }
    this.three(guide,surf.tress,c,bone)
    const offset=this.p.length/3-a.count
    for(let i=0;i<=steps;i++){
      const k=offset+i*(radial+1)
      this.seam.push([k,k+radial])
    }
  }
  cloth(cols,rows,sample,repeat=1,seam=true,layer=surf.loom){
    let first=this.p.length/3
    for(let i=0;i<=rows;i++){
      for(let j=0;j<=cols;j++){
        const t=i/rows,u=j/cols
        const [p,c,w,dye=0,tex]=sample(u,t)
        const band=layer===surf.brocade&&first>=0&&this.lower?8:0
        const id=this.point(p,tex??[u*repeat+band,t],c,layer,w,dye)
        if(j&&i)this.indices.push(id-cols-2,id-cols-1,id,id-cols-2,id,id-1)
        if(j===cols&&seam)this.seam.push([id-j,id])
      }
    }
    return first
  }
  finish(){
    if(this.trimOrphans){
      const lookup=new Int32Array(this.p.length/3).fill(-1)
      for(const v of this.indices)lookup[v]=1
      let top=0
      const channels=[[this.p,3],[this.uv,2],[this.colors,3],[this.layer,1],[this.joints,4],[this.dye,1]]
      for(let i=0;i<lookup.length;i++){
        if(lookup[i]===-1)continue
        if(i!==top)for(const [data,n] of channels)for(let k=0;k<n;k++)data[top*n+k]=data[i*n+k]
        lookup[i]=top++
      }
      for(const [data,n] of channels)data.length=top*n
      for(let i=0;i<this.indices.length;i++)this.indices[i]=lookup[this.indices[i]]
      this.seam=this.seam.map(([a,b])=>[lookup[a],lookup[b]]).filter(([a,b])=>a>=0&&b>=0)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setIndex(this.indices);g.computeVertexNormals()
    const a=g.attributes.normal
    for(const [i,j] of this.seam){
      const avg=V().fromBufferAttribute(a,i).add(V().fromBufferAttribute(a,j)).normalize()
      a.setXYZ(i,...avg.toArray());a.setXYZ(j,...avg.toArray())
    }
    for(const [label,arr,n] of [['color',this.colors,3],['uv',this.uv,2],['dye',this.dye,1],['influences',this.joints,4],['layer',this.layer,1]]){
      g.setAttribute(label,new T.Float32BufferAttribute(arr,n))
    }
    if(this.drapes)g.userData.drapes=this.drapes
    return g
  }
}
// Preserve UV and normal seams on camera-near reductions. Distant silhouettes
// shed interior mesh boundaries for a tighter triangle budget.
export function simplify(g,triangles,sloppy=false){
  const pos=g.attributes.position.array
  // The combed cap holds at a distance. Remove fine translucent strips
  // before simplification so the tangent charts cannot collapse into the
  // skin or create streaks across a moving face.
  const layer=g.attributes.layer.array
  const uv=g.attributes.uv.array
  const ind=Uint32Array.from(g.index.array).filter(i=>layer[i]!==surf.hair&&(layer[i]!==surf.tress||uv[2*i]>=0))
  if(ind.length%3)throw Error('Partial primitive in the costume reduction')
  const n=g.attributes.normal.array
  const [indices]=sloppy?reduce.simplifySloppy(ind,pos,3,null,triangles*3,.35):
    reduce.simplifyWithAttributes(ind,pos,3,n,3,[.017,.017,.017],null,triangles*3,.114,['Permissive'])
  const geo=new T.BufferGeometry()
  const map=new Map()
  geo.setIndex(Array.from(indices,k=>{
    if(!map.has(k))map.set(k,map.size)
    return map.get(k)
  }))
  for(const [name,source] of Object.entries(g.attributes)){
    const size=source.itemSize
    const values=new Float32Array(map.size*size)
    for(const [old,k] of map)for(let j=0;j<size;j++)values[k*size+j]=source.array[old*size+j]
    geo.setAttribute(name,new T.BufferAttribute(values,size))
  }
  return geo
}
