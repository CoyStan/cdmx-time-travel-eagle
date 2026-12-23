import test from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {mat4} from 'gl-matrix'
import {frustum} from '../src/native/scene.js'
import {cityBounds,visible,horizon} from '../src/rift/visibility.js'
import {horizonIndices} from '../src/rift/horizon.js'
import {scale} from '../src/rift/geo.js'
import {arrival} from '../src/rift/arrival.js'
import {readCity} from '../src/rift/stream.js'

const planes=new Float64Array(24)
const box=(x,y,z,r=.1)=>({l:x-r,right:x+r,low:y-r,high:y+r,t:z-r,b:z+r})

test('Reversed perspective rejects all six outside planes and keeps intersecting bounds',()=>{
  frustum(planes,mat4.perspectiveZO(mat4.create(),Math.PI/2,2,100,.1))
  for(const p of [[11,0,-5],[-11,0,-5],[0,6,-5],[0,-6,-5],[0,0,1],[0,0,-101]]){
    assert.equal(visible(box(...p),planes),false)
  }
  assert.ok(visible(box(10,0,-5),planes))
  assert.ok(visible(box(0,0,0,2),planes))
  assert.ok(visible(box(0,0,-100),planes))
})

test('Light volumes admit off-camera casters and reject distant casters in depth',()=>{
  const caster=box(11,0,-5)
  frustum(planes,mat4.orthoZO(mat4.create(),10,20,-6,6,0,10))
  assert.ok(visible(caster,planes))
  assert.ok(!visible(box(11,0,-11),planes))
  assert.ok(!visible(box(11,0,1),planes))
  assert.ok(!visible(box(9,0,-5),planes))
})

test('Quantized tile bounds include long roads, negative coordinates and both step sizes',()=>{
  const v=new Int16Array(24)
  v.set([-21000,128,14000,16]);v.set([2600,6400,-2500,1],8)
  const [b]=cityBounds({heroes:[],batches:[[0,0,150,0,2]]},new Uint8Array(v.buffer),[0,1])
  assert.ok(b.l< -4200&&b.right>260&&b.t< -250&&b.b>2800&&b.low<1&&b.high>50)
})

test('Only a distant exterior quadrant can switch away from the authored list',()=>{
  const hero={axes:[scale,0,0,scale],lo:[-10,0,-10],extent:[20,20,20]}
  const b={hero,x:0,z:0,r:20}
  assert.equal(horizon(b,{x:280,z:280},500),-1)
  assert.equal(horizon(b,{x:600,z:0},500),-1)
  assert.equal(horizon(b,{x:450,z:450},2000),-1)
  for(let i=0;i<4;i++)assert.equal(horizon(b,{x:i&1?400:-400,z:i&2?400:-400},500),i)
})

test('Horizon lists retain both caps, facing walls and all unverified geometry in order',()=>{
  const v=new Int16Array(8*8)
  for(let i=0;i<8;i++)v.set([i&1,i>>1&1,i>>2&1,-1],i*8)
  const faces=[[1,3,7,5],[4,5,7,6],[0,4,6,2],[0,2,3,1],[2,6,7,3],[0,1,5,4]]
  const quads=faces.map(([a,b,c,d])=>[a,b,c,a,c,d])
  const ids=new Uint32Array([...quads.flat(),1,2,4])
  const hero={vertices:8,pages:[[-32768,-32768,-32768,1]]}
  function build(){
    const b={hero,first:0,count:ids.length}
    const far=horizonIndices({heroes:[hero]},new Uint8Array(v.buffer),ids,[b])
    return {far,lod:b.lod}
  }
  const {far,lod}=build()
  assert.equal(lod.count,27)
  for(let i=0;i<4;i++){
    const expected=quads.filter((_,j)=>[i&1,i&2,!(i&1),!(i&2),true,true][j]).flat()
    assert.deepEqual([...far.slice(i*27,i*27+27)],[...expected,1,2,4])
  }
  ids[0]=0
  assert.equal(build().lod,undefined)
  ids[0]=1;ids[4]=3
  assert.equal(build().lod,undefined)
})

