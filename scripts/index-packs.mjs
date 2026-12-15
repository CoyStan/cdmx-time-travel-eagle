// Give each ear of maize (including its leaves), tied roll and bowl a
// register on the original rig. The only new corners are along cracks.
// Reconstruct just the supplies, using the shipped bind-space joints.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {provisions} from './people/provisions.mjs'
import {STRIDE} from '../src/native/materials.js'
import {groupSurfaces} from '../src/native/levels.js'
import {restingShape} from '../src/native/scatter.js'

const {sin,cos,PI,max,min}=Math
const bytes=gunzipSync(readFileSync('public/art/sculpt.bin.gz'))
const n=bytes.readUInt32LE(0)
const {models,performers,nv,ne}=JSON.parse(bytes.toString('utf8',4,n+4))
const raw=bytes.subarray((n+7)&~3)
const faces=new Uint32Array(raw.buffer,raw.byteOffset+nv*STRIDE,ne)
groupSurfaces(models,raw,faces)
const key=(b,i)=>b.toString('latin1',i,i+12)
const box=()=>({lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]})
const round=f=>+f.toFixed(5)
function include(q,p,k=0){
  for(let a=0;a<3;a++){
    q.lo[a]=min(q.lo[a],p[k+a])
    q.hi[a]=max(q.hi[a],p[k+a])
  }
}
function bounds(q){
  const r=[...q.lo.map((v,i)=>(q.hi[i]+v)/2),...q.lo.map((v,i)=>(q.hi[i]-v)/2)].map(round)
  assert.ok(r.every(Number.isFinite))
  return r
}
function labelStream(ids){
  const runs=[]
  for(let i=0;i<ids.length;){
    const value=ids[i],start=i++
    while(ids[i]===value)i++
    runs.push(value)
    let n=i-start
    while(n>127){runs.push(128|(n&127));n>>>=7}
    runs.push(n)
  }
  return Buffer.from(runs).toString('base64')
}

