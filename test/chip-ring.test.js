import test from 'node:test'
import {strict as assert} from 'node:assert'
import {chipLoad,spall,eddy} from '../src/native/spall.js'
import {screenDust} from '../src/native/breach-wash.js'
import {chipRing,pieceWords,pieceCount} from '../src/native/chip-ring.js'
const wall={kind:'scuff',id:11,at:2,fixed:true,surface:'wall',force:.235,side:1,x:3,y:1,z:0,nx:1,ny:0,nz:0,vx:0,vy:0,vz:20,closing:1}
const kick={...wall,force:.78}
const crash={...wall,kind:'strike',grade:'hard',closing:18,vx:-18,vz:1,force:.84}
const count=76,start=12,offset=73
function scatter(e,ring=chipRing()){
 const array=new Float32Array(start+count*12)
 const n=spall(array,start,count,offset,e,17)
 const src=array.slice()
 ring.add(array,start,count,offset,n,e,chipLoad(e))
 let solid=0
 for(let k=start;k<array.length;k+=12){
  if(src[k+11]===9||src[k+11]===5){
   assert.equal(array[k+7],-1)
   src[k+7]=-1
   solid++
  }
 }
 assert.deepEqual(array,src)
 return {ring,solid}
}
test('A flight, a scrape, a separate release and a crash reserve distinct amounts of solid matter',()=>{
 const amounts=[wall,kick,crash].map(e=>{
  const {ring,solid}=scatter(e)
  assert.equal(ring.count,solid)
  assert(ring.values.every(Number.isFinite))
  let count=0
  ring.upload((data,pos)=>{count++;assert.equal(data.length,solid*pieceWords);assert.equal(pos,0)})
  assert.equal(count,1)
  assert.equal(ring.capture(),true);assert.equal(ring.capture(),false)
  ring.upload(()=>assert.fail('no particle upload outside a real event'))
  assert.equal(ring.capture(),false)
  return solid
 })
 assert(amounts[0]<amounts[1]&&amounts[1]<amounts[2])
 // At .235 load with no preceding sample the new pressure trail
 // emits ten fragments. A separate release throws a 26-chip fan.
 // The hard impact budget stays at 49. Powder is excluded from all three.
 assert.deepEqual(amounts,[10,26,49])
 const idle=chipRing()
 const air=new Float32Array(count*12)
 idle.add(air,0,count,0,eddy(air,0,count,0,{},0,1/60),wall,0)
 idle.draw(()=>assert.fail('no contact'))
 assert.equal(idle.count,0)
})
test('Rewind and the two ring boundaries cannot re-emit old hits or smudge a later frame',()=>{
 const r=chipRing()
 for(let i=0;i<23;i++)scatter({...crash,id:i+33},r)
 const bytes=new Float32Array(r.values.length)
 r.upload((view,pos)=>bytes.set(view,pos/4));assert.deepEqual(bytes,r.values)
 assert.equal(r.count,pieceCount)
 let draws=0,seen=0
 r.draw((k,n)=>{assert(k>=0&&k+n<=pieceCount);draws++;seen+=n})
 assert.equal(draws,2);assert.equal(seen,pieceCount)
 r.advance(19,false);assert.equal(r.count,0)
 scatter(wall,r);r.advance(1,true)
 assert.equal(r.count,0);assert.equal(r.capture(),false)
 scatter(crash,r)
 const fresh=scatter(crash).ring
 assert.deepEqual(fresh.values.slice(0,49*pieceWords),r.values.slice(0,49*pieceWords))
})
test('A shutter keeps its height and splinters have the sign and heading of that room',()=>{
 const ring=chipRing()
 const e={kind:'shutter',room:2,side:1,at:7,force:18,x:5,y:2.5,z:3,closing:-20,id:4}
 const room={id:2,face:Math.PI*.5,y:1,front:{sill:.5,head:3.3,width:1.27}}
 const air=new Float32Array(start+count*12)
 const n=screenDust(air,start,count,offset,e,7,[room])
 assert(n>0)
 ring.add(air,start,count,offset,n,e,6,room)
 assert(ring.count>0)
 for(let k=0;k<ring.count;k++){
  const i=k*pieceWords
  assert.equal(ring.values[i+12],-1)
  assert(Math.abs(ring.values[i+14])<1e-6)
  assert([5,8].includes(ring.values[i+11]))
  assert(ring.values[i+1]>1.5&&ring.values[i+1]<4.3)
 }
})
