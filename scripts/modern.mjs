// Usage: node scripts/modern.mjs /path/to/atlas-checkout
import fs from 'node:fs'
import {createInterface} from 'node:readline'
import {gzipSync} from 'node:zlib'
import {MeshoptDecoder as decoder, MeshoptEncoder as encoder} from 'meshoptimizer'
import earcut from 'three/src/extras/lib/earcut.js'
import {offset,project,scale,base} from '../src/rift/geo.js'
import {random} from '../src/native/math.js'
const root=process.argv[2],src=root+'/web/public/',dst='public/modern/'
const ids=`catedral_metropolitana palacio_nacional templo_mayor antiguo_palacio_ayuntamiento gran_hotel_cdmx suprema_corte_justicia monte_de_piedad palacio_bellas_artes torre_latinoamericana palacio_postal banco_de_mexico edificio_guardiola museo_munal casa_de_los_azulejos monumento_revolucion angel_independencia torre_mayor torre_reforma torre_bbva torre_diana torre_st_regis torre_hsbc reforma_222 bolsa_mexicana_valores estela_de_luz castillo_chapultepec museo_soumaya museo_jumex plaza_carso_telcel basilica_guadalupe antigua_basilica_guadalupe palacio_mineria museo_antropologia torre_reforma_latino torre_caballito torre_cuarzo_reforma torre_mapfre_reforma torre_reforma_180 torre_reforma_342 torre_sre_plaza_juarez torre_ejecutiva_pemex fuente_diana_cazadora glorieta_ahuehuete monumento_cuauhtemoc hemiciclo_juarez hotel_marquis_reforma hotel_four_seasons_reforma museo_arte_moderno museo_tamayo edificio_el_moro iglesia_san_francisco teatro_metropolitan edificio_sears_bellas_artes colegio_san_ildefonso torre_miyana_polanco hotel_presidente_polanco torre_omega_polanco casa_lamm_roma edificio_basurto edificio_condesa`.split(' ')
await Promise.all([decoder.ready,encoder.ready])
const catalog=JSON.parse(fs.readFileSync(src+'models/index.json'))
const rnd=random(15192026),pick=a=>a[Math.floor(a.length*rnd())]
const heroes=[],excluded=new Set(),boxes=[],tiles=new Map(),stats={heights:{},roads:0,parks:0,trees:0,jacarandas:0}
const stride=16,vertices=Buffer.alloc(7_000_000*stride)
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
  const end=20+data.readUInt32LE(12),g=JSON.parse(data.subarray(20,end))
  const prim=g.meshes[0].primitives[0]
  function read(i){
    const a=g.accessors[i],v=g.bufferViews[a.bufferView],m=v.extensions.EXT_meshopt_compression
    const bytes=new Uint8Array(v.byteLength)
    decoder.decodeGltfBuffer(bytes,m.count,m.byteStride,data.subarray(end+8+m.byteOffset,end+8+m.byteOffset+m.byteLength),m.mode,m.filter)
    const Type={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType]
    const raw=new Type(bytes.buffer),step=m.byteStride/Type.BYTES_PER_ELEMENT
    const size={SCALAR:1,VEC3:3,VEC4:4}[a.type],offset=(a.byteOffset||0)/Type.BYTES_PER_ELEMENT
    const out=new (i===prim.indices?Uint32Array:Float32Array)(size*a.count)
    const limit=a.normalized?({5120:127,5121:255,5122:32767,5123:65535})[a.componentType]:1
    for(let j=0;j<a.count;j++)for(let k=0;k<size;k++){
      const value=raw[j*step+k+offset]
      out[j*size+k]=a.normalized?Math.max(-1,value/limit):value
    }
    return out
  }
  const a=prim.attributes
  return {pos:read(a.POSITION),col:read(a.COLOR_0),norm:read(a.NORMAL),panel:read(a._PANEL),
    idx:read(prim.indices),material:g.materials?.[prim.material??0]??null}
}
// Original glTF local axes and ranges keep narrow features even on rotated facades.
// The signed vertex attribute maps [-32768,32767] onto each axis independently.
function oct(x,y,z){
  const s=Math.abs(x)+Math.abs(y)+Math.abs(z)||1
  x/=s;y/=s
  if(z<0)[x,y]=[(1-Math.abs(y))*Math.sign(x||1),(1-Math.abs(x))*Math.sign(y||1)]
  return [Math.round(127*x),Math.round(127*y)]
}
const byte=v=>Math.round(Math.min(1,Math.max(0,v))*255)
for(const id of ids){
  const m=catalog.find(a=>a.id===id)
  const [x,z]=project(...m.anchor),{pos,col,norm,panel,idx,material}=decode(m.lod0.file)
  batch(id,x,z,75)
  const start=nv,lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v)
  for(let i=0;i<pos.length;i++){
    const a=i%3
    lo[a]=Math.min(lo[a],pos[i]);hi[a]=Math.max(hi[a],pos[i])
  }
  const extent=hi.map((v,i)=>v-lo[i])
  if(Math.max(...extent)/65535>.0046)throw Error('Landmark needs splitting: '+id)
  const [ex,ez]=offset(1,0,m.heading_deg),[sx,sz]=offset(0,1,m.heading_deg)
  const colorSize=col.length/panel.length
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity,h=0
  for(let j=0,i=0;j<pos.length;j+=3,i++){
    const u=pos[j]*ex+pos[j+2]*sx,v=pos[j]*ez+pos[j+2]*sz
    const y=pos[j+1]*scale+base
    l=Math.min(l,x+u);r=Math.max(r,x+u);t=Math.min(t,z+v);b=Math.max(b,z+v);h=Math.max(h,y)
    const k=nv++*stride
    for(let a=0;a<3;a++){
      vertices.writeInt16LE(Math.round(65535*(pos[j+a]-lo[a])/(extent[a]||1))-32768,k+2*a)
      vertices[k+8+a]=byte(col[colorSize*i+a])
    }
    vertices.writeInt16LE(-heroes.length-1,k+6)
    vertices[k+11]=colorSize===4?byte(col[colorSize*i+3]):255
    const [nx,ny]=oct(norm[j],norm[j+1],norm[j+2])
    vertices.writeInt8(nx,k+12);vertices.writeInt8(ny,k+13)
    if(!Number.isInteger(panel[i]))throw Error('Unexpected panel code in '+id)
    vertices.writeInt16LE(panel[i],k+14)
  }
  for(const i of idx)group.indices.push(i+start)
  for(const i of m.ids)excluded.add(i)
  bounds(l,t,r,b,h)
  heroes.push({id,name:m.name,x,z,h,metres:m.height_m,box:[l,t,r,b],triangles:idx.length/3,
    lo,extent,axes:[ex,ez,sx,sz],material,vertices:nv-start})
}
console.log('landmarks',nv)
const inside=(x,z)=>x>-690&&x<985&&z>-485&&z<2130||x>-1550&&x<=-690&&Math.abs(z+310)<310
const lines=file=>createInterface({input:fs.createReadStream(root+'/raw/'+file+'.jsonl'),crlfDelay:Infinity})
const palette=[0xd5bc99,0xc88969,0xdea575,0xe3ccac,0xe2d7c7,0xbbb8ab,0xc2c1b2,0xd1b099,0xb15b47,0xcfbaa6,0xe5d4c2,0xd09981,0xb2bbad]
function shape(ring,h,c,wall,kind=0){
  const xy=ring.slice(0,-1).flatMap(p=>project(...p)),n=xy.length/2
  if(n<3||xy.some(a=>Math.abs(a)>3100))return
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
for await(const line of lines('v3_buildings/detail')){
  const i=line.indexOf('[[[')
  const lon=parseFloat(line.slice(i+3,i+16))
  if(lon< -99.218||lon> -99.103)continue
  const f=JSON.parse(line),a=f.properties
  if(f.geometry.type!=='Polygon'||excluded.has(f.id))continue
  const ring=f.geometry.coordinates[0]
  const [x,z]=project(...ring[0])
  if(!inside(x,z))continue
  const meters=a.h/10||Math.max(5,3.1*a.fl)
  const central=x>-160&&x<460&&z>-135&&z<1350
  if(a.a<(central?270:650)&&meters<20)continue
  const pts=ring.map(p=>project(...p))
  const xx=pts.map(p=>p[0]),zz=pts.map(p=>p[1])
  const l=Math.min(...xx),r=Math.max(...xx),t=Math.min(...zz),b=Math.max(...zz)
  if(r-l<.8||b-t<.8||heroes.some(({box:[u,v,U,V]})=>(l+r)/2>u&&(l+r)/2<U&&(b+t)/2>v&&(b+t)/2<V))continue
  tile(x,z)
  const y=base+meters*scale
  shape(ring,y,meters>43?pick([0x7897a2,0x849ca4,0xb7bdba,0x758893]):pick(palette),true)
  bounds(l,t,r,b,y)
  stats.heights[a.h_src]=(stats.heights[a.h_src]||0)+1
}
console.log(stats,nv)
for await(const line of lines('base')){
  const f=JSON.parse(line),layer=f.tippecanoe.layer
  if(layer==='road'&&f.geometry.type==='LineString'){
    const path=f.geometry.coordinates.map(p=>project(...p))
    const width=[2.6,2.1,1.52,1.1,.84,.68][f.properties.r]||.84
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[u,v]=path[i]
      if(!inside(x,z)||!inside(u,v))continue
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
const batches=[],ni=[...tiles.values()].reduce((a,b)=>a+b.indices.length,0)
const indices=new Uint32Array(ni)
let cursor=0
for(const {x,z,r,indices:list} of tiles.values()){
  batches.push([x,z,r,cursor,list.length])
  indices.set(list,cursor);cursor+=list.length
}
const parts=[encoder.encodeVertexBuffer(vertices.subarray(0,nv*stride),nv,stride),encoder.encodeIndexBuffer(new Uint8Array(indices.buffer),ni,4),new Uint8Array(new Int16Array(boxes).buffer)]
const bytes=parts.map(p=>p.byteLength)
fs.writeFileSync(dst+'city.bin.gz',gzipSync(Buffer.concat(parts),{level:6}))
fs.writeFileSync(dst+'city.json',JSON.stringify({stride,nv,ni,bytes,stats,heroes,batches}))
console.log({nv,ni,bytes,stats,batches:batches.length})
