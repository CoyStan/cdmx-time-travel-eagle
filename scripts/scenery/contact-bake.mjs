// Contact on the real ground. The compiler uses the source mesh in
// metres. The runtime changes coordinates only, exactly once at load.
import {readFileSync,writeFileSync,readdirSync,mkdtempSync,rmSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {gunzipSync,gzipSync} from 'node:zlib'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {strict as assert} from 'node:assert'
import {STRIDE} from '../../src/native/materials.js'
const {min,max,abs,hypot}=Math
const size=128
const samples=Number(process.env.SAMPLES)||112
const home=mkdtempSync(join(tmpdir(),'localshade-'))
const plates=[],tiles=[]
const family=/^(courts_(patio(Beds|Work)|bed|herb|footing|seedBasket)|bank_(studio|screen|rack|stores|hallstone|hallframe|reliefwall))/
let placements=0,distinct=0
function save(){
 const count=plates.length
 assert(count>0&&count<=192)
 const header=Buffer.from(JSON.stringify({version:1,size,samples,plates}))
 const prefix=Buffer.alloc((header.length+7)&~3)
 prefix.writeUInt32LE(header.length);header.copy(prefix,4)
 const data=gzipSync(Buffer.concat([prefix,...tiles]),{level:7})
 writeFileSync(process.env.OUT||'public/art/earthlight.bin.gz',data)
 console.log(count,'layers,',distinct,'triangles,',placements,'instances,',samples,'directions,',data.length,'bytes')
}
function bake(path,bin){
 const raw=gunzipSync(readFileSync('public/'+path))
 const n=raw.readUInt32LE()
 const {nv,ne,count,models}=JSON.parse(raw.toString('utf8',4,4+n)),start=(n+7)&~3
 const offsets=new Float32Array(raw.buffer,raw.byteOffset+start+nv*STRIDE+4*ne+count*80,count*8)
 const input=[],roster=[]
 for(const [id,m]of models.entries()){
   if(m.from||!family.test(m.name))continue
   let use=0
   for(let j=0;j<count;j++){
     if(offsets[j*8+6]===id&&(offsets[j*8+7]&1)&&offsets[j*8+4]===0)use++
   }
   if(!use)continue
   const [x,y,z]=m.min,[X,Y,Z]=m.max
   if(y<-.172||y>.127||X-x>14||Z-z>14)continue
   const buffer=min(.831,max(.21,.23+.36*Y))
   const region=[x-buffer,z-buffer,X-x+2*buffer,Z-z+2*buffer,0.]
   const v=start+STRIDE*m.v,ix=start+STRIDE*nv+4*m.e
   input.push(Buffer.from(Uint32Array.of(m.nv,m.ne,size,samples).buffer),
    Buffer.from(Float32Array.from(region).buffer),raw.subarray(v,v+m.nv*STRIDE),raw.subarray(ix,ix+4*m.ne))
   roster.push({id:m.name,span:region})
   placements+=use
   distinct+=m.ne/3
 }
 if(!roster.length)return
 const bytes=size*size*4
 const values=execFileSync(bin,[],{input:Buffer.concat(input),maxBuffer:roster.length*bytes+4096})
 assert.equal(values.byteLength,roster.length*bytes)
 for(const [i,item] of roster.entries()){
   const pixel=values.subarray(i*bytes,i*bytes+bytes)
   let sum=0,peak=0
   for(let j=0;j<bytes;j+=4){
     const strong=pixel[j],wide=pixel[j+1]
     assert(strong<=wide)
     sum+=wide;peak=max(peak,wide)
   }
   if(sum<1000||peak<13)continue
   tiles.push(pixel);plates.push(item)
 }
 console.log(path,roster.length,'layers,',plates.length,'total')
}
try{
 const exe=join(home,'shade')
 const src=fileURLToPath(new URL('contact-bake.cpp',import.meta.url))
 const flags=['-O3','-std=c++17',src,'-o',exe]
 if(process.platform==='darwin')flags.unshift('-isysroot',execFileSync('xcrun',['--sdk','macosx','--show-sdk-path'],{encoding:'utf-8'}).trim())
 execFileSync(process.env.CXX||'c++',flags)
 const files=['art/domestic.bin.gz']
 for(const file of readdirSync('src/native').sort()){
   if(file.endsWith('-districts.js')){
     const {districts}=await import('../../src/native/'+file)
     files.push(...districts)
   }
 }
 for(const file of files)bake(file,exe)
 save()
}finally{rmSync(home,{recursive:true})}
