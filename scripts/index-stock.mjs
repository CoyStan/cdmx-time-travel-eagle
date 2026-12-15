// Label the original city goods. A table, its pots and the contents of
// each basket remain one draw at every distance. Duplicate vertices only
// along fracture lines. Neither the art archive nor the meshes on disk
// are edited. All indices below are local to the corresponding mesh.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {stockLayout} from './scenery/goods.mjs'
import {bayLayout} from './scenery/tianguis.mjs'
import {STRIDE} from '../src/native/materials.js'
import {random} from '../src/native/math.js'
const {abs,min,max,cos,sin,hypot,PI,floor}=Math
const bytes=gunzipSync(readFileSync('public/art/sculpt.bin.gz')),len=bytes.readUInt32LE(0)
const {models,nv}=JSON.parse(bytes.toString('utf8',4,len+4))
const raw=bytes.subarray((len+7)&~3)
const fixed=n=>Math.round(1e4*n)/1e4
const vertex=k=>raw.toString('latin1',k*STRIDE,k*STRIDE+36)
const indices=m=>new Uint32Array(raw.buffer,raw.byteOffset+nv*STRIDE+m.e*4,m.ne)
const forms={},report=[]
const least=()=>[Infinity,Infinity,Infinity],greatest=()=>[-Infinity,-Infinity,-Infinity]
const box=()=>({lo:least(),hi:greatest()})
const measure=({lo,hi})=>[...lo.map((a,i)=>fixed((a+hi[i])*.5)),...lo.map((a,i)=>fixed((hi[i]-a)*.5))]
function include(b,p,j=0){
  for(let i=0;i<3;i++){
    b.lo[i]=min(b.lo[i],p[j+i])
    b.hi[i]=max(b.hi[i],p[j+i])
  }
}
function runs(tags){
  const data=[]
  function emit(v){
    while(v>127){data.push(128|(v&127));v>>>=7}
    data.push(v)
  }
  for(let i=0;i<tags.length;){
    const id=tags[i]
    let n=1
    while(n+i<tags.length&&tags[n+i]===id)n++
    emit(id);emit(n)
    i+=n
  }
  return Buffer.from(data).toString('base64')
}

// Sites on the floor, belly, shoulders and rim. Inner and outer glaze
// travel together. Several breaks run across the lip or into a handle.
function sherds(r,h,rng){
  const sites=[]
  const tall=h/r>1.26
  const w=min(1.04,max(.59,r*3.16))
  const rings=tall?[[.11,.51,3],[.4,.882,7],[.728,.772,5],[.968,.516,5]]:
    [[.13,.38,3],[.61,.78,5],[.9,.916,4]]
  for(const [y,k,n] of rings){
    const spin=2*PI*rng(),count=max(2,Math.round(n*w))
    for(let i=0;i<count;i++){
      const angle=spin+(i+.381*rng())*2*PI/count
      sites.push([sin(angle)*k*r,(y+(rng()-.5)*.21)*h,cos(angle)*k*r])
    }
  }
  return sites
}

