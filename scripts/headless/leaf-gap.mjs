// Independent surface test. At each reported brush, enumerate the
// high-detail shoot's opaque texel centres. Interpolate both poses of
// its indexed triangles and measure relative motion of each feather.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeFileSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
import {leafAtlas} from './leaf-texture.mjs'
const load=file=>import(pathToFileURL(resolve(process.env.BASE||'.',file)))
const {field,flights}=await load('scripts/flight-lines.mjs')
const {windPoint,crownWind}=await load('src/native/foliage.js')
const {bendHistory}=await load('src/native/boughs.js')
const {min,max,floor,abs,sqrt}=Math
const r=x=>+x.toFixed(6)
const art=gunzipSync(readFileSync('public/art/sculpt.bin.gz'))
const size=art.readUInt32LE(0),{models,nv}=JSON.parse(art.toString('utf8',4,4+size)),raw=art.subarray((size+7)&~3)
const atlas=await leafAtlas()
const {pilot,eagle,run}=field(),w=pilot.world,fly=w.fly,flex=w.flex,rig=w.rig
const history=new Float32Array(24)
function pose(s){
  const [x,y,z]=eagle.palette.subarray(12,15)
  return {p:{x,y,z},speed:s.speed,base:s.p.array()}
}
const prior=rig.slice()
function check(e,s,before,dt){
  const o=w.list.find(o=>o.grove?.x===e.treeX&&o.grove.z===e.treeZ)
  assert.ok(o)
  const t=o.grove,piece=t.shape.points[e.index]
  const extra=e.index-t.shape.arms.length,main=models['crown'+t.type+2]
  const fine=extra>=main.nv/6,layer=fine?models['crown'+t.type+3]:main
  const shoots=main.nv/6*(fine?2:1),n=layer.nv/shoots,index=fine?extra-main.nv/6:extra
  const start=layer.v+index*n
  const current=pose(s),end=3+s.elapsed
  current.speed=Math.hypot(e.vx,e.vy,e.vz)
  const body=e.side===0,first=e.side>0?rig.length/2:0,count=body?3:rig.length/2
  const probes=[]
  for(let i=first;i<first+count;i+=3){
    const a=before.base.map((p,j)=>p+(body?0:prior[i+j]))
    const b=current.base.map((p,j)=>p+(body?0:rig[i+j]))
    probes.push({a,b})
  }
  bendHistory(history,0,s,end)
  // Read the mesh indices independently of the gameplay triangulation.
  const vertices=Array.from({length:n},(_,i)=>{
    const k=(start+i)*40
    const input=[raw.readFloatLE(k),raw.readFloatLE(k+4),raw.readFloatLE(k+8),max(0,raw.readInt8(k+15)/127)]
    const point=(frame,time)=>windPoint({},input,o,crownWind(t,time),time,frame,history,piece.strength)
    const a=point(before,end-dt),b=point(current,end)
    return {x:raw.readFloatLE(k+16),y:raw.readFloatLE(k+20),a,b}
  })
  const begin=vertices[0],last=vertices[n-1],faces=[]
  const corners=layer.ne/shoots
  for(let j=0;j<corners;j+=3){
    const [a,b,c]=[0,1,2].map(k=>vertices[raw.readUInt32LE(nv*40+4*(layer.e+index*corners+j+k))-n*index])
    const dx=b.x-a.x,dy=b.y-a.y,ux=c.x-a.x,uy=c.y-a.y
    const det=dx*uy-dy*ux
    assert.ok(abs(det)>.00001)
    faces.push({a,b,c,dx,dy,ux,uy,det})
  }
  const row={at:r(e.at),side:e.side,species:t.type,index:e.index,tile:floor(begin.x*4)+4*floor(begin.y*4),
    position:[e.x,e.y,e.z].map(r),reach:body?.147:.071,depth:r(e.depth),force:r(e.force)}
  let near=9,from=9,samples=0,point,entry=2
  atlas.visit(begin.x,begin.y,last.x,last.y,(u,t,X,Y)=>{
    samples++
    const U=(X+.5)/atlas.width,V=(Y+.5)/atlas.height
    let a,b,c,i,j,k
    for(const f of faces){
      const x=U-f.a.x,y=V-f.a.y
      j=(x*f.uy-y*f.ux)/f.det
      k=(f.dx*y-f.dy*x)/f.det
      i=1-j-k
      if(min(i,j,k)<-.000001)continue
      a=f.a;b=f.b;c=f.c
      break
    }
    assert.ok(a)
    const x=a.a.x*i+b.a.x*j+c.a.x*k,y=a.a.y*i+b.a.y*j+c.a.y*k,z=a.a.z*i+b.a.z*j+c.a.z*k
    const l=a.b.x*i+b.b.x*j+c.b.x*k,m=a.b.y*i+b.b.y*j+c.b.y*k,q=a.b.z*i+b.b.z*j+c.b.z*k
    from=min(from,(l-e.x)**2+(m-e.y)**2+(q-e.z)**2)
    for(let id=0;id<probes.length;id++){
      const {a,b}=probes[id]
      const px=a[0]-x,py=a[1]-y,pz=a[2]-z
      const dx=b[0]-l-px,dy=b[1]-m-py,dz=b[2]-q-pz
      const vv=max(1e-12,dx*dx+dy*dy+dz*dz)
      const f=max(0,min(1,-(dx*px+dy*py+dz*pz)/vv))
      const d=(px+dx*f)**2+(py+dy*f)**2+(pz+dz*f)**2
      if(d<near){near=d;point={id,f:r(f),uv:[X,Y],world:[l,m,q].map(r)}}
      const disc=row.reach**2-d
      if(disc>=0)entry=min(entry,max(0,f-sqrt(disc/vv)))
    }
  })
  Object.assign(row,{gap:r(sqrt(near)),fromHit:r(sqrt(from)),samples,point,hit:entry<=1})
  return row
}
const [out,...names]=process.argv.slice(2),rows=[]
for(const name of names.length?names:['street','tree','quay','market'])for(const fps of (process.env.RATES||'60').split(',').map(Number)){
  let before
  w.fly=(s,dt,input,wind)=>{
    before=pose(s)
    prior.set(rig)
    fly(s,dt,input,wind)
  }
  w.flex=(s,dt)=>{
    flex(s,dt)
    for(let j=s.moments.length-1;j>=0;j--){
      const e=s.moments[j]
      if(abs(e.at-s.elapsed)>.00001)break
      if(e.kind!=='leaves'||e.index===undefined)continue
      const row={name,fps,...check(e,s,before,dt)}
      rows.push(row)
      console.log(name,fps,e.index,row.at,row.gap,row.reach,row.fromHit,row.hit)
    }
  }
  run({...flights[name],at:3,fps,plunge:true})
}
const report={atlas:{hash:atlas.hash,width:atlas.width},brushes:rows.length,visible:rows.filter(q=>q.hit).length,
  maxGap:max(0,...rows.map(q=>q.gap)),anchor:max(0,...rows.map(q=>q.fromHit))}
console.log(JSON.stringify(report))
writeFileSync(out,JSON.stringify({...report,rows},null,2))
if(process.env.ASSERT)assert.ok(report.visible>0&&report.visible===report.brushes&&report.anchor<.015)
