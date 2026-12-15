import test from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {readPart,streamAssets} from '../src/native/flight-transfer.js'

test('the first chunk advances real progress before the city finishes downloading',async()=>{
  let release,observed
  const first=new Promise(resolve=>observed=resolve)
  const response=new Response(new ReadableStream({start(controller){
    controller.enqueue(new Uint8Array([1,2]))
    release=()=>{controller.enqueue(new Uint8Array([3]));controller.close()}
  }}))
  const read=readPart(response,{wire:3,file:'sculpt'},n=>observed(n))
  assert.equal(await first,2)
  release()
  assert.deepEqual([...await read],[1,2,3])
})

test('one request per page, bounded concurrency, ordered assembly and exact byte totals',async()=>{
  const wire=[1,2,3,4,5].map(v=>gzipSync(new Uint8Array([v,v])))
  const parts=wire.map((b,i)=>({file:String(i),wire:b.length,raw:2,decoded:2,segments:[[0,2,2]]}))
  const files={city:parts.slice(0,4),sky:parts.slice(4)}
  let active=0,peak=0,calls=0
  const progress=[]
  const take=streamAssets(files,'',(...values)=>progress.push(values),null,async file=>{
    calls++
    peak=Math.max(peak,++active)
    await new Promise(resolve=>setTimeout(resolve,file==='0'?25:1))
    active--
    return new Response(wire[Number(file)])
  },2)
  assert.deepEqual([...await take('sky')],[5,5])
  assert.deepEqual([...await take('city')],[1,1,2,2,3,3,4,4])
  assert.equal(take('city'),undefined)
  assert.equal(peak,2)
  assert.equal(calls,5)
  const size=wire.reduce((sum,b)=>sum+b.length,0)
  assert.deepEqual(progress.at(-1),[size,size])
  assert.ok(progress.every(([n,total],i)=>n<=total&&(!i||n>=progress[i-1][0])))
})

test('a broken page reports the file instead of accepting a blank texture',async()=>{
  const part={file:'sky',wire:3}
  await assert.rejects(readPart(new Response(new Uint8Array(2)),part,()=>{}),/Incomplete download of sky/)
  await assert.rejects(readPart(new Response(null,{status:503}),part,()=>{}),/sky 503/)
})
