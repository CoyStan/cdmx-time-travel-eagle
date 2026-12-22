import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {project,scale,base} from '../src/rift/geo.js'
import {rifts,skyline,crossing,gates} from '../src/rift/space.js'
import {showcase,sample} from '../src/rift/tour.js'
import {V3,Camera} from '../src/native/math.js'

const city=JSON.parse(readFileSync(new URL('../public/modern/city.json',import.meta.url)))
const bird=()=>({p:new V3(0,17,0),speed:24,phase:2.1,yaw:.27,vx:0,vy:0,vz:-24,elapsed:0,tuck:0,strokePower:.2,turn:0})
test('Ruins align with the summit, west canal with Bellas Artes and Jumex retains 37 m',()=>{
  assert.deepEqual(project(-99.131434,19.434927),[0,-49])
  assert.equal(city.heroes.length,60)
  const find=id=>city.heroes.find(h=>h.id===id)
  assert.ok(Math.abs(find('palacio_bellas_artes').x)<1)
  assert.ok(find('torre_reforma').z>find('angel_independencia').z)
  assert.ok(Math.abs((find('museo_jumex').h-base)/scale-37)<.01)
})
test('Time shift preserves free-air position, velocity, heading and stroke in both directions',()=>{
  const s=bird(),r=rifts(s,()=>1,()=>0)
  for(const modern of [true,false]){
    r.shift()
    assert.equal(s.modern,modern)
    assert.deepEqual([s.p.array(),s.yaw,s.speed,s.vz,s.phase],[[0,17,0],.27,24,-24,2.1])
    assert.equal(r.tick(.1),.35)
    assert.ok(Math.abs(r.tick(.08)-.675)<.00001)
    r.tick(.3);assert.equal(s.pulse,0)
  }
})
test('Teleport clears a tower before the first frame, including a wingtip in the adjacent cell',()=>{
  const s=bird(),roof=skyline(new Int16Array([121,110,200,170,128*60]))
  s.p.set(11,3,12)
  const r=rifts(s,roof,()=>0)
  r.shift()
  assert.ok(s.p.y>61)
  assert.equal(r.grace,.6)
  const after=s.p.y
  r.tick(.3)
  assert.ok(s.p.y>after&&s.p.y<after+4)
  r.tick(.31);assert.equal(r.grace,0)
})
test('Six swept disks work both ways, miss outside, award once, debounce recrossing',()=>{
  const s=bird(),r=rifts(s,()=>0,()=>0)
  gates.forEach(([x,y,z,radius,a],i)=>{
    const p=new V3(x+19*Math.sin(a),y,z+19*Math.cos(a))
    s.p.set(x-19*Math.sin(a),y,z-19*Math.cos(a))
    assert.equal(crossing(s.p,p),i)
    assert.equal(r.check(p),i)
    const initial=s.speed
    r.shift(i);assert.ok(s.speed>initial);assert.equal(r.check(p),-1)
    r.tick(1.5);r.shift(i)
    assert.equal(r.found.size,i+1)
    s.p.y=p.y=y+radius+.1
    assert.equal(crossing(p,s.p),-1)
  })
})
test('Tour ends over the lake in 45 seconds with two cuts at different refresh rates',()=>{
  for(const hz of [24,60,144]){
    const s=bird(),camera=new Camera(),cuts=[]
    const g=showcase(s,camera,id=>{cuts.push(id);s.modern=!s.modern},()=>1)
    for(let n=0;n<45*hz+1;n++){g.frame(1/hz);g.aim()}
    assert.deepEqual(cuts,[0,-1]);assert.equal(g.time,45);assert.equal(s.modern,false)
    assert.deepEqual(s.p,sample(45));assert.ok(Number.isFinite(camera.rotation.y))
  }
})
test('Packed city clears the whole rail and covers the top of every hero model',()=>{
  const mesh=gunzipSync(readFileSync(new URL('../public/modern/city.bin.gz',import.meta.url)))
  const [v,i,b]=city.bytes
  assert.equal(mesh.length,v+i+b)
  const roof=skyline(new Int16Array(Uint8Array.from(mesh.subarray(v+i)).buffer))
  for(const {box:[l,t,r,d],h,id} of city.heroes)assert.ok(roof((l+r)/2,(t+d)/2)>=h,id)
  for(let frame=714;frame<=2400;frame++){
    const {x,y,z}=sample(frame/60)
    assert.ok(y>=roof(x,z)+2,'Frame '+frame)
  }
})

test('Decoded LOD0 landmark geometry keeps millimetre steps, authored normals and panel codes',async t=>{
  const {MeshoptDecoder:decoder}=await import('meshoptimizer/decoder')
  await decoder.ready
  const raw=readFileSync(new URL('../public/modern/city.bin.gz',import.meta.url))
  assert.ok(raw.length+JSON.stringify(city).length<35e6)
  const mesh=gunzipSync(raw),{stride,nv,ni,bytes:[v,i]}=city
  assert.equal(stride,16)
  const vertices=new Uint8Array(nv*stride),indices=new Uint32Array(ni)
  decoder.decodeVertexBuffer(vertices,nv,stride,mesh.subarray(0,v))
  decoder.decodeIndexBuffer(new Uint8Array(indices.buffer),ni,4,mesh.subarray(v,v+i))
  const q=new Int16Array(vertices.buffer),codes=new Set()
  let collapsed=0,base=0,triangles=0,worst=0,nonzero=0
  for(const [id,h] of city.heroes.entries()){
    worst=Math.max(worst,...h.extent.map(x=>x/65535))
    const [,,,at,n]=city.batches[id]
    assert.equal(n,h.triangles*3)
    for(let j=base;j<base+h.vertices;j++){
      assert.equal(q[8*j+3],-1-id)
      codes.add(q[8*j+7])
      if(q[8*j+6])nonzero++
    }
    for(let j=at;j<at+n;j+=3){
      const a=indices[j]*8,b=indices[j+1]*8,c=indices[j+2]*8
      const x=q[b]-q[a],y=q[b+1]-q[a+1],z=q[b+2]-q[a+2]
      const u=q[c]-q[a],v=q[c+1]-q[a+1],w=q[c+2]-q[a+2]
      if(y*w===z*v&&z*u===x*w&&x*v===y*u)collapsed++
      triangles++
    }
    base+=h.vertices
  }
  t.diagnostic(JSON.stringify({triangles,collapsed,worst,nonzero,panels:codes.size}))
  assert.equal(triangles,926395)
  assert.ok(collapsed<=150&&worst<=.0046)
  assert.ok(nonzero>1e6)
  assert.deepEqual([...codes].sort((a,b)=>a-b),[-7,-6,-5,-3,-2,-1,0,1,40,50,52,60])
  assert.equal(city.heroes.filter(h=>h.material).length,44)
})
