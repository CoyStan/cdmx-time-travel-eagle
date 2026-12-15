// Independent tree-scale light transport. No modifications to the sculpt
// archive or to the shared, authored wind and impact skeleton.
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {readFileSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
import {STRIDE} from '../../src/native/materials.js'
const output='public/art/underleaf.bin.gz'
const raw=gunzipSync(readFileSync('public/art/sculpt.bin.gz'))
const size=raw.readUInt32LE(0),start=(size+7)&~3
const {models,nv,ne}=JSON.parse(raw.subarray(4,4+size))
const index=new Uint32Array(raw.buffer,raw.byteOffset+start+nv*STRIDE,ne)
const u32=(...v)=>Buffer.from(Uint32Array.from(v).buffer)
async function mask(path,c){
 const image=await loadImage(readFileSync(path))
 const {width:w,height:h}=image
 const surface=createCanvas(w,h).getContext('2d')
 surface.drawImage(image,0,0)
 const color=surface.getImageData(0,0,w,h).data
 const data=Buffer.alloc(w*h)
 for(let i=0;i<w*h;i++)data[i]=color[i*4+c]
 return Buffer.concat([u32(w,h),data])
}
const input=[
 await mask('public/art/canopy.webp',3),
 await mask('public/env/island_tree_03_leaves_alpha.jpg',0)]
const groups=[]
let bytes=0
for(let tree=0;tree<6;tree++){
 let nv=0,ne=0
 const v=[],e=[]
 for(let i=0;i<=4;i++){
  const name='crown'+tree+i
  const mesh=models[name]
  if(!mesh){assert(tree===4&&i===4);continue}
  const a=start+mesh.v*STRIDE
  v.push(raw.subarray(a,a+mesh.nv*STRIDE))
  e.push(Buffer.from(index.slice(mesh.e,mesh.e+mesh.ne).map(q=>q+nv).buffer))
  nv+=mesh.nv;ne+=mesh.ne
  groups.push({name,nv:mesh.nv})
 }
 input.push(u32(nv,ne),...v,...e)
 bytes+=2*nv
}
const temp=mkdtempSync(join(tmpdir(),'underleaf-'))
try{
 const bin=join(temp,'transfer')
 const args=['-std=c++17','-O3','-ffp-contract=off','scripts/scenery/underleaf.cpp','-o',bin]
 if(process.platform==='darwin'){
  args.unshift('-isysroot',execFileSync('xcrun',['--sdk','macosx','--show-sdk-path'],{encoding:'utf-8'}).trim())
 }
 execFileSync(process.env.CXX||'c++',args)
 const data=execFileSync(bin,[],{input:Buffer.concat(input),maxBuffer:bytes+4})
 assert.equal(data.length,bytes)
 const body=[u32(144,groups.length)]
 let n=0
 for(const g of groups){
  const q=data.subarray(n,n+2*g.nv);n+=q.length
  const values=[0,0]
  for(let j=0;j<q.length;j++)values[j%2]+=q[j]
  console.log(g.name,g.nv,...values.map(x=>+(x/255/g.nv).toFixed(3)))
  body.push(u32(g.nv),q)
 }
 const baked=gzipSync(Buffer.concat(body),{level:9})
 if(process.argv.includes('--check'))assert(readFileSync(output).equals(baked))
 else writeFileSync(output,baked)
 console.log(bytes/2,'vertices',baked.length,'packed',createHash('sha256').update(baked).digest('hex'))
}finally{rmSync(temp,{recursive:true})}
