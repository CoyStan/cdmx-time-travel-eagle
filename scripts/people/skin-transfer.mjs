// A 240 mm square of fitted UV at 248 texels with four guard texels per side.
// The 13 shared actors occupy independent locations in the 4 by 4 atlas.
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {STRIDE} from '../../src/native/materials.js'
const raw=gunzipSync(readFileSync('public/art/sculpt.bin.gz'))
const size=raw.readUInt32LE(0),start=(size+7)&~3
const pack=JSON.parse(raw.subarray(4,4+size))
assert.equal(STRIDE,40)
assert.equal(pack.performers.length,13)
// Use the same measured nose recesses as the shipped mesh.
import {cutSurfaces} from '../../src/native/bridge-cut.js'
cutSurfaces(pack,new Uint8Array(raw.buffer,raw.byteOffset+start,pack.nv*STRIDE))
assert.ok(pack.nares>2200&&pack.nares<10900)
const pieces=[]
for(const [i,body] of pack.performers.entries()){
 const {nv,ne,v,e}=pack.models['actor'+i+'0']
 const a=start+v*STRIDE,b=start+pack.nv*STRIDE+4*e
 const bytes=Buffer.from(new Uint32Array([nv,ne]).buffer)
 pieces.push(bytes,Buffer.from(Float32Array.from(body[4]).buffer),raw.subarray(a,a+nv*STRIDE),raw.subarray(b,b+4*ne))
}
const dir=mkdtempSync(join(tmpdir(),'actor-skin-'))
try{
 const bin=join(dir,'bake')
 const args=['-std=c++17','-O3','-ffp-contract=off','scripts/people/skin-transfer.cpp','-o',bin]
 if(process.platform==='darwin')args.unshift('-isysroot',execFileSync('xcrun',['--sdk','macosx','--show-sdk-path'],{encoding:'utf8'}).trim())
 execFileSync(process.env.CXX||'c++',args,{stdio:'inherit'})
 const output=execFileSync(bin,[],{input:Buffer.concat(pieces),stdio:['pipe','pipe','inherit'],maxBuffer:5242880})
 assert.equal(output.length,4194304)
 const plate=gzipSync(output,{level:9})
 const file='public/art/skinpaths.bin.gz'
 if(process.argv.includes('--check'))assert.ok(gunzipSync(readFileSync(file)).equals(output))
 else writeFileSync(file,plate)
 console.log(file,plate.length,createHash('sha256').update(output).digest('hex'))
}finally{rmSync(dir,{recursive:true,force:true})}
