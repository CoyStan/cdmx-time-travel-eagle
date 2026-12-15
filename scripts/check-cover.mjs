// Look through the existing eye depth after a normal WebGPU tick. Only
// this private offline harness keeps references to labelled render targets.
// No game passes, camera values, texture formats or bind groups are changed.
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {openPlayer,install} from './paired-flight.mjs'
import {flights} from './flight-lines.mjs'

import {inspect,prepare} from './headless/visibility.mjs'
const [file,out,...chosen]=process.argv.slice(2)
mkdirSync(out,{recursive:true})
const {browser,page,errors}=await openPlayer(file,+(process.env.WIDTH||1280),+(process.env.HEIGHT||720),inspect)
try{
  const field=await page.evaluate(prepare)
  assert.equal(field.N,51)
  await page.evaluate(install)
  const summary={}
  for(const label of chosen.length?chosen:Object.keys(flights)){
    const {start,duration}=flights[label]
    const startAt=+process.env.AT||1,endAt=Math.min(+process.env.TO||Infinity,Math.round(duration*60))
    await page.evaluate(arg=>rigStart(arg),{label,start})
    const data=[]
    for(let j=startAt;j<=endAt;j+=+process.env.STEP||1){
      const q=await page.evaluate(async n=>{await rigTo(n);return visibilityAt(n)},j)
      data.push(q)
      if(process.env.SHOTS&&(q.centre>=1||q.wings>=5||process.env.SHOTS==='all')){
        await page.screenshot({type:'jpeg',quality:95,path:join(out,label+'-'+String(j).padStart(3,'0')+'.jpg')})
      }
    }
    const details=await page.evaluate(()=>rigResult())
    const {events,metrics}=details
    assert.deepEqual(details.errors,[])
    assert.deepEqual(errors,[])
    const total=k=>data.reduce((n,q)=>n+q[k],0)
    const max=k=>Math.max(...data.map(q=>q[k]))
    const result=summary[label]={frames:data.length,core:total('core')/(9*data.length),invalid:total('invalid'),
      body:data.filter(q=>q.centre>0).length,half:data.filter(q=>q.centre>=5).length,full:data.filter(q=>q.centre===9).length,
      obscured:total('wings'),peak:max('wings'),at:data.find(q=>q.wings===max('wings'))?.frame}
    console.log(label,...Object.values(result).map(a=>+a.toFixed(4)))
    writeFileSync(join(out,label+'.json'),JSON.stringify({field,data,events,metrics}))
    writeFileSync(join(out,'summary.json'),JSON.stringify(summary,null,2))
  }
}finally{await browser.close()}
