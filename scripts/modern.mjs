// @ts-check
// Usage: node scripts/modern.mjs /path/to/atlas-checkout
import fs from 'node:fs'
import {createInterface} from 'node:readline'
import {gzipSync} from 'node:zlib'
import {MeshoptDecoder as decoder, MeshoptEncoder as encoder} from 'meshoptimizer'
import earcut from 'three/src/extras/lib/earcut.js'
import {offset,project,scale,base} from '../src/rift/geo.js'
import {random} from '../src/native/math.js'
const root=process.argv[2],src=root+'/web/public/',dst='public/modern/'
await Promise.all([decoder.ready,encoder.ready])
const catalog=JSON.parse(fs.readFileSync(src+'models/index.json','utf8'))
const rnd=random(15192026),pick=a=>a[Math.floor(a.length*rnd())]
const heroes=[],excluded=new Set(),boxes=[],tiles=new Map(),stats={replacements:0,heights:{},roads:0,parks:0,trees:0,jacarandas:0}
const stride=16,vertices=Buffer.alloc(15_000_000*stride)
let nv=0,group
function batch(key,x,z,r=150){
  if(!tiles.has(key))tiles.set(key,{x,z,r,indices:[]})
  group=tiles.get(key)
}
function tile(x,z){
  const i=Math.floor(x/144),j=Math.floor(z/144)
  batch(i+','+j,144*i+72,144*j+72)
}
function vert(x,y,z,c,type=0){
  const k=nv*stride
  if(Math.max(Math.abs(x),Math.abs(z))>3200){type+=16;x/=2;z/=2}
  vertices.writeInt16LE(Math.round(x*10),k)
  vertices.writeInt16LE(Math.round(y*128),k+2)
  vertices.writeInt16LE(Math.round(z*10),k+4)
  vertices.writeInt16LE(type,k+6)
  vertices.writeUInt32BE((c*256+255)>>>0,k+8)
  return nv++
}
function quad(a,b,c,d){group.indices.push(a,b,c,a,c,d)}
function bounds(x,z,X,Z,h){boxes.push(Math.floor(x*10),Math.floor(z*10),Math.ceil(X*10),Math.ceil(Z*10),Math.ceil(h*128))}
function decode(file){
  const data=fs.readFileSync(src+'models/'+file)
  const end=20+data.readUInt32LE(12),g=JSON.parse(data.toString('utf8',20,end))
  function read(i,indices=false){
    const a=g.accessors[i],v=g.bufferViews[a.bufferView],m=v.extensions.EXT_meshopt_compression
    const bytes=new Uint8Array(v.byteLength)
    decoder.decodeGltfBuffer(bytes,m.count,m.byteStride,data.subarray(end+8+m.byteOffset,end+8+m.byteOffset+m.byteLength),m.mode,m.filter)
    const Type={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType]
    const raw=new Type(bytes.buffer),step=m.byteStride/Type.BYTES_PER_ELEMENT
    const size={SCALAR:1,VEC3:3,VEC4:4}[a.type],offset=(a.byteOffset||0)/Type.BYTES_PER_ELEMENT
    const out=new (indices?Uint32Array:Float32Array)(size*a.count)
    const limit=a.normalized?({5120:127,5121:255,5122:32767,5123:65535})[a.componentType]:1
    for(let j=0;j<a.count;j++)for(let k=0;k<size;k++){
      const value=raw[j*step+k+offset]
      out[j*size+k]=a.normalized?Math.max(-1,value/limit):value
    }
    return out
  }
  return g.meshes.flatMap(mesh=>mesh.primitives.map(prim=>{
    const a=prim.attributes
    return {pos:read(a.POSITION),col:read(a.COLOR_0),norm:read(a.NORMAL),panel:read(a._PANEL),
      idx:read(prim.indices,true),material:g.materials?.[prim.material??0]??null}
  }))
}
// Original glTF local axes and ranges keep narrow features even on rotated facades.
// Each 16-bit coordinate is relative to a local page, including on long terminals.
function oct(x,y,z){
  const s=Math.abs(x)+Math.abs(y)+Math.abs(z)||1
  x/=s;y/=s
  if(z<0)[x,y]=[(1-Math.abs(y))*Math.sign(x||1),(1-Math.abs(x))*Math.sign(y||1)]
  return [Math.round(127*x),Math.round(127*y)]
}
const byte=v=>Math.round(Math.min(1,Math.max(0,v))*255)
const duplicates=new Set(['edificio_tehuacan_roma','torre_chapultepec_uno_r509'])
const landmarks=catalog.filter(m=>m.kind==='landmark'&&!duplicates.has(m.id))
if(landmarks.length!==303||new Set(landmarks.map(m=>m.id)).size!==303)throw Error('Expected 303 unique landmarks')
// Refine the grid if a narrow triangle would collapse or reverse winding.
// Check the actual octahedral normals used in the shader.
function quantize({pos,norm,idx}){
  const q=new Int32Array(pos.length),normal=new Float64Array(pos.length),octets=[]
  for(let j=0;j<pos.length;j+=3){
    let [x,y]=oct(norm[j],norm[j+1],norm[j+2])
    octets.push(x,y)
    const z=127-Math.abs(x)-Math.abs(y)
    if(z<0){x+=Math.sign(x)*z;y+=Math.sign(y)*z}
    const length=Math.hypot(x,y,z)
    normal[j]=x/length;normal[j+1]=y/length;normal[j+2]=z/length
  }
  for(let units=256;units<=65536;units*=2){
    for(let j=0;j<pos.length;j++)q[j]=Math.round(pos[j]*units)
    let ok=true
    for(let j=0;j<idx.length;j+=3){
      const a=3*idx[j],b=3*idx[j+1],c=3*idx[j+2]
      const x=q[b]-q[a],y=q[b+1]-q[a+1],z=q[b+2]-q[a+2]
      const u=q[c]-q[a],v=q[c+1]-q[a+1],w=q[c+2]-q[a+2]
      const X=y*w-z*v,Y=z*u-x*w,Z=x*v-y*u
      if(!X&&!Y&&!Z){ok=false;break}
      const dot=X*(normal[a]+normal[b]+normal[c])+Y*(normal[a+1]+normal[b+1]+normal[c+1])+Z*(normal[a+2]+normal[b+2]+normal[c+2])
      if(dot<0){
        if(units<4096){ok=false;break}
        const tmp=idx[j+1];idx[j+1]=idx[j+2];idx[j+2]=tmp
      }
    }
    if(ok)return {q,units,octets}
  }
  throw Error('Collapsed landmark face')
}
let transforms=0
for(const m of landmarks){
  const {id}=m,[x,z]=project(...m.anchor),parts=decode(m.lod0.file)
  batch(id,x,z)
  const start=nv,pages=[],lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v)
  const [ex,ez]=offset(1,0,m.heading_deg),[sx,sz]=offset(0,1,m.heading_deg)
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity,h=0
  for(const part of parts){
    const {pos,col,norm,panel,idx,material}=part
    if(![pos,col,norm,panel].every(a=>a.every(Number.isFinite)))throw Error('Invalid attribute: '+id)
    const {q,units,octets}=quantize(part)
    const colorSize=col.length/panel.length,first=nv,lookup=new Map()
    const pbr=material?.pbrMetallicRoughness
    for(let j=0,i=0;j<pos.length;j+=3,i++){
      const u=(q[j]*ex+q[j+2]*sx)/units,v=(q[j]*ez+q[j+2]*sz)/units
      const y=q[j+1]/units*scale+base
      l=Math.min(l,x+u);r=Math.max(r,x+u);t=Math.min(t,z+v);b=Math.max(b,z+v);h=Math.max(h,y)
      const k=nv++*stride
      const px=q[j]>>16,py=q[j+1]>>16,pz=q[j+2]>>16
      const key=px+py*4096+pz*4096*4096
      if(!lookup.has(key)){
        const size=65536/units
        pages.push([px*size,py*size,pz*size,1/units,pbr?.metallicFactor??0,pbr?.roughnessFactor??.72])
        lookup.set(key,++transforms)
      }
      for(let a=0;a<3;a++){
        lo[a]=Math.min(lo[a],q[j+a]/units);hi[a]=Math.max(hi[a],q[j+a]/units)
        vertices.writeInt16LE((q[j+a]&65535)-32768,k+2*a)
        vertices[k+8+a]=byte(col[colorSize*i+a])
      }
      vertices.writeInt16LE(-lookup.get(key),k+6)
      vertices[k+11]=255
      vertices.writeInt8(octets[2*i],k+12);vertices.writeInt8(octets[2*i+1],k+13)
      if(!Number.isInteger(panel[i])||panel[i]<-2||panel[i]>4)throw Error('Unexpected panel code in '+id)
      vertices.writeInt16LE(panel[i],k+14)
    }
    for(const i of idx)group.indices.push(i+first)
  }
  if(lo[1]!==0||group.indices.length!==3*m.lod0.triangles)throw Error('Invalid landmark: '+id)
  group.r=Math.hypot(Math.max(x-l,r-x),Math.max(z-t,b-z),Math.max(18,h-18))
  for(const i of m.replaces_building_ids)excluded.add(i)
  bounds(l,t,r,b,h)
  heroes.push({id,name:m.name,x,z,h,metres:m.height_m,box:[l,t,r,b],triangles:group.indices.length/3,
    lo,extent:hi.map((v,i)=>v-lo[i]),axes:[ex,ez,sx,sz],pages,vertices:nv-start})
}
const heroVertices=nv
console.log('landmarks',nv,transforms,excluded.size)
const core=(x,z)=>x>-690&&x<985&&z>-485&&z<2130||x>-1550&&x<=-690&&Math.abs(z+310)<310
// Keep a neighbourhood around outlying landmarks without loading the whole basin.
const areas=new Set(),cell=x=>Math.floor(x/48),key=(i,j)=>i+j*1024
for(const {x,z,id} of heroes){
  if(core(x,z))continue
  const radius=/estadio_azteca|parroquia_coyoacan/.test(id)?180:45
  for(let i=cell(x-radius);i<=cell(x+radius);i++)
    for(let j=cell(z-radius);j<=cell(z+radius);j++)areas.add(key(i,j))
}
const inside=(x,z)=>core(x,z)||areas.has(key(cell(x),cell(z)))
const lines=file=>createInterface({input:fs.createReadStream(root+'/raw/'+file+'.jsonl'),crlfDelay:Infinity})
const palette=[0xd5bc99,0xc88969,0xdea575,0xe3ccac,0xe2d7c7,0xbbb8ab,0xc2c1b2,0xd1b099,0xb15b47,0xcfbaa6,0xe5d4c2,0xd09981,0xb2bbad]
function shape(ring,h,c,wall,kind=0){
  const xy=ring.slice(0,-1).flatMap(p=>project(...p)),n=xy.length/2
  if(n<3||xy.some(a=>Math.abs(a)>6550))return
  const tri=earcut(xy),start=nv
  for(let j=0;j<n;j++)vert(xy[2*j],h,xy[2*j+1],c,wall?1:kind)
  for(const i of tri)group.indices.push(start+i)
  if(!wall)return
  for(let j=0;j<n;j++){
    vert(xy[2*j],base,xy[2*j+1],c,1)
    const a=start+j,b=start+(j+1)%n
    quad(a,b,b+n,a+n)
  }
}
const missing=new Set(excluded)
for await(const line of lines('v3_buildings/detail')){
  const f=JSON.parse(line),a=f.properties
  if(excluded.has(f.id)){missing.delete(f.id);continue}
  if(f.geometry.type!=='Polygon')continue
  const ring=f.geometry.coordinates[0]
  const [x,z]=project(...ring[0])
  if(!inside(x,z))continue
  const meters=a.h/10||Math.max(5,3.1*a.fl)
  const central=x>-160&&x<460&&z>-135&&z<1350
  if(a.a<(central?270:core(x,z)?900:7500)&&meters<(core(x,z)?20:32))continue
  const pts=ring.map(p=>project(...p))
  const xx=pts.map(p=>p[0]),zz=pts.map(p=>p[1])
  const l=Math.min(...xx),r=Math.max(...xx),t=Math.min(...zz),b=Math.max(...zz)
  if(r-l<.8||b-t<.8||heroes.some(({box:[u,v,U,V]})=>r+.1>u&&l-.1<U&&b+.1>v&&t-.1<V))continue
  tile(x,z)
  const y=base+meters*scale
  shape(ring,y,meters>43?pick([0x7897a2,0x849ca4,0xb7bdba,0x758893]):pick(palette),true)
  bounds(l,t,r,b,y)
  stats.heights[a.h_src]=(stats.heights[a.h_src]||0)+1
}
if(missing.size)throw Error('Unmatched replacements: '+[...missing])
stats.replacements=excluded.size
console.log(stats,nv)
for await(const line of lines('base')){
  const f=JSON.parse(line),layer=f.tippecanoe.layer
  if(layer==='road'&&f.geometry.type==='LineString'){
    const path=f.geometry.coordinates.map(p=>project(...p))
    const width=[2.6,2.1,1.52,1.1,.84,.68][f.properties.r]||.84
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[u,v]=path[i]
      if(!inside(x,z)||!inside(u,v)||(!core(x,z)&&width<1.1))continue
      const len=Math.hypot(u-x,v-z)
      if(len<.2)continue
      const dx=width*(v-z)/len,dz=width*(x-u)/len
      tile(x,z)
      function stripe(w,y,c){
        const at=(a,b,s)=>vert(a+s*w*dx,y,b+s*w*dz,c,w===1?8:9)
        quad(at(x,z,-1),at(x,z,1),at(u,v,1),at(u,v,-1))
      }
      stripe(1,1.166,0x565659)
      if(width>=1.1)stripe(.037,1.18,0xe8c68d)
      stats.roads++
    }
  }else if(['green','water'].includes(layer)&&f.geometry.type==='Polygon'){
    const ring=f.geometry.coordinates[0],[x,z]=project(...ring[0])
    if(!inside(x,z))continue
    tile(x,z);shape(ring,layer==='water'?1.14:1.1,layer==='water'?0x518687:0x859457,false,layer==='water'?10:11)
    stats.parks++
  }
}
// Zócalo flagpole and flying cloth.
bounds(59.7,-13,67,-11,14)
const trees=fs.readFileSync(src+'data/v3/trees.bin')
for(let k=0;k<trees.length;k+=12){
  const [x,z]=project(trees.readInt32LE(k)/1e7,trees.readInt32LE(k+4)/1e7)
  if(!inside(x,z))continue
  const purple=trees[k+11]&1
  stats.trees++;stats.jacarandas+=purple
  tile(x,z)
  const size=trees[k+10]*.011,h=base+size*2.6
  const c=pick(purple?[0x9964c8,0xb582d8,0x8d69d1]:[0x566b32,0x758738,0x375f3d,0x406737])
  const top=vert(x,h+.92*size,z,c,2),low=vert(x,h-1.48*size,z,c,2)
  for(let j=0;j<6;j++){
    const a=j*Math.PI/3+size,r=size*(.95+rnd()*.48)
    const i=vert(x+r*Math.cos(a),h-size*(.48+.35*rnd()),z+r*Math.sin(a),c,2)
    vert(x+r*.79*Math.cos(a+.4),h+size*(.23+.42*rnd()),z+r*.79*Math.sin(a+.4),c,2)
    const next=low+1+2*((j+1)%6)
    group.indices.push(i+1,next+1,top,next,i,low,i,next,i+1,i+1,next,next+1)
  }
  const i=vert(x-.16,1,z,0x553f32,12),j=vert(x+.16,1,z+.12,0x553f32,12)
  group.indices.push(i,j,top)
}
// Drop collinear edges of quantized roads, canopies and footprint rings.
const words=new Int16Array(vertices.buffer)
function point(i,a){
  return words[i*8+a]*(a!==1&&words[i*8+3]>=16?2:1)
}
for(const {indices:list} of tiles.values()){
  if(list[0]<heroVertices)continue
  let n=0
  for(let i=0;i<list.length;i+=3){
    const a=list[i],b=list[i+1],c=list[i+2]
    const x=point(b,0)-point(a,0),y=point(b,1)-point(a,1),z=point(b,2)-point(a,2)
    const u=point(c,0)-point(a,0),v=point(c,1)-point(a,1),w=point(c,2)-point(a,2)
    if(y*w===z*v&&z*u===x*w&&x*v===y*u)continue
    list[n++]=a;list[n++]=b;list[n++]=c
  }
  list.length=n
}
const batches=[],ni=[...tiles.values()].reduce((a,b)=>a+b.indices.length,0)
const indices=new Uint32Array(ni)
let cursor=0
for(const {x,z,r,indices:list} of tiles.values()){
  batches.push([x,z,r,cursor,list.length])
  indices.set(list,cursor);cursor+=list.length
}
// Separate the low and high bytes of signed deltas so gzip can reuse
// architectural patterns across repeated windows, columns and cornices.
const planes=new Uint8Array(heroVertices*stride)
for(let a=0;a<8;a++){
  let previous=0
  for(let j=0;j<heroVertices;j++){
    const value=words[8*j+a],d=(value-previous)<<16>>16
    const code=(d<<1)^(d>>15),k=a*2*heroVertices+j
    planes[k]=code;planes[k+heroVertices]=code>>8
    previous=value
  }
}
const parts=[planes,encoder.encodeVertexBuffer(vertices.subarray(planes.length,nv*stride),nv-heroVertices,stride),
  encoder.encodeIndexBuffer(new Uint8Array(indices.buffer),ni,4),
  encoder.encodeVertexBuffer(new Uint8Array(new Int32Array(boxes).buffer),boxes.length/5,20)]
const bytes=parts.map(p=>p.byteLength)
const pack=gzipSync(Buffer.concat(parts),{level:9})
console.log({nv,ni,bytes,stats,batches:batches.length,size:pack.length})
if(pack.length>25_000_000||Math.max(nv*stride,ni*4)>256*1024*1024)throw Error('Modern city exceeds budget')
fs.writeFileSync(dst+'city.bin.gz',pack)
fs.writeFileSync(dst+'city.json',JSON.stringify({stride,nv,ni,bytes,boxCount:boxes.length/5,stats,heroes,batches}))
