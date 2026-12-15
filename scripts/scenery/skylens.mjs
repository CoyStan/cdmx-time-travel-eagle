// Portable CPU baker, invoked only when building new authoring data.
// Pipe packed local vertices and indices directly to the ray integrator.
import {mkdtempSync,rmSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
import {STRIDE} from '../../src/native/materials.js'

export function skylens({raw,models,nv,start},filter=()=>true,samples=96){
 assert(STRIDE===40&&samples>0&&samples<=512)
 const job=models.filter(filter)
 const data=[]
 let bytes=0
 for(const m of job){
   const v=start+m.v*STRIDE
   const f=start+nv*STRIDE+4*m.e
   assert(m.nv>0&&m.ne>0&&m.ne%3===0)
   data.push(Buffer.from(Uint32Array.of(m.nv,m.ne,samples).buffer),
    raw.subarray(v,v+m.nv*STRIDE),raw.subarray(f,f+4*m.ne))
   bytes+=4*m.nv
 }
 const scratch=mkdtempSync(join(tmpdir(),'skylens-'))
 try{
   const bin=process.env.SKY_INTEGRATOR||join(scratch,'trace')
   if(!process.env.SKY_INTEGRATOR){
     const src=fileURLToPath(new URL('skylens.cpp',import.meta.url))
     const args=['-std=c++17','-O3',src,'-o',bin]
     if(process.platform==='darwin'){
       const sdk=execFileSync('xcrun',['--sdk','macosx','--show-sdk-path'],{encoding:'utf-8'}).trim()
       args.unshift('-isysroot',sdk)
     }
     execFileSync(process.env.CXX||'c++',args)
   }
   const light=execFileSync(bin,[],{input:Buffer.concat(data),maxBuffer:bytes+4096})
   assert.equal(light.byteLength,bytes)
   let p=0
   for(const m of job){
     const v=start+m.v*STRIDE
     for(let j=0;j<m.nv;j++,p+=4){
       const target=v+j*STRIDE+36
       light.copy(raw,target,p,p+4)
       assert(light[p]<=light[p+2]&&light[p+1]<=light[p+3])
     }
   }
   assert.equal(p,light.byteLength)
 }finally{rmSync(scratch,{recursive:true})}
}
