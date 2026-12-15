// Optional per-city diffuse radiance fields. A layer fits several 3D
// charts. Leave texture slots untouched and only test buildings that a
// nearby pixel could occupy. Axes of the field are always WORLD axes.
import kernel from './shaders/room-flux.wgsl?raw'
const tables=Object.values(import.meta.glob('./*-aperture.js',{eager:true})).flatMap(file=>file.default)
const entries=tables.flatMap(c=>c.layers??[c])
const used=new Set()
for(const entry of entries){
  if(used.has(entry.layer))throw Error('Duplicate irradiance chart index')
  used.add(entry.layer)
}
export const chartDepth=entries.reduce((n,b)=>Math.max(n,b.layer+1),0)
export async function uploadCharts(device,texture,read,base){
  for(const {path,layer} of entries){
    if(base>layer)throw Error('Irradiance chart overlaps a material')
    const bytes=new Uint8Array(await read(path))
    if(bytes.length!==1024*1024*4)throw Error('Invalid irradiance chart')
    device.queue.writeTexture({texture,origin:[0,0,layer]},bytes,
      {bytesPerRow:4096,rowsPerImage:1024},[1024,1024,1])
  }
}
const rooms=entries.flatMap(chart=>chart.rooms.map(q=>{
  const [x,y,z]=q.anchor,[sx,sy,sz]=q.outer.map(a=>a*.5)
  const [nx,ny,nz]=q.size,grid=q.size.map((n,i)=>(n-1)/(q.high[i]-q.low[i]))
  const low=q.low.map((a,i)=>a-q.anchor[i]-(i===1?sy:0))
  const c=Math.cos(q.face??0),s=Math.sin(q.face??0)
  const data=new Float32Array([
    x,y+sy,z,chart.layer, sx,sy,sz,q.offset,
    ...low,nx, ...grid,nz, c,s,chart.scale,ny, q.row??0,0,0,0
  ])
  if(!data.every(Number.isFinite))throw Error('Invalid chart '+q.id)
  return {x,y:y+sy,z,c,s,sx,sy,sz,data,range:0}
}))
// A single neighbourhood is shared by all camera views.
const base=0,maxRooms=8,stride=24
export const chartFloats=base+4+maxRooms*stride
const near=[]
export function writeCharts(frame,eye){
  let count=0
  for(const r of rooms){
    const x=eye.x-r.x,z=eye.z-r.z
    const a=Math.max(Math.abs(x*r.c-z*r.s)-r.sx,0)
    const b=Math.max(Math.abs(eye.y-r.y)-r.sy,0)
    const v=Math.max(Math.abs(x*r.s+z*r.c)-r.sz,0)
    const d=a*a+b*b+v*v
    if(d>=47*47)continue
    r.range=d
    let j=count++
    while(j>0&&near[j-1].range>d){near[j]=near[j-1];j--}
    near[j]=r
  }
  // The next candidate sets the reach in dense neighborhoods. At a
  // membership change the departing and arriving weights both vanish.
  const reach=count>maxRooms?Math.max(25,near[maxRooms].range):47*47
  count=Math.min(count,maxRooms)
  frame[base]=count
  frame[base+1]=reach
  for(let i=0;i<count;i++)frame.set(near[i].data,base+4+i*stride)
}
export const openRoomCode=`
fn coveredFloor(p:vec3f)->bool{return false;}
fn roomFlux(p:vec3f,n:vec3f,ng:vec3f,thin:bool)->vec4f{return vec4f(0.);}
`
export const roomCode=rooms.length?kernel:openRoomCode
