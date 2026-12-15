import {test} from 'node:test'
import assert from 'node:assert/strict'
import {quaySheet,quaySlots,quayFan,quayWater} from '../src/native/quay-spray.js'
const speed=36,angle=.42,nx=Math.sin(angle),nz=-Math.cos(angle),tx=-nz,tz=nx
function mark(i){
  return {id:i+1,kind:'scuff',talons:true,wet:true,at:5+i/15,x:-820+tx*speed*i/15,
    z:344+tz*speed*i/15,y:.257,nx,nz,tx,tz,force:i===6?1:i?.51:.92,kick:i===6,
    run:speed,behind:2.7+speed*i/15,ahead:16.87-speed*i/15}
}
const history=Array.from({length:7},(_,i)=>mark(i))
function sheet(elapsed,moments=history){
  const stream=new Float32Array(quaySlots*12)
  const size=quaySheet({elapsed,moments},elapsed+204,stream)
  return stream.slice(0,12*size)
}
test('a continuous pressure ribbon follows the wall between real marks, never across it',()=>{
  const original=JSON.stringify(history)
  for(let tick=1;tick<=50;tick++){
    const t=5+tick/120
    const cells=sheet(t)
    assert.ok(cells.length>0&&cells.length<12*quaySlots)
    assert.ok(cells.every(Number.isFinite))
    const edges=[]
    for(let k=0;k<cells.length;k+=12){
      const a=cells[k+3],b=cells[k+7]
      assert.ok(b>a&&a<=t+204.00002)
      assert.ok(cells[k+8]<0)
      for(let i=k;i<=k+4;i+=4){
        const x=cells[i]+820,z=cells[i+2]-344
        assert.ok(Math.abs(x*nx+z*nz-.314)<.00011)
      }
      edges.push([a,b])
    }
    edges.sort((a,b)=>a[0]-b[0])
    for(let i=1;i<edges.length;i++)assert.ok(Math.abs(edges[i-1][1]-edges[i][0])<.00003)
    assert.deepEqual(cells,sheet(t,history.filter(e=>e.at<=t)))
  }
  assert.equal(original,JSON.stringify(history))
  assert.equal(sheet(5.65).length,0)
})
test('contact beyond the end of the wall, the roof, dry masonry and high passes stay clear',()=>{
  for(const change of [{wet:false},{wet:undefined},{y:1},{ahead:0},{kind:'strike'},{talons:false}]){
    assert.equal(sheet(5.035,[{...history[0],...change}]).length,0)
  }
  const dry={...history[0],wet:false}
  const out=[]
  quayWater({elapsed:5.04,moments:[dry]},out,.022)
  assert.equal(out.length,0)
  assert.equal(quayFan(new Float32Array(12*512),0,512,1,dry,5),0)
})
test('the pressure front covers the same length at 15, 24, 30, 60 and 144 frames per second',()=>{
  for(const hz of [15,24,30,60,144]){
    let covered=0
    for(let i=1;i<=Math.ceil(.4*hz);i++){
      const out=[]
      quayWater({elapsed:5+i/hz,moments:history},out,1/hz)
      for(const q of out){
        if(q.width!==.162)continue
        covered+=Math.hypot(q.x-q.fromX,q.z-q.fromZ)
      }
    }
    assert.ok(Math.abs(covered-14.4)<.0001,String(covered))
  }
})
test('kick-off has a distinct burst and releases from the last planted foot',()=>{
  const a=new Float32Array(12*1024)
  const b=new Float32Array(12*1024)
  const skate=quayFan(a,0,1024,1009,history[2],5)
  const kick=quayFan(b,0,1024,1009,history[6],5)
  assert.ok(kick>skate*1.29&&kick<1024)
  const back=sheet(5.418)
  const kickCells=[]
  for(let i=0;i<back.length;i+=12)if(back[i+11]===-2)kickCells.push(back[i])
  assert.ok(kickCells.length&&Math.max(...kickCells)-Math.min(...kickCells)<.49)
  assert.deepEqual(back,sheet(5.418))
})
