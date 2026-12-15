// Live controls, no recording. Look at the current pose produced by the
// shipping compute shader on two full-population approaches. Joint centres
// and sole landmarks are in the actor's local metre frame.
import {pathToFileURL,fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
export async function sampleLandings(page){
  const stats=await page.evaluate(async()=>{
    const {pilot,life,lab,gpu,view,scene}=game
    const {device}=gpu
    const bytes=32*96
    const dst=device.createBuffer({size:bytes,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
    const s=pilot.state,ctrl={stoop:true,vertical:-1}
    async function sample(type,start){
      life.restart()
      await lab.shot({start,at:3})
      let p,contact,floor=10,maxKnee=0,maxWrist=0,high=0,both=0,together=0,one=0,count=0
      for(let i=0;i<313;i++){
        lab.tick(ctrl)
        if(!p){
          p=[...s.responders].find(p=>p.response.type===type)
          if(!p){if(i%4===0)await device.queue.onSubmittedWorkDone();continue}
          contact=p.response
        }
        if(p.response!==contact)break
        const cmd=device.createCommandEncoder()
        cmd.copyBufferToBuffer(view.actors,p.id*bytes,dst,0,bytes)
        device.queue.submit([cmd.finish()])
        await dst.mapAsync(GPUMapMode.READ)
        const a=new Float32Array(dst.getMappedRange())
        const pivots=scene.pack.performers[p.kind]
        function y(j,b=pivots[j]){
          const k=j*24+4
          return (a[k]*b[0]+a[k+1]*b[1]+a[k+2]*b[2]+a[k+3]-p.y)/p.size
        }
        const wrist=Math.max(y(10),y(16)),knee=Math.max(y(6),y(12)),t=contact.age
        const toeLength=[.179,.164,.185,.181,.179,.165,.178,.181,.163,.18,.184,.182,.165][p.kind]
        for(const j of [7,13]){
          const [x,,z]=pivots[j]
          floor=Math.min(floor,y(j,[x,0,z+toeLength]),y(j,[x,0,z-.051]))
        }
        if(t>=.62&&t<1.332){
          maxWrist=Math.max(wrist,maxWrist)
          maxKnee=Math.max(knee,maxKnee)
          if(wrist<.087)both++
          if(knee<.101)together++
          count++
        }
        if(t>1.42&&t<2.72){
          high=Math.max(high,wrist)
          if(Math.min(y(6),y(12))<.106&&knee>.354)one++
        }
        dst.unmap()
      }
      return {type,id:p?.id,model:p?.kind,count,both,together,one,maxWrist,maxKnee,floor,high,finished:!!p&&!p.response}
    }
    const forward=await sample(2,[4.2,3.16,115,0,20.5])
    const seated=await sample(3,[-35.65,3.85,234,0,21])
    dst.destroy()
    return {forward,seated,errors:window.flightErrors}
  })
  console.log(JSON.stringify(stats))
  assert.deepEqual(stats.errors,[])
  for(const a of [stats.forward,stats.seated]){
    assert.ok(a.finished&&a.count>30)
    assert.ok(a.maxWrist<.087&&a.both===a.count,'lost palm contact')
    assert.ok(a.floor>-.026,'sole below the pavement')
    assert.ok(a.high<1.1,'hand lifted over head during push-off')
  }
  assert.equal(stats.forward.together,stats.forward.count)
  assert.ok(stats.forward.one>=15,'no transfer onto the lead foot')
  return stats
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {chromium}=await import('playwright')
  const browser=await chromium.launch({headless:true,channel:'chrome',args:['--mute-audio','--disable-audio-output','--enable-gpu']})
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720}})
    await page.context().setOffline(true)
    await page.addInitScript(()=>{
      window.AudioContext=window.webkitAudioContext=undefined
      HTMLMediaElement.prototype.play=()=>Promise.reject(new DOMException('silent'))
    })
    await page.goto(pathToFileURL(resolve(process.argv[2]||'Tenochtitlan.html')).href+'?review=1',{timeout:125000})
    await page.waitForFunction(()=>window.flightErrors?.length||window.game?.ready,null,{timeout:125000})
    assert.deepEqual(await page.evaluate(()=>window.flightErrors),[])
    await sampleLandings(page)
  }finally{
    await browser.close()
  }
}
