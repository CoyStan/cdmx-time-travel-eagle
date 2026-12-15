import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
import {birdBones} from '../src/native/digits.js'
import {STRIDE} from '../src/native/materials.js'
const folder=process.argv.includes('--trial')?'output/sculpt/trial/':'public/art/'
const bytes=gunzipSync(readFileSync(folder+'sculpt.bin.gz'))
const pack=JSON.parse(bytes.toString('utf8',4,4+bytes.readUInt32LE(0)))
const offset=(bytes.readUInt32LE(0)+7)&~3
const data=bytes.subarray(offset,offset+pack.nv*STRIDE)
const indices=new Uint32Array(bytes.buffer,bytes.byteOffset+offset+data.length,pack.ne)
assert.equal(bytes.length,offset+data.length+indices.byteLength)
const dialogue=gunzipSync(readFileSync(folder+'dialogue.bin.gz'))
assert.ok(dialogue.length>0&&dialogue.length%48===0)
let n=0,e=0,keyed=0
for(const [name,m] of Object.entries(pack.models)){
  assert.equal(m.v,n,name);assert.equal(m.e,e,name)
  for(let j=e;j<e+m.ne;j++)assert.ok(indices[j]<m.nv,name)
  if(/^dugout[6-8]/.test(name)){
    // No moving oar on a craft that's already tied up. Check the line
    // at each end and at least one unpinned part of the hull instead.
    const e=[0,0,0]
    for(let j=m.v;j<m.v+m.nv;j++){
      const k=STRIDE*j
      assert.notEqual(data.readInt16LE(k+28),7,name+' unexpected paddle')
      e[data.readInt8(k+15)===127?(data.readFloatLE(k+8)>0?2:1):0]++
    }
    assert(e[0]>11,name+' missing hull')
    if(name.endsWith('0')||name.endsWith('1'))assert(e[1]&&e[2],name+' loose mooring')
  }else if(name.startsWith('dugout')){
    let tip=1,handle=-3
    for(let j=e;j<e+m.ne;j+=3){
      const vertex=k=>(m.v+indices[j+k])*STRIDE
      const blade=k=>data.readInt16LE(vertex(k)+28)===7
      assert(blade(0)===blade(1)&&blade(1)===blade(2),'Paddle stitched to hull '+name)
      if(blade(0))for(let k=0;k<3;k++){
        const y=data.readFloatLE(vertex(k)+4)
        tip=Math.min(tip,y);handle=Math.max(handle,y)
      }
    }
    assert(tip< -2.03&&handle>.015,'Lost paddle profile '+name)
  }
  n+=m.nv;e+=m.ne
  const values=[0,0,0,0]
  for(let i=m.v;i<n;i++){
    const k=i*STRIDE
    for(const d of [0,4,8,16,20])assert.ok(Number.isFinite(data.readFloatLE(k+d)),name)
    if(m.behavior===1)for(const d of [28,30]){
      const joint=data.readInt16LE(k+d)
      assert(joint>=0&&joint<birdBones,'Joint out of bounds in '+name)
    }
    if(m.behavior===11&&data.readInt16LE(k+34)<0){
      const id=data.readInt16LE(k+32)+(-1-data.readInt16LE(k+34))*32768
      assert.ok(id>=0&&48*id<dialogue.length,'Invalid face key on '+name)
      assert.equal((data.readInt16LE(k+28)&1023)+(data.readInt16LE(k+30)&1023),1023,name+' facial bone binding')
      assert.ok(dialogue[id*48+7]>0)
      for(let j=0;j<6;j++)assert.ok(dialogue[id*48+j*8+3]<12,'Invalid expression channel on '+name)
      keyed++
    }
    for(let j=0;j<4;j++)values[j]+=data[k+36+j]
  }
  if(['mantle','head','wings','tail','actor00','actor30','dugout10','stall00'].includes(name)){
    const transmission=values.map(v=>+(v/m.nv/255).toFixed(3))
    console.log(name,m.nv,transmission)
    assert(transmission.some(t=>t>.06)&&transmission.some(t=>t<.96),'Surface transfer missing on '+name)
  }
}
assert.ok(keyed>0,'No facial vertices')
console.log(keyed,'expression bindings',dialogue.length/48,'samples')
assert.equal(pack.nv,n);assert.equal(pack.ne,e)
console.log(Object.keys(pack.models).length,'models,',n,'vertices,',e/3,'triangles')