function supply(type){
  const joints=performers[type].map(([x,y,z])=>({x,y,z}))
  const goods=[],parts=[],cuts=new Map()
  const at=new Map()
  function item(kind,k){
    const id=goods.findIndex(g=>g.kind===kind&&g.k===k)
    if(id!==-1)return goods[id]
    const q={kind,k,number:goods.length,...box()}
    goods.push(q)
    return q
  }
  let ears=0
  const fake={
    parcel(tool,name,k){
      if(!cuts.has(tool))cuts.set(tool,[])
      const list=cuts.get(tool)
      const group=name?item(name,name==='cob'?ears++:k??0):null
      list.push([tool.index.length,group])
    },
    three(g,_layer,_tone,joint,dye){
      assert.equal(joint,2)
      const ix=g.index.array,p=g.attributes.position.array
      const b=Buffer.from(p.buffer,p.byteOffset,p.byteLength)
      let ranges=[]
      if(dye){
        const k=Math.round(-dye*9)
        if(k<4)return
        ranges=[[0,item('roll',k)]]
      }else{
        for(const [tool,labels] of cuts)if(tool.index.length===ix.length){
          ranges=labels
          cuts.delete(tool)
          break
        }
      }
      ranges.push([ix.length,null])
      for(let j=0;j<ranges.length-1;j++){
        const [start,group]=ranges[j],end=ranges[j+1][0]
        if(!group||start===end)continue
        const {number,kind}=group
        for(let i=start;i<end;i++){
          const k=ix[i],name=key(b,k*12)
          const old=at.get(name)
          assert.ok(old==null||old===number,kind+' shares a corner')
          at.set(name,number)
          include(group,p,k*3)
        }
      }
    },
    strand(){},ball(){},cloth(){}
  }
  provisions(fake,joints,type===0?0:type===6?1:2)
  assert.equal(cuts.size,0)
  for(const [i,g] of goods.entries()){
    const [x,y,z,w,h,d]=bounds(g)
    g.first=parts.length+1
    const clay=g.kind==='bowl'
    g.spots=[]
    for(let j=0;j<(clay?6:1);j++){
      const a=(j+.19*sin(j*72.25+i))*2*PI/5+i*2.71
      const bend=.68+.13*sin(j*5.3+i)
      g.spots.push(j===5?[x,y-h*.72,z]:[x+w*bend*cos(a),y+.37*h*sin(j*2.61+i),z+d*bend*sin(a)])
      parts.push({index:i,faces:[],...box()})
    }
  }
  assert.ok(parts.length<=31)
  const layers=[]
  // The distant silhouette combines the pack with its wearer. Keep a
  // separated layer while the flight of a loose piece is still visible.
  for(const lod of [0,4,1,2]){
    const name='actor'+type+lod,m=models[name]
    const ids=new Uint8Array(m.ne/3),base=new Uint8Array(m.nv),seams=new Set()
    const data=new Int16Array(m.nv),pos=new Float32Array(m.nv*3)
    const seen=new Set()
    let matched=0,tagged=0,merged=0
    for(let j=0;j<m.nv;j++){
      const k=(j+m.v)*STRIDE
      const src=key(raw,k)
      const q=at.get(src)
      const rigid=raw.readInt16LE(k+28)===3071&&raw.readInt16LE(k+30)===0&&
        raw.readInt16LE(k+32)===0&&raw.readInt16LE(k+34)===0
      data[j]=q!=null&&rigid?q:-1
      if(q!=null){
        if(!lod)assert.ok(rigid,name+' '+raw.subarray(k+28,k+36).toString('hex'))
        matched++
        seen.add(src)
        for(let a=0;a<3;a++)pos[j*3+a]=raw.readFloatLE(k+4*a)
      }
    }
    if(!lod)assert.equal(seen.size,at.size,name+' supplied positions')
    for(let j=0;j<ids.length;j++){
      const i=m.e+j*3
      const a=faces[i],b=faces[i+1],c=faces[i+2]
      const u=data[a],v=data[b],w=data[c]
      let id=0
      if(u>=0&&v>=0&&w>=0){
        const q=goods[u===w||u===v?u:v]
        if(u!==v||u!==w)merged++
        const x=(pos[a*3]+pos[b*3]+pos[c*3])/3
        const y=(pos[a*3+1]+pos[b*3+1]+pos[c*3+1])/3
        const z=(pos[a*3+2]+pos[b*3+2]+pos[c*3+2])/3
        let r=Infinity
        for(let l=0;l<q.spots.length;l++){
          const [X,Y,Z]=q.spots[l]
          const d=(x-X)**2+(y-Y)**2+(z-Z)**2
          if(d<r){r=d;id=q.first+l}
        }
        tagged++
        if(!lod){
          parts[id-1].faces.push(a,b,c)
          include(parts[id-1],pos,a*3)
          include(parts[id-1],pos,b*3)
          include(parts[id-1],pos,c*3)
        }
      }else if(u>=0||v>=0||w>=0)merged++
      ids[j]=id
      for(const k of [a,b,c]){
        if(!base[k])base[k]=id+1
        else if(base[k]!==id+1)seams.add(k*32+id)
      }
    }
    const code=labelStream(ids)
    console.log(name,m.nv,matched,tagged,merged,seams.size,code.length)
    assert.equal(merged,0)
    if(!lod)for(const part of parts){
      const [x,y,z]=bounds(part)
      const form={p:pos,faces:part.faces}
      const r=restingShape({w:1,h:1,d:1,form},{x,y,z,start:0,end:form.faces.length},true)
      part.rest=[r.pitch,r.roll,r.y].map(round)
    }
    layers.push([lod,m.nv,ids.length,seams.size,code])
  }
  return {goods:goods.map(g=>[g.kind,...bounds(g)]),parts:parts.map(p=>[p.index,...bounds(p),...p.rest]),layers}
}
const table={}
for(const k of [0,6,7])table[k]=supply(k)
const data=['// Generated by scripts/index-packs.mjs. Centre and half size in chest joint space.',
  'export const packs={']
for(const [k,{goods,parts,layers}] of Object.entries(table)){
  data.push('  '+k+':{goods:[')
  for(const g of goods)data.push('    '+JSON.stringify(g)+',')
  data.push('  ],parts:[')
  for(const p of parts)data.push('    '+JSON.stringify(p)+',')
  data.push('  ],layers:[')
  for(const l of layers)data.push('    '+JSON.stringify(l)+',')
  data.push('  ]},')
}
data.push('}','')
const file='src/native/pack-parts.js'
const output=data.join('\n')
if(process.argv.includes('--write'))writeFileSync(file,output)
else assert.ok(readFileSync(file,'utf8')===output,'Out of date pack labels')
