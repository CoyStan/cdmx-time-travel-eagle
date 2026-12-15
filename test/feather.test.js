import test from 'node:test'
import assert from 'node:assert/strict'
import {pinions,rectrices} from '../scripts/raptor/pennon.mjs'
import {flightDetail} from '../src/native/flight-detail.js'
import {STRIDE} from '../src/native/materials.js'
import {supportSamples,terminalSamples} from '../scripts/raptor/support.mjs'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'

const springs=[]
const wings=pinions(springs),tail=rectrices(springs)
const get=(a,i)=>[a.getX(i),a.getY(i),a.getZ(i)]
const distance=(p,i,j)=>Math.hypot(...get(p,i).map((x,k)=>1000*(x-get(p,j)[k])))

test('A parted vane converges at the fork and stays open in both full and chase views',()=>{
  for(const [name,g] of Object.entries({wings,tail})){
    const {position,layer,uv}=g.attributes
    const {grids,clefts}=g.userData
    const m={behavior:1,grids,clefts,nv:position.count,v:0}
    const data=new Uint8Array(m.nv*STRIDE)
    for(let i=0;i<m.nv;i++)data[STRIDE*i+27]=layer.getX(i)
    const {extra,index}=flightDetail({models:{[name]:m}},data)
    const {e,ne}=extra[name+'_1']
    const levels=[g.index.array,index.subarray(e,e+ne)]
    const edges=levels.map(indices=>{
      const set=new Set()
      for(let i=0;i<indices.length;i+=3){
        const a=indices[i],b=indices[i+1],c=indices[i+2]
        for(const [x,y] of [[a,b],[b,c],[c,a]]){
          if(Math.abs(x-y)>1)set.add(Math.min(x,y)*m.nv+Math.max(x,y))
        }
      }
      return set
    })
    let at=0,total=0
    for(let j=0;j<grids.length;j+=2){
      const w=Math.abs(grids[j]),h=grids[j+1]
      const cut=clefts[j/2]
      if(cut){
        total++
        const [row,lateral]=cut
        const midpoint=at+row*(w+1)+w/2
        const tip=midpoint+w/2*Math.sign(lateral)
        const joint=midpoint+lateral
        const gap=distance(position,tip,tip+w+1)
        const base=distance(position,joint,joint+w+1)
        assert.ok(gap>1&&gap<21,'Split width in mm '+gap)
        assert.ok(base<.001,'Gap at fork '+base)
        const first=Math.floor((1-uv.getY(at))*4)
        for(let x=0;x<=w;x++){
          let last=-1
          for(let y=0;y<=h;y++){
            const st=(1-uv.getY(at+y*(w+1)+x))*4
            assert.equal(Math.floor(st),first,'Atlas tile crossing at grid '+j/2)
            assert.ok(st>=last-1.e-6,'Reversed chord on grid '+j/2+' row '+y)
            last=st
          }
        }
        for(const set of edges){
          const linked=x=>set.has(x*m.nv+(x+w+1))
          assert.ok(linked(midpoint),'Shaft detached')
          assert.ok(linked(joint),'Lips unjoined')
          assert.ok(!linked(tip),'Outer margin sewn together')
        }
      }
      at+=(w+1)*(h+1)
    }
    assert.equal(total,name==='wings'?14:3)
  }
})

test('Compliant margins clear the gameplay shaft and stop before its wake contacts',()=>{
  for(const g of [wings,tail]){
    const {cluster,dye}=g.attributes
    const {grids}=g.userData
    let at=0,covered=0
    for(let j=0;j<grids.length;j+=2){
      const m=Math.abs(grids[j]),n=grids[j+1]
      if(m===16&&n>=46){
        covered++
        for(let y=0;y<=n;y++){
          const idx=at+y*(m+1)+m/2
          assert.equal(dye.getX(idx),0)
          assert.equal(cluster.getX(idx),0)
        }
        for(const edge of [0,m]){
          const id=cluster.getX(at+(m+1)*Math.round(.614*n)+edge)-1
          assert.equal(Math.abs(springs[id][7]),g===wings?7:8)
          const joint=springs[id][12]
          if((joint>=19&&joint<=25)||(joint>=44&&joint<=50)){
            for(let row=n;1-(1-row/n)**1.617>=.911;row--){
              assert.equal(cluster.getX(at+(m+1)*row+edge),0)
            }
          }
        }
      }
      at+=(m+1)*(n+1)
    }
    assert.equal(covered,g===wings?54:12)
  }
})

test('Flight probes stay on the load-bearing structures in the installed art',()=>{
  const raw=gunzipSync(readFileSync('public/art/sculpt.bin.gz'))
  const size=raw.readUInt32LE()
  const {models}=JSON.parse(raw.toString('utf8',4,size+4))
  assert.deepEqual(wings.userData.shafts,models.wings.shafts)
  assert.deepEqual(supportSamples(pinions([],true)),models.wings.contact)
  const {position,skinIndex,skinWeight}=rectrices([],true).attributes
  assert.deepEqual(terminalSamples(position,skinIndex,skinWeight,58),models.wings.tail)
})
