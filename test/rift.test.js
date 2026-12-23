// @ts-check
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {project,scale,base} from '../src/rift/geo.js'
import {unpackCity,unpackBoxes} from '../src/rift/pack.js'
import {rifts,skyline,crossing,gates} from '../src/rift/space.js'
import {showcase,sample} from '../src/rift/tour.js'
import {V3,Camera} from '../src/native/math.js'

const city=JSON.parse(readFileSync(new URL('../public/modern/city.json',import.meta.url),'utf8'))
const bird=()=>({p:new V3(0,17,0),speed:24,phase:2.1,yaw:.27,vx:0,vy:0,vz:-24,elapsed:0,tuck:0,strokePower:.2,turn:0})
test('Ruins align with the summit, west canal with Bellas Artes and Jumex retains 37 m',()=>{
  assert.deepEqual(project(-99.131434,19.434927),[0,-49])
  assert.equal(city.heroes.length,303)
  assert.equal(city.stats.replacements,636)
  const ids=new Set(city.heroes.map(h=>h.id))
  assert.equal(ids.size,303)
  for(const id of ['edificio_tehuacan_roma','torre_chapultepec_uno_r509'])assert.ok(!ids.has(id))
  for(const id of ['hotel_geneve_zona_rosa','estadio_harp_helu','utopia_meyehualco_iztapalapa','torre_bbva','estadio_azteca'])assert.ok(ids.has(id))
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
test('Packed city clears the whole rail and covers the top of every hero model',async()=>{
  const {MeshoptDecoder:decoder}=await import('meshoptimizer/decoder')
  await decoder.ready
  const mesh=gunzipSync(readFileSync(new URL('../public/modern/city.bin.gz',import.meta.url)))
  const [p,v,i,b]=city.bytes
  assert.equal(mesh.length,p+v+i+b)
  const boxes=unpackBoxes(decoder,city,mesh),roof=skyline(boxes)
  // The final box is the Zócalo flagpole. All other non-hero boxes
  // correspond to generic blocks and must clear the landmark footprints.
  for(const {box:[l,t,r,b],id} of city.heroes){
    for(let j=city.heroes.length*5;j<boxes.length-5;j+=5){
      if(boxes[j]<10*r&&boxes[j+2]>10*l&&boxes[j+1]<10*b&&boxes[j+3]>10*t)
        assert.fail('Overlapping block at '+id)
    }
  }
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
  assert.ok(raw.length<25_000_000)
  const mesh=gunzipSync(raw),{stride,nv,ni}=city
  assert.equal(stride,16)
  assert.ok(nv*stride<=256*1024*1024&&ni*4<=256*1024*1024)
  const vertices=new Uint8Array(nv*stride),indices=new Uint32Array(ni)
  unpackCity(decoder,city,mesh,vertices,new Uint8Array(indices.buffer))
  const q=new Int16Array(vertices.buffer),oct=new Int8Array(vertices.buffer),codes=new Set()
  let start=0,page=0,triangles=0,worst=0
  for(const [id,h] of city.heroes.entries()){
    const [,,,at,n]=city.batches[id]
    assert.equal(n,h.triangles*3)
    const pos=new Float64Array(h.vertices*3),normal=new Float64Array(h.vertices*3)
    let ground=Infinity
    for(let j=0;j<h.vertices;j++){
      const k=(start+j)*8
      const transform=h.pages[-q[k+3]-1-page]
      assert.ok(transform,h.id)
      worst=Math.max(worst,transform[3])
      for(let a=0;a<3;a++)pos[3*j+a]=transform[a]+(q[k+a]+32768)*transform[3]
      ground=Math.min(ground,pos[3*j+1])
      codes.add(q[k+7])
      let x=oct[2*k+12],y=oct[2*k+13],z=127-Math.abs(x)-Math.abs(y)
      if(z<0){x+=Math.sign(x)*z;y+=Math.sign(y)*z}
      const len=Math.hypot(x,y,z)
      normal[3*j]=x/len;normal[3*j+1]=y/len;normal[3*j+2]=z/len
    }
    assert.equal(ground,0,h.id)
    for(let j=at;j<at+n;j+=3){
      const a=(indices[j]-start)*3,b=(indices[j+1]-start)*3,c=(indices[j+2]-start)*3
      const x=pos[b]-pos[a],y=pos[b+1]-pos[a+1],z=pos[b+2]-pos[a+2]
      const u=pos[c]-pos[a],v=pos[c+1]-pos[a+1],w=pos[c+2]-pos[a+2]
      const X=y*w-z*v,Y=z*u-x*w,Z=x*v-y*u
      assert.ok(X||Y||Z,h.id)
      const dot=X*(normal[a]+normal[b]+normal[c])+Y*(normal[a+1]+normal[b+1]+normal[c+1])+Z*(normal[a+2]+normal[b+2]+normal[c+2])
      assert.ok(Number.isFinite(dot)&&dot>=0,h.id)
      triangles++
    }
    start+=h.vertices;page+=h.pages.length
  }
  assert.equal(start*stride,city.bytes[0])
  const point=(i,a)=>q[8*i+a]*(a!==1&&q[8*i+3]>=16?2:1)
  for(let j=triangles*3;j<ni;j+=3){
    const a=indices[j],b=indices[j+1],c=indices[j+2]
    const x=point(b,0)-point(a,0),y=point(b,1)-point(a,1),z=point(b,2)-point(a,2)
    const u=point(c,0)-point(a,0),v=point(c,1)-point(a,1),w=point(c,2)-point(a,2)
    assert.ok(Math.min(a,b,c)>=start&&Math.max(a,b,c)<nv)
    assert.ok(y*w!==z*v||z*u!==x*w||x*v!==y*u)
  }
  t.diagnostic(JSON.stringify({triangles,worst,panels:codes.size}))
  assert.equal(triangles,4767401)
  assert.ok(worst<=.00456)
  assert.deepEqual([...codes].sort((a,b)=>a-b),[-2,-1,0,1,2,3,4])
})