for(const [name,count] of [['jar',6],['produce',5],['flower',3],['bay',5]])for(let index=0;index<count;index++){
  const label='trade_'+name+index,full=models[label]
  const regions=[],groups=[],parts=[],rng=random(91618+117*index+name.length)
  function watch(g){
    let owner=-1,last
    g.stock=(kind,at,r,h)=>{
      if(!kind){owner=-1;last=null;regions.push([g.index.length,null]);return}
      // Stacked shallow dishes break as one pile. The separate bodies
      // of each pot still receive their own irregular fracture pattern.
      if(!last||kind!=='clay'||last.kind!==kind||
        hypot(last.at[0]-at[0],last.at[2]-at[2])>.043||abs(at[1]-last.at[1])>.104){
        owner=groups.length
        const hanging=kind==='curtain'||kind==='strand'||kind==='cord'
        groups.push({kind,...box(),n:0,pivot:hanging?[...at,h].map(fixed):[]})
      }
      last={kind,at,r,h}
      regions.push([g.index.length,{...last,owner}])
    }
    g.load=kind=>{
      if(owner>=0)regions.push([g.index.length,{kind,owner}])
    }
  }
  const geometry=name==='bay'?bayLayout(index,watch):stockLayout(name,index,watch)
  const p=geometry.attributes.position.array,f=geometry.index.array,faces=indices(full)
  regions.push([f.length,null])
  assert.equal(f.length,faces.length,label+' triangles')
  assert.equal(p.length,3*full.nv,label+' vertices')
  for(let i=0;i<p.length;i++){
    const v=raw.readFloatLE(STRIDE*(full.v+floor(i/3))+4*(i%3))
    assert.equal(v,p[i],label+' vertex '+i/3)
  }
  for(let i=0;i<f.length;i++)assert.equal(f[i],faces[i],label+' index '+i)
  const ids=new Uint16Array(f.length/3),lookup=new Map()
  const point=[0,0,0]
  function add(owner,kind){
    const id=parts.length+1
    parts.push({owner,kind,...box()})
    return id
  }
  for(let j=0;j<regions.length-1;j++){
    const [start,r]=regions[j],end=regions[j+1][0]
    if(!r||start===end)continue
    assert.equal(start%3+end%3,0)
    const {owner,kind,at}=r,g=groups[owner]
    const sites=kind==='clay'?sherds(r.r,r.h,rng):null
    const shards=[]
    const whole=sites?0:add(owner,kind)
    for(let i=start;i<end;i+=3){
      const [u,v,w]=[f[i],f[i+1],f[i+2]]
      for(let a=0;a<3;a++)point[a]=(p[3*u+a]+p[3*v+a]+p[3*w+a])/3
      let id=whole
      if(sites){
        const x=point[0]-at[0],y=point[1]-at[1],z=point[2]-at[2]
        let dist=Infinity,which=0
        for(let l=0;l<sites.length;l++){
          const [a,b,c]=sites[l]
          const d=(x-a)**2+(y-b)**2+(z-c)**2
          if(d<dist){which=l;dist=d}
        }
        id=shards[which]??=add(owner,'clay')
      }
      ids[i/3]=id
      g.n++
      for(const k of [u,v,w]){
        include(g,p,k*3);include(parts[id-1],p,k*3)
        const key=vertex(full.v+k)
        if(!lookup.has(key))lookup.set(key,id)
      }
    }
  }
  assert.ok(groups.length<=24&&parts.length<=511,label+' '+groups.length+' groups, '+parts.length+' parts')
  const layers=[]
  for(const tail of name==='bay'?['','_mid','_low','_small']:['','_mid','_small']){
    const m=models[label+tail],tri=indices(m)
    const tag=tail?new Uint16Array(m.ne/3):ids
    let used=0,tagged=0,known=0
    const base=new Uint16Array(m.nv),seams=new Set()
    const mapped=new Uint16Array(m.nv)
    for(let i=0;i<m.nv;i++){
      const j=m.v+i
      if(raw.readInt16LE(STRIDE*j+34))used++
      mapped[i]=lookup.get(vertex(j))||0
      if(mapped[i])known++
    }
    for(let i=0;i<tri.length;i+=3){
      const a=tri[i],b=tri[i+1],c=tri[i+2]
      if(tail){
        const x=mapped[a],y=mapped[b],z=mapped[c]
        tag[i/3]=x===y||x===z?x:y===z?y:x||y||z
      }
      const id=tag[i/3]
      if(id)tagged++
      for(const k of [a,b,c]){
        if(!base[k])base[k]=id+1
        else if(base[k]!==id+1)seams.add(512*k+id)
      }
    }
    const code=runs(tag)
    report.push({name:label+tail,vertices:m.nv,known,groups:groups.length,parts:parts.length,tagged,
      faces:tag.length,used,seams:seams.size,encoded:code.length})
    layers.push([tail,m.nv,tag.length,seams.size,code])
  }
  const row=g=>[g.kind,...measure(g)]
  assert.ok(groups.every(g=>g.n>0&&measure(g).every(Number.isFinite)))
  forms[label]={groups:groups.map(q=>[...row(q),...q.pivot]),parts:parts.map(q=>[q.owner,...row(q)]),layers}
}
console.table(report)
const sum=k=>report.reduce((n,p)=>n+p[k],0)
assert.equal(sum('used'),0)
assert.ok(report.every(q=>q.tagged>0))
const path='src/native/stock-parts.js'
const lines=['// Generated by scripts/index-stock.mjs from the original local meshes.',
  '// Group bounds are centre and half widths. Parts carry their group ID.',
  '// Layers contain vertex, face and seam counts and varint face runs.',
  'export const stockParts={']
for(const [key,{groups,parts,layers}] of Object.entries(forms)){
  lines.push('  '+key+':{groups:[')
  for(const row of groups)lines.push('    '+JSON.stringify(row)+',')
  lines.push('  ],parts:[')
  for(const row of parts)lines.push('    '+JSON.stringify(row)+',')
  lines.push('  ],layers:[')
  for(const row of layers)lines.push('    '+JSON.stringify(row)+',')
  lines.push('  ]},')
}
const code=lines.concat('}','').join('\n')
if(process.argv.includes('--write'))writeFileSync(path,code)
else assert.equal(readFileSync(path,'utf8'),code)
console.log('Checked',report.length,'meshes,',sum('tagged'),'free faces,',sum('seams'),'seam vertices,',code.length,'bytes')
