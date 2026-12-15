import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const folder='output/focus/run/transport/'
const [src,bits='14',dst=src+'-'+bits]=process.argv.slice(2)
for(const s of [src,bits,dst])assert(/^[\w+-]+$/.test(s))
const file=folder+dst+'.bin.gz'
assert(!existsSync(file))
const start=performance.now()
const data=readFileSync(folder+src+'.bin.gz')
const input=gunzipSync(data)
const {status,stdout,stderr,error}=spawnSync(folder+'reduce',[bits],{input,maxBuffer:128<<20})
const info=stderr.toString('utf8')
console.log(info)
if(status!==0||error)throw error??Error('Exit '+status)
assert.equal(stdout.readUInt32LE(0),0x31434742)
assert.equal(stdout.readUInt32LE(4)*4,stdout.length)
const packed=gzipSync(stdout,{level:8})
writeFileSync(file,packed,{flag:'wx'})
const sha256=createHash('sha256').update(packed).digest('hex')
const report={src,bits,dst,info,bytesBefore:data.length,bytes:packed.length,sha256,seconds:(performance.now()-start)/1000}
writeFileSync(folder+dst+'.json',JSON.stringify(report,null,2))
console.log(report)
