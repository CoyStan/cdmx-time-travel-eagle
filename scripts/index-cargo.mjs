// Recreate the vertex boundaries of the harvest. Confirm positions and
// indexed faces against each shipped mesh before writing runtime labels.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {cargoLayout} from './scenery/acalli.mjs'
import {STRIDE} from '../src/native/materials.js'
const bytes=gunzipSync(readFileSync('public/art/sculpt.bin.gz')),size=bytes.readUInt32LE(0)
const {models,nv}=JSON.parse(bytes.toString('utf8',4,4+size))
const raw=bytes.subarray((size+7)&~3)
// Reduced levels recalculate their edge distances.
const vertex=k=>raw.toString('latin1',k*STRIDE,k*STRIDE+36)
const short=x=>Math.round(x*1e4)/1e4
const {min,max}=Math
const library=[],report=[]
function encode(data){
  const ranges=[]
  for(let i=0;i<data.length;){
    const v=data[i]
    let n=1
    while(n+i<data.length&&data[n+i]===v)n++
    i+=n
    ranges.push(v)
    while(n>127){ranges.push(128|(n&127));n>>=7}
    ranges.push(n)
  }
  return Buffer.from(ranges).toString('base64')
}
for(let kind=0;kind<9;kind++){
  const prefix='dugout'+kind
  const full=models[prefix+0],{geometry,cuts}=cargoLayout(kind)
  const p=geometry.attributes.position.array,tri=geometry.index.array
  assert.ok(p.length<=3*full.nv)
  for(let j=0;j<p.length;j++){
    const k=full.v+Math.floor(j/3)
    assert.equal(raw.readFloatLE(k*STRIDE+4*(j%3)),p[j],prefix+' vertex '+j/3)
  }
  const ids=new Uint8Array(full.nv),parts=[]
  for(let j=0;j<cuts.length-1;j++){
    const [start,name]=cuts[j]
    if(!name)continue
    const low=[Infinity,Infinity,Infinity],high=low.map(()=>-Infinity)
    // Fibres wrapped round the reeds and shoulder slings on the big
    // jars leave with their load. Pegs and deck knots stay on the rail.
    const owner=name==='binding'?'bundle':name==='sling'?'jar':null
    const id=owner?parts.findLastIndex(p=>p[0]===owner)+1:parts.length+1
    assert.ok(id>0&&id<=255)
    for(let n=start;n<cuts[j+1][0];n++){
      const k=tri[n]
      assert.ok(!ids[k]||ids[k]===id)
      ids[k]=id
      for(let t=0;t<3;t++){
        low[t]=min(low[t],p[k*3+t])
        high[t]=max(high[t],p[k*3+t])
      }
    }
    const center=low.map((x,i)=>short((x+high[i])*.5))
    const extents=low.map((x,i)=>short((high[i]-x)*.5))
    assert.ok(center.every(Number.isFinite)&&extents.every(x=>x>0))
    if(!owner)parts.push([name,...center,...extents])
  }
  const match=new Map()
  for(let i=0;i<ids.length;i++){
    if(!ids[i])continue
    const key=vertex(full.v+i),old=match.get(key)
    match.set(key,old!==undefined&&old!==ids[i]?-1:ids[i])
  }
  const layers=[]
  for(let lod=0;lod<4;lod++){
    const m=models[prefix+lod],v=lod?new Uint8Array(m.nv):ids
    const faces=new Uint32Array(raw.buffer,raw.byteOffset+nv*STRIDE+m.e*4,m.ne)
    if(lod){
      // The simplifier selects original vertices. Propagate labels
      // across shared edges to disambiguate coincident stem roots.
      for(let i=0;i<m.nv;i++)v[i]=max(0,match.get(vertex(m.v+i))||0)
      for(let repeat=0;repeat<4;repeat++)for(let i=0;i<faces.length;i+=3){
        const a=faces[i],b=faces[i+1],c=faces[i+2],id=v[a]||v[b]||v[c]
        if(!id)continue
        if(!v[a])v[a]=id
        if(!v[b])v[b]=id
        if(!v[c])v[c]=id
      }
    }
    let mixed=0,tagged=0,used=0
    for(let i=0;i<faces.length;i+=3){
      const a=v[faces[i]],b=v[faces[i+1]],c=v[faces[i+2]]
      if(a!==b||a!==c)mixed++
    }
    for(let i=0;i<v.length;i++){
      if(v[i])tagged++
      if(raw.readInt16LE((m.v+i)*STRIDE+30)!==0)used++
    }
    const encoded=encode(v)
    report.push({kind,lod,parts:parts.length,vertices:m.nv,tagged,mixed,used,encoded:encoded.length})
    layers.push([m.nv,encoded])
  }
  library.push({parts,layers})
}
console.table(report)
assert.ok(report.every(x=>!x.mixed&&x.tagged>0&&x.used===0))
const file='src/native/cargo-parts.js'
const lines=['// Generated from local art by scripts/index-cargo.mjs.',
  '// Parts are [type, centre x/y/z, half widths x/y/z]. Each level',
  '// has its vertex count and a stream of (byte ID, varint run length).',
  'export const cargoParts=[']
for(const {parts,layers} of library){
  lines.push('  {parts:[')
  for(const q of parts)lines.push('    '+JSON.stringify(q)+',')
  lines.push('  ],layers:[')
  for(const q of layers)lines.push('    '+JSON.stringify(q)+',')
  lines.push('  ]},')
}
const code=lines.concat(']','').join('\n')
if(process.argv.includes('--write'))writeFileSync(file,code)
else assert.equal(readFileSync(file,'utf8'),code)
console.log('Validated',report.length,'meshes,',library.reduce((n,b)=>n+b.parts.length,0),'parts,',code.length,'bytes')
