// Feed the real static city to the off-line diffuse integrator. No scene
// is re-created by hand. The runtime's local masks, heights, layout and
// materials drive visibility. Only the light reaching a surface ships.
import {course} from '../flight-bench.mjs'
import {scans} from '../../src/native/materials.js'
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {unpack} from '../graphics/art.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {gzipSync} from 'node:zlib'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'

const env=process.env
const path='output/focus/run/transport/'
const images=['','white_plaster_02','old_stone_wall_02','cobblestone_floor_05','rough_wood','thatch_roof_angled','dirt_floor','leafy_grass','plastered_stone_wall_diff']
const digest=data=>createHash('sha256').update(data).digest('hex')
const layers=128
const u32=a=>Buffer.from(Int32Array.from(a).buffer)
async function paint(file,size=layers,height=size){
  if(!file||!existsSync('public/'+file))throw Error('No material '+file)
  const c=createCanvas(size,height).getContext('2d')
  c.imageSmoothingQuality='high'
  c.drawImage(await loadImage('public/'+file),0,0,size,height)
  return Buffer.from(c.getImageData(0,0,size,height).data.buffer)
}
async function* materials(lib){
  const list={...lib.textures,24:'env/bark_willow_diff.jpg',16:'env/island_tree_03_leaves_diff.jpg',43:'art/lajas.webp'}
  images.forEach((v,i)=>{if(v)list[i]='env/'+v+'.jpg'})
  scans.forEach((v,i)=>{list[27+i]='env/'+v+'_diff.webp'})
  const ids=Object.keys(list).map(Number).filter(i=>i!==9&&i!==26&&!(i>=17&&i<=22))
  yield u32([ids.length,layers])
  for(const id of ids){
    const data=await paint(list[id])
    if(id===16){
      const alpha=await paint('env/island_tree_03_leaves_alpha.jpg')
      for(let i=0;i<alpha.length;i+=4)data[i+3]=alpha[i]
    }
    yield u32([id]);yield data
  }
  yield await paint('env/sky.jpg',1024,512)
}
// A district is an axis-aligned box in metres. Endpoints on even metres
// make the two-metre page origins common across levels and districts.
function area(text){
  const a=text.split(',').map(Number)
  assert.equal(a.length,6,'x,z,width,depth,top,samplesPerTwoMetres')
  for(const v of a)assert(Number.isInteger(v))
  for(const v of a.slice(0,5))assert(v%2===0)
  const [x,z,w,d,h,n]=a
  assert(w>0&&d>0&&h>0&&n>=2&&n<=16)
  return {x,z,w,d,h,n}
}
function collect(scene,areas){
  const {values,bounds}=scene.seal(),bins=new Map()
  let count=0,polygons=0,near=0
  for(let i=0;i<scene.permanent;i++){
    const j=i*8,k=i*20
    if(!(bounds[j+7]&1))continue
    const id=bounds[j+6],{name,ne}=scene.models[id]
    const mode=values[k+15]
    if([1,2,3,8,9,11,12,15,17,22,23].includes(mode)||/^ridge|^peak|^silhouette|^valley|^basin/i.test(name))continue
    // The closest roof LOD has thousands of single straws and a second
    // sub-centimetre overlap layer. The middle retains the curved support.
    const x=bounds[j],z=bounds[j+2],r=bounds[j+3]
    let gap=1e6
    for(const a of areas){
      const dx=Math.max(a.x-x,x-a.x-a.w,0)
      const dz=Math.max(a.z-z,z-a.z-a.d,0)
      // Include long morning shadows from the temple precinct.
      const away=Math.max(z-a.z-a.d,0)
      const u=Math.max(0,Math.hypot(dx,dz)-r)
      const tower=bounds[j+1]+r>18&&z<a.z&&away<1&&Math.abs(x+.495*(a.z-z)-a.x-a.w*.5)<a.w*.5+r+16
      gap=Math.min(gap,tower?Math.min(u,54):u)
    }
    if(gap>70)continue
    let range=mode===21?59:mode===10?33:mode===13?26:mode===16?15:mode===20?11:mode===14?28:35
    if(gap>6)range=Math.max(range,Math.min(181.,28+gap*2.5))
    if(!(bounds[j+4]<=range&&bounds[j+5]>range))continue
    const bin=bins.get(id)||[]
    bin.push(k)
    bins.set(id,bin)
    count++;polygons+=ne/3
    if(gap<=0)near+=ne/3
  }
  return {bins,count,polygons,near,values}
}
export async function compute(label,areas,threads=4,rays=64,hops=3){
  assert(/^[\w+-]+$/.test(label))
  assert(threads>0&&threads<=8&&rays>=0&&rays<=4096&&hops>0&&hops<=8)
  mkdirSync(path,{recursive:true})
  const target=path+label
  if(existsSync(target+'.bin.gz'))throw Error('Choose a new cache label')
  const clock=Date.now()
  const {scene}=course()
  const {bins,values,...stats}=collect(scene,areas)
  const source=unpack('public/art/sculpt.bin.gz')
  const compass=env.COMPASS==='1'
  const derivative=env.DERIVATIVE==='1'&&!compass
  const tag=compass?0x31434741:derivative?0x32454741:0x31454741
  const report={label,areas,threads,rays,hops,compass,derivative,models:bins.size,...stats}
  console.error(JSON.stringify(report))
  const child=spawn(path+(compass?'compass':'citylight'),[],{stdio:['pipe','pipe','inherit']})
  let response=0
  const pieces=[]
  const finished=once(child,'close')
  child.stdout.on('data',d=>{pieces.push(d);response+=d.length})
  let stopped
  child.stdin.on('error',e=>{stopped=e})
  const hash=createHash('sha256')
  async function emit(data){
    if(stopped)throw stopped
    hash.update(data)
    if(!child.stdin.write(data))await once(child.stdin,'drain')
  }
  try{
    await emit(u32([tag,threads,rays,hops,areas.length,bins.size]))
    for(const {x,z,w,d,h,n} of areas)await emit(u32([x,z,w,d,h,n]))
    for await(const stream of materials(source.lib))await emit(stream)
    for(const [id,starts] of bins){
      const {name}=scene.models[id]
      const {m,v,e}=source.part(name)
      const packet=new Float32Array(starts.length*20)
      starts.forEach((k,j)=>packet.set(values.subarray(k,k+20),j*20))
      const identifier=Buffer.from(name)
      await emit(u32([m.nv,m.ne,starts.length,identifier.length]))
      await emit(identifier);await emit(v);await emit(e)
      await emit(Buffer.from(packet.buffer))
    }
  }finally{
    child.stdin.end()
  }
  const [status,signal]=await finished
  if(status||signal||stopped)throw Error('Surface integration failed '+JSON.stringify({status,signal,stopped}))
  report.scene=hash.digest('hex')
  report.elapsed=(Date.now()-clock)/1000
  report.memory=response
  if(rays){
    const data=Buffer.concat(pieces)
    assert.equal(data.readUInt32LE(0),tag)
    assert.equal(data.readUInt32LE(4),data.length/4)
    assert(data.length<128*1024**2,'WebGPU storage allocation')
    const pack=gzipSync(data,{level:7})
    report.bytes=pack.length
    report.sha256=digest(pack)
    writeFileSync(target+'.bin.gz',pack,{flag:'wx'})
  }
  writeFileSync(target+'.json',JSON.stringify(report,null,2))
  console.log(JSON.stringify(report,null,2))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [label,...boxes]=process.argv.slice(2)
  if(!boxes.length)throw Error('Specify label and x,z,width,depth,top,samplesPerTwoMetres')
  await compute(label,boxes.map(area),Number(env.CPUS||4),Number(env.RAYS??64),Number(env.HOPS||3))
}
