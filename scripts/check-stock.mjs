// Check the triangle seams of all three/four tiers against the original
// artist stream. Then turn a real market collision into the poses and
// masks that the game uploads, including the neighbouring, intact lots.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {STRIDE} from '../src/native/materials.js'
import {stockGeometry} from '../src/native/stock.js'
import {stockParts} from '../src/native/stock-parts.js'
import {field} from './flight-lines.mjs'
import {support} from '../src/native/clearance.js'
import {launches} from '../src/native/courses.js'
const {abs,min,max,hypot}=Math
const fixed=x=>+x.toFixed(7)
function testSeams(){
  const bytes=gunzipSync(readFileSync('public/art/sculpt.bin.gz')),size=bytes.readUInt32LE(0)
  const pack=JSON.parse(bytes.toString('utf8',4,size+4))
  const raw=bytes.subarray((size+7)&~3)
  const v=raw.subarray(0,pack.nv*STRIDE)
  const elements=new Uint32Array(raw.buffer,raw.byteOffset+v.byteLength,pack.ne)
  const base=pack.nv+1000
  const snapshots=[]
  for(const [name,form] of Object.entries(stockParts))for(const [suffix] of form.layers){
    const m=pack.models[name+suffix]
    const copy=Buffer.from(v.subarray(m.v*STRIDE,(m.v+m.nv)*STRIDE))
    snapshots.push({name,suffix,m,form,copy,faces:elements.slice(m.e,m.e+m.ne)})
  }
  const extra=stockGeometry(pack,v,elements,base)
  const seam=Buffer.from(extra.buffer)
  let faces=0,detached=0,shards=0,vertices=0
  for(const {name,suffix,m,form,copy,faces:reference} of snapshots){
    for(let i=0;i<m.ne;i+=3){
      let tag=-1
      for(let j=i;j<i+3;j++){
        const a=reference[j],b=m.v+elements[m.e+j]
        const src=b>=base?seam:v
        const k=(b>=base?b-base:b)*STRIDE
        assert.ok(b>=base||b>=m.v&&b<m.v+m.nv)
        const q=src.readInt16LE(k+34)
        if(tag===-1)tag=q
        assert.equal(tag,q,name+suffix+' mixed face '+i/3)
        assert.ok(src.subarray(k,k+34).equals(copy.subarray(STRIDE*a,STRIDE*a+34)))
        assert.ok(src.subarray(k+36,k+STRIDE).equals(copy.subarray(STRIDE*a+36,STRIDE*(a+1))))
        vertices++
      }
      faces++
      if(!tag)continue
      const id=(tag&511)-1,owner=tag>>9
      assert.equal(form.parts[id][0],owner)
      detached++
      if(form.parts[id][1]==='clay')shards++
    }
  }
  return {meshes:snapshots.length,faces,vertices,detached,clayFaces:shards,seamVertices:seam.length/STRIDE}
}
function testField(args){
  const {city,scene,stage,s,run,camera,ground}=field({cast:true})
  const {pack}=scene
  const sites=city.stock.sites
  let tablets=0,groups=0,layers=0
  const names=new Set()
  for(const {label,layers:n,id,form} of sites){
    const model=stockParts[label]
    names.add(label)
    assert.equal(n,model.layers.length)
    for(let i=0;i<n;i++){
      const mesh=pack.models[label+model.layers[i][0]]
      assert.equal(stage.bounds[8*(id+i)+6],mesh.id)
      assert.equal(stage.values[(id+i)*20+17],0)
      assert.equal(stage.values[(id+i)*20+18],0)
      assert.ok(id+i<scene.permanent)
      layers++
    }
    if(label.startsWith('trade_bay'))tablets++
    groups+=form.groups.length
  }
  assert.equal(names.size,19)
  assert.equal(tablets,city.booths.length)
  assert.ok(sites.length>=6400)
  const launch=launches[args[0]]?args.shift():'market'
  const [t=0,turn=launch==='market'?34/60:0,steer=-1,fps=30,release=launch==='market'?3:0,hold=launch==='market'?3:1.4]=args.map(Number)
  const states=new Map(),output=[]
  const data=run({start:launches[launch],duration:2.3,plunge:true,fps,
    input:x=>({stoop:true,tuck:x<release-1e-6,vertical:x<hold-1e-6?-1:0,steer:x>=t-1e-6&&x<t+turn-1e-6?steer:0}),
    after(){
      scene.damage(s,camera.position,1/fps)
      if(s.damage.size){
        const list=[...s.damage.values()]
        for(const {site,mask} of list){
          const {id,layers}=site
          for(let k=id;k<id+layers;k++){
            const ptr=stage.values[k*20+18],shown=stage.values[k*20+17]
            assert.ok(shown<=mask&&ptr>=stage.count)
            assert.ok(ptr+site.form.parts.length*2<=stage.values.length/20)
            for(const part of site.form.parts){
              if(!(shown&(1<<part.group)))continue
              const j=(ptr+2*part.id)*20
              for(let o=j;o<=j+20;o+=20){
                const type=stage.values[o+12]
                assert.ok([0,1,-1,2,3].includes(type))
                if(type>1){
                  const ptr=stage.values[o+13]
                  assert.ok(ptr>=stage.count&&ptr+16<stage.values.length/20)
                  assert.ok(Number.isFinite(stage.values[o+14])&&Number.isFinite(stage.values[o+15]))
                  for(let i=0;i<=16;i+=2){
                    assert.equal(stage.values[(ptr+i)*20+12],1)
                    assert.ok(stage.values.subarray((ptr+i)*20,(ptr+i)*20+12).every(Number.isFinite))
                  }
                }
                if(stage.values[o+12]!==1)continue
                for(let d=0;d<3;d++){
                  const a=stage.values[o+d],b=stage.values[o+d+4],c=stage.values[o+d+8]
                  const len=[site.w,site.h,site.d][d]
                  assert.ok(abs(hypot(a,b,c)-len)<.0001)
                  assert.ok(Number.isFinite(stage.values[o+d*4+3]))
                }
              }
            }
          }
          states.set(id,site)
        }
      }
    }})
  assert.ok(s.shards>0,'No clay contact')
  const solids=[]
  for(const {site,groups} of s.damage.values()){
    const {id,form}=site
    const {p,faces}=form
    city.stock.query(solids,site.x,site.y,site.z,1)
    assert.ok(solids.some(b=>b.site===site))
    let maxGap=0,hover=0,hits=0,water=0,frames=0,maxSlide=0
    ground.cover.query(solids,site.x,site.y,site.z,12)
    const e={elapsed:s.elapsed+10,damage:s.damage}
    scene.reset();scene.damage(e,{x:site.x,y:site.y,z:site.z},1/fps)
    const ptr=stage.values[id*20+18],v=stage.values
    for(const group of groups)if(group)for(const f of group.items){
      if(!f)continue
      const part=f.part,k=(ptr+2*part.id)*20
      assert.ok(f.arcs.every(a=>Object.values(a).every(Number.isFinite)))
      assert.ok(f.arcs.length<=6)
      frames+=f.arcs.length
      assert.ok(f.end.time<4.2&&f.end.time>0)
      if(f.water){water++;continue}
      let bottom=Infinity
      for(let i=part.start;i<part.end;i++){
        const j=faces[i]*3
        const y=v[k+4]*p[j]+v[k+5]*p[j+1]+v[k+6]*p[j+2]+v[k+7]
        bottom=min(bottom,y)
      }
      const expected=f.end.y-f.shape.y
      const floor=support(solids,f.end.x+f.end.vx/f.end.drag,f.end.y+.062,f.end.z+f.end.vz/f.end.drag)
      hover=max(hover,abs(floor-bottom))
      if(abs(floor-bottom)>.005)console.error(id,part.kind,part.id,'gap',fixed(bottom-floor),'floor',floor,'contact',f.end.x,f.end.z,'final',f.end.x+f.end.vx/f.end.drag,f.end.z+f.end.vz/f.end.drag)
      maxGap=max(maxGap,abs(bottom-expected))
      maxSlide=max(maxSlide,hypot(f.end.x-f.arcs[0].x,f.end.z-f.arcs[0].z))
      hits++
    }
    assert.ok(maxGap<.005)
    assert.ok(hover<.005)
    output.push({id,label:site.label,grounded:hits,water,arcs:frames,gap:fixed(maxGap),hover:fixed(hover),travel:fixed(maxSlide)})
  }
  // Simulate exiting replay before the strike and restarting. Every
  // tier should recover the precise original transform and culling size.
  scene.reset();scene.damage({},camera.position,0)
  for(const {id,layers,radius} of states.values())for(let i=id;i<id+layers;i++){
    assert.equal(stage.values[20*i+17],0)
    assert.equal(stage.values[20*i+18],0)
    assert.equal(stage.bounds[i*8+3],radius)
  }
  return {sites:sites.length,groups,tables:tablets,layers,output,events:data.events.map(e=>[e.kind,fixed(e.at),e.material,e.shards,e.label])}
}
const test=process.argv[2]
const summary={}
if(test!=='field')summary.seams=testSeams()
if(test!=='seams')summary.city=testField(process.argv.slice(3))
console.log(JSON.stringify(summary,null,2))
