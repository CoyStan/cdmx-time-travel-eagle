// Compare matching source and frame history, including a foreground
// window covering the bird in the usual chase view. For software runs
// the late pass can stand in for a device that cannot compile forward.
import {PNG} from 'pngjs'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'

const dirs=process.argv.slice(2)
assert.equal(dirs.length,2,'pass the split and reference capture directories')
const [first,second]=dirs.map(dir=>JSON.parse(readFileSync(join(dir,'display.json'),'utf8')))
const adapters=[first,second].map(k=>k.report.adapter)
assert.equal(first.report.sha256,second.report.sha256)
assert.equal(adapters[0].lighting,'split')
assert.equal(adapters[0].materials,'split')
assert.equal(adapters[1].materials,'full')
assert(!adapters.some(a=>a.surfaceFallback))
const frames=record=>record.runs.map(r=>[r.name,r.rendered,r.frames?.map(f=>[f.i,f.xyz])])
assert.deepEqual(frames(first),frames(second))
const list=d=>readdirSync(d).filter(n=>n.endsWith('.png')).sort()
const files=list(dirs[0])
assert.ok(files.length>0)
assert.deepEqual(files,list(dirs[1]))
const summary=files.map(name=>{
  const [a,b]=dirs.map(dir=>PNG.sync.read(readFileSync(join(dir,name))))
  assert.equal(a.width,b.width)
  assert.equal(a.height,b.height)
  const bins=new Uint32Array(256)
  let sum=0,mse=0,bird=0,outside=0,n=0,body=0,far=0,over=0
  for(let j=0;j<a.data.length;j+=4){
    let diff=0,load=0
    for(let c=0;c<3;c++){
      const err=Math.abs(a.data[j+c]-b.data[j+c])
      bins[err]++;diff=Math.max(err,diff);sum+=err;load+=err;mse+=err*err
    }
    if(diff>8)over++
    const u=(j/4%a.width)/a.width,v=Math.floor(j/4/a.width)/a.height
    if(Math.abs(u-.5)<.15&&Math.abs(v-.62)<.17){bird+=load;body+=3}
    else{outside+=load;far+=3}
    n+=3
  }
  function quantile(f){
    let q=0
    for(let i=0;i<256;i++){q+=bins[i];if(q>=f*n)return i}
  }
  return {name,mean:sum/n,rms:Math.sqrt(mse/n),p50:quantile(.50),p95:quantile(.95),p99:quantile(.99),
    p999:quantile(.999),max:quantile(1),centre:bird/body,outside:outside/far,pixelOver8:3*over/n}
})
const report={sha256:first.report.sha256,adapters,units:'absolute code value in each RGB byte except last fraction',summary}
console.log(JSON.stringify(report,(k,v)=>typeof v==='number'?+v.toFixed(5):v,2))
// Permit small quantisation and highlight differences, but catch a
// misplaced material family even if a large part of the frame is sky.
assert.ok(summary.every(f=>f.mean<1&&f.p99<7&&f.pixelOver8<.01),'compare the flagged frames visually')
