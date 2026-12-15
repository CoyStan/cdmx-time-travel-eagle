// Check every contact sample against the shipped indices. This catches
// an art revision that changes the number of rows or adds a midrib even
// when the total vertex count still fits the previous layout.
import assert from 'node:assert/strict'
import {treeTemplates} from '../../src/native/boughs.js'
import {sculpt} from './actor-stage.mjs'
import {leafAtlas} from './leaf-texture.mjs'

const {header,raw}=sculpt(),templates=treeTemplates(header,raw)
const atlas=await leafAtlas(),results=[]
for(const [type,t] of templates.entries()){
  assert.ok(t)
  let start=t.arms.length
  for(const layer of [2,3]){
    const {v,nv,e,ne}=header.models['crown'+type+layer]
    const faces=new Set()
    for(let j=e;j<e+ne;j+=3){
      const ids=[0,1,2].map(i=>raw.readUInt32LE(40*header.nv+4*(j+i)))
      faces.add(ids.sort((a,b)=>a-b).join(','))
    }
    let samples=0,clear=0,count=0
    const n=t.points[start].strip.length
    for(let j=0;j<nv;j+=n){
      const {pattern:p,strip}=t.points[start++]
      assert.equal(strip.length,n)
      const uv=[]
      for(let i=0;i<n;i++){
        const k=(v+j+i)*40
        assert.deepEqual(strip[i].slice(0,3),[0,4,8].map(h=>raw.readFloatLE(k+h)))
        uv.push([raw.readFloatLE(k+16),raw.readFloatLE(k+20)])
      }
      const used=new Set()
      for(let i=0;i<p.length;i+=6){
        const a=p[i],b=p[i+1],c=p[i+2],id=a*n*n+b*n+c
        if(!used.has(id)){
          assert.ok(faces.has([a+j,b+j,c+j].sort((a,b)=>a-b).join(',')))
          used.add(id)
        }
        const coord=h=>atlas.width*(uv[a][h]*p[i+3]+uv[b][h]*p[i+4]+uv[c][h]*p[i+5])
        const u=coord(0),w=coord(1)
        samples++
        if(atlas.look(Math.floor(u),Math.floor(w))<.5||atlas.linear(u,w)<.539)clear++
      }
      count++
    }
    results.push({type,layer,count,n,triangles:faces.size,samples,clear})
    assert.equal(clear,0)
  }
  assert.equal(start,t.points.length)
}
console.log(JSON.stringify({atlas:atlas.hash,results,samples:results.reduce((a,b)=>a+b.samples,0)},null,2))