test('City stream accepts raw or split gzip headers and rejects incomplete payloads',async()=>{
  const raw=Uint8Array.of(4,7,1,5),pack={bytes:[1,1,1,1]}
  for(const bytes of [raw,gzipSync(raw)]){
    const body=new ReadableStream({start(controller){
      for(const b of bytes)controller.enqueue(Uint8Array.of(b))
      controller.close()
    }})
    const progress=[]
    const response=new Response(body,{headers:{'content-length':String(bytes.length)}})
    assert.deepEqual(await readCity(response,pack,n=>progress.push(n)),raw)
    assert.equal(progress.at(-1),1)
  }
  await assert.rejects(readCity(new Response(raw.slice(1)),pack,()=>{}),/Incomplete/)
  await assert.rejects(readCity(new Response(null,{status:404}),pack,()=>{}),/404/)
})

test('Loading is silent until requested, repeated jumps coalesce and ready jumps are synchronous',async()=>{
  const messages=[]
  let finish,loads=0,jumps=0
  const city=arrival(update=>new Promise(resolve=>{loads++;update(42);finish=resolve}),s=>messages.push(s))
  const job=city.start()
  assert.equal(messages.length,0)
  const jump=()=>jumps++
  city.request(jump);city.request(jump)
  assert.match(messages.at(-1),/42%/)
  assert.equal(loads,1);assert.equal(jumps,0)
  finish();await job
  assert.equal(jumps,1);assert.ok(city.ready);assert.equal(messages.at(-1),'')
  city.request(jump)
  assert.equal(jumps,2)
})

test('Restart cancels queued travel without throwing away the download',async()=>{
  let finish
  const city=arrival(()=>new Promise(resolve=>{finish=resolve}),()=>{})
  const job=city.start()
  city.request(()=>assert.fail('stale jump'))
  city.cancel();finish();await job
  assert.ok(city.ready)
})

test('Vertex reuse preserves tagged seams, authored normals and range ownership',async()=>{
  const {reuseVertices}=await import('../src/rift/pack.js')
  const vertices=new Uint8Array(16*6)
  vertices[16*2+14]=1
  vertices[16*3+12]=1
  vertices[16*4+6]=1
  const ids=Uint32Array.of(0,1,2,3,4,5)
  reuseVertices([[0,0,0,0,5],[0,0,0,5,1]],vertices,ids)
  assert.deepEqual([...ids],[0,0,2,3,4,5])
})

test('A failed download leaves the starting era available and the next request can retry',async t=>{
  t.mock.method(console,'warn',()=>{})
  let tries=0,jumps=0
  const messages=[]
  const city=arrival(async()=>{if(!tries++)throw Error('offline')},s=>messages.push(s))
  const job=city.start()
  city.request(()=>jumps++)
  await job
  assert.equal(jumps,0)
  assert.equal(city.ready,false)
  assert.match(messages.at(-1),/Retry/)
  await new Promise(resolve=>city.request(()=>{jumps++;resolve()}))
  assert.equal(jumps,1)
  assert.equal(tries,2)
  assert.equal(city.ready,true)
  assert.equal(messages.at(-1),'')
})

test('Modern classification preserves shared static pages and the final partial page',async()=>{
  const {sharedPages,pageSize}=await import('../src/native/visibility-pages.js')
  const stride=8+pageSize,count=pageSize*2+3
  const data=new Uint32Array(8+stride*3),bounds=new Float32Array(count*8)
  for(let i=0;i<count;i++){
    data[16+Math.floor(i/pageSize)*stride+i%pageSize]=i
    bounds[i*8+6]=Number(i===1||i===2||i===count-1)
  }
  const original=data.slice()
  const group=sharedPages({data,offset:1,count},bounds,[false,true])
  assert.equal(group.lanes,pageSize*2)
  assert.equal(group.count,pageSize+3)
  assert.deepEqual(group.data.slice(0,group.offset*8),original)
  assert.deepEqual(group.data.slice(group.offset*8),new Uint32Array([
    ...original.slice(8,8+stride),...original.slice(8+2*stride)
  ]))
})
