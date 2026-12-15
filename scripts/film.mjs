// Offline gallery proof. Record only the live WebGPU canvas and only
// while real keys are steering. No media element, audio or simulation step.
import {mkdirSync,writeFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {openPlayer,numbers} from './paired-flight.mjs'
const [file,out,...names]=process.argv.slice(2)
const routes={
  probe:{from:.3,to:2.42},
  canal:{from:.24,to:5.98},
  turn:{from:2.48,to:5.35,corner:true},
  quay:{start:4,from:.18,to:2.72,extra:'e'},
  orchard:{start:5,from:.36,to:2.27},
  market:{start:1,from:.12,to:2.2},
  crew:{from:.71,to:3.31,extra:'s',rear:true},
}
const series=names.length?names:['canal','turn','quay','orchard','market','crew']
for(const shot of series){
  assert.ok(routes[shot])
  assert.ok(!existsSync(join(out,shot+'.h264')))
}
const width=+(process.env.WIDTH||1600),height=+(process.env.HEIGHT||900)
const bitrate=+(process.env.BITRATE||32e6)
mkdirSync(out,{recursive:true})
const {page,browser,status,errors}=await openPlayer(file,width,height)
const k=page.keyboard,sheet={file,status,width,height,bitrate,errors,shots:[]}
const until=(fn,value)=>page.waitForFunction(fn,value,{timeout:25000})
const to=t=>until(t=>game.pilot.state.elapsed>=t,t)

async function arm({from,to,bitrate}){
  const canvas=document.getElementById('world'),s=game.pilot.state
  const copy=new OffscreenCanvas(canvas.width,canvas.height)
  const context=copy.getContext('2d',{alpha:false,desynchronized:true})
  const read=options=>{
    context.drawImage(canvas,0,0)
    return new VideoFrame(copy,options)
  }
  const config={codec:'avc1.64002A',width:canvas.width,height:canvas.height,framerate:60,bitrate,
    latencyMode:'realtime',hardwareAcceleration:'prefer-hardware',avc:{format:'annexb'}}
  if(!(await VideoEncoder.isConfigSupported(config)).supported)throw Error('No AVC support on this GPU')
  const take=window.silentTake={config,ended:false,failed:'',samples:[],headers:[],missed:0,repeat:0}
  const chunks=[]
  const encoder=new VideoEncoder({
    error:e=>take.failed=String(e),
    output:q=>{
      const data=new Uint8Array(q.byteLength);q.copyTo(data)
      chunks.push(data)
      take.headers.push([q.timestamp,q.type,q.byteLength])
    }
  })
  encoder.configure(config)
  // Have the encoder consume and discard the first texture before
  // restarting. Platform setup time should not stall the live pass.
  for(let i=0;i<12;i++){
    await new Promise(requestAnimationFrame)
    const warm=read({timestamp:i*16667,duration:16667,alpha:'discard'})
    encoder.encode(warm,{keyFrame:!i});warm.close()
  }
  await encoder.flush()
  chunks.length=0;take.headers.length=0
  let start=0,count=0,last=0
  async function record(now){
    try{
      if(take.failed)return
      if(s.elapsed<from){requestAnimationFrame(record);return}
      if(s.elapsed>=to){
        await encoder.flush()
        encoder.close()
        take.blob=new Blob(chunks)
        take.end={events:s.moments.map(q=>({...q})),score:s.line.best,contacts:s.touches,hard:s.hitCount,wing:s.wingHits,brush:s.brushCount}
        take.ended=true
        return
      }
      if(!start)start=now
      const index=Math.round((now-start)*.06)
      if(index<count){requestAnimationFrame(record);return}
      if(index>count){take.repeat+=index-count;take.missed++}
      const f=game.status
      take.samples.push([s.elapsed,now,last?now-last:0,s.p.x,s.p.y,s.p.z,s.speed,s.bank,s.heading,f.focus,f.glance,encoder.encodeQueueSize])
      last=now
      if(index-count>5||encoder.encodeQueueSize>18)throw Error('Capture cannot keep up at '+count+' frames. Extra '+(index-count)+', queue '+encoder.encodeQueueSize)
      while(count<=index){
        const stamp=Math.round(count*1e6/60)
        const frame=read({timestamp:stamp,duration:Math.round((count+1)*1e6/60)-stamp,alpha:'discard'})
        encoder.encode(frame,{keyFrame:count%120===0})
        frame.close()
        count++
      }
      requestAnimationFrame(record)
    }catch(e){take.failed=String(e)}
  }
  take.go=()=>requestAnimationFrame(record)
}
async function save(name){
  await until(()=>silentTake.failed||silentTake.ended)
  assert.deepEqual(errors,[])
  const data=await page.evaluate(()=>{
    const {blob,...meta}=silentTake
    return {...meta,bytes:blob?.size,errors:window.flightErrors}
  })
  if(data.failed)writeFileSync(join(out,name+'-failed.json'),JSON.stringify(data))
  assert.equal(data.failed,'')
  assert.deepEqual(data.errors,[])
  assert.ok(data.samples.length>24&&data.headers.length===data.samples.length+data.repeat)
  const result=[],span=1024*1024
  for(let i=0;i<data.bytes;i+=span){
    const base=await page.evaluate(({i,span})=>new Promise((resolve,reject)=>{
      const reader=new FileReader()
      reader.onerror=()=>reject(reader.error)
      reader.onload=()=>resolve(reader.result.split(',')[1])
      reader.readAsDataURL(silentTake.blob.slice(i,i+span))
    }),{i,span})
    result.push(Buffer.from(base,'base64'))
  }
  const payload=Buffer.concat(result)
  assert.equal(payload.length,data.bytes)
  writeFileSync(join(out,name+'.h264'),payload)
  writeFileSync(join(out,name+'.json'),JSON.stringify(data))
  const info={name,bytes:data.bytes,from:data.samples[0][0],to:data.samples.at(-1)[0],frames:data.headers.length,
    repeat:data.repeat,missed:data.missed,interval:numbers(data.samples.slice(1).map(row=>row[2])),
    queue:Math.max(...data.samples.map(r=>r[11])),...data.end}
  console.log(name,info.frames,info.repeat,info.interval.p95,info.interval.max,info.queue,info.hard,info.wing,info.contacts)
  sheet.shots.push(info)
  writeFileSync(join(out,'film.json'),JSON.stringify(sheet,null,2))
  await page.evaluate(()=>{delete window.silentTake})
}
try{
  await k.press('Space')
  await k.press('h')
  await to(.6)
  for(const name of series){
    const {from,to:end,start=0,extra,corner,rear}=routes[name]
    await k.press('Tab')
    await page.click('[data-start="'+start+'"]')
    await k.down('Shift')
    if(extra)await k.down(extra)
    await page.evaluate(arm,{from,to:end,bitrate})
    await k.press('r')
    await page.evaluate(()=>{silentTake.go();delete silentTake.go})
    if(corner){
      await until(()=>game.p.z<202);await k.down('d')
      await until(()=>game.pilot.state.yaw< -1.437);await k.up('d')
    }
    if(rear){
      await to(1.666)
      await k.down('z')
      await until(()=>game.pilot.state.touches>0)
      await k.down('b')
      await to(2.84)
      await k.up('z')
    }
    await save(name)
    if(rear)await k.up('b')
    if(extra)await k.up(extra)
    await k.up('Shift')
  }
}finally{await browser.close()}
