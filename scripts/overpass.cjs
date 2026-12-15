// Fixed step capture for direct comparison at the same simulation instant.
// With the local Playwright CLI on ?review=1, set window.overpass as needed
// and run-code --filename=scripts/overpass.cjs. Remux via ffmpeg -r
// 60 -i take.h264 -c:v copy take.mp4. For real-time audio see take.cjs.
async page=>{
  await page.waitForFunction(()=>window.game?.ready&&game.lab&&!document.getElementById('loading'))
  const result=await page.evaluate(async()=>{
    const {name='trade',start=[-112,11.39,210.57,-Math.PI/2,14.8],at=13,frames=835,from=0,
      stride=1,bps=41500000,controls={},record=true,lens,keys=[
      [194,232,'stoop'],[251,474,'brake'],[395,461,'steer',-1],[472,836,'stoop']
    ]}=window.overpass||{}
    if(!/^[a-z0-9_-]+$/i.test(name))throw Error('Simple names only')
    const {lab,gpu,pilot,camera,life,info}=game
    Object.assign(game.view.controls,controls)
    await lab.shot({start,at,lens})
    const history=[],chunks=[],clip=[],errors=[]
    const canvas=gpu.canvas
    const w=canvas.width,h=canvas.height
    const params={codec:'avc1.64002a',width:w,height:h,bitrate:bps,framerate:60/stride,
      latencyMode:'realtime',avc:{format:'annexb'}}
    let enc
    if(record){
      if(!(await VideoEncoder.isConfigSupported(params)).supported)throw Error('Unsupported video parameters')
      enc=new VideoEncoder({
        error:e=>errors.push(e.message),
        output:frame=>{
          const data=new Uint8Array(frame.byteLength)
          frame.copyTo(data);chunks.push(data);clip.push(frame.timestamp)
        }})
      enc.configure(params)
    }
    const s=pilot.state
    const now=()=>performance.now()
    const begin=now()
    info.history.length=0
    for(let j=0;j<frames;j++){
      const cmd={}
      for(const [lo,hi,which,value=true] of keys)if(j>=lo&&j<hi)cmd[which]=value
      const t=now()
      const time=lens?lab.dolly(lens,(j+1)/60):lab.tick(cmd)
      const submit=now()-t
      const {x,y,z}=s.p
      const eye=camera.position
      if(record&&j>=from&&(j-from)%stride===0){
        const frame=new VideoFrame(canvas,{timestamp:Math.round((j-from)*1e6/60)})
        enc.encode(frame,{keyFrame:(j-from)%120===0})
        frame.close()
      }
      history.push([time-at,x,y,z,s.speed,s.bank,s.slope,s.skim,life.stats.reacting,0,s.under,0,s.phase,s.strokePower,
        s.beats,s.draft,s.tuck,s.load,s.airspeed,s.liftG,s.alpha,s.stall,s.pressure,s.slope,s.hitCount,s.brushCount,
        s.wingHits,s.arm,s.checkLeft,s.checkRight,eye.x,eye.y,eye.z,s.yaw,s.lastHit?.kind,submit])
      if(j%4===3||enc?.encodeQueueSize>4)await gpu.device.queue.onSubmittedWorkDone()
      if(enc?.encodeQueueSize>6)await enc.flush()
      if(errors.length||flightErrors.length)throw Error(errors.concat(flightErrors).join(','))
    }
    if(record){await enc.flush();enc.close()}
    await gpu.device.queue.onSubmittedWorkDone()
    const fields={name,start,at,lens,keys,from,frames,stride,history,info,clip,errors:flightErrors,elapsed:(now()-begin)*.001}
    window.reviewFiles={json:new Blob([JSON.stringify(fields)],{type:'application/json'})}
    if(record)reviewFiles.h264=new Blob(chunks,{type:'application/octet-stream'})
    return {name,length:clip.length,expected:record?Math.ceil((frames-from)/stride):0,w,h,elapsed:fields.elapsed,hits:s.hitCount,
      brush:s.brushCount,wing:s.wingHits,skim:history.filter(h=>h[7]>.5).length,bridge:history.filter(h=>h[10]).length,
      reactions:Math.max(...history.map(h=>h[8])),errors:[...errors,...flightErrors],files:Object.keys(reviewFiles)}
  })
  for(const ext of result.files){
    const ready=page.waitForEvent('download')
    await page.evaluate(ext=>{
      const a=document.createElement('a')
      a.href=URL.createObjectURL(reviewFiles[ext])
      a.download='pass.'+ext;a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),5000)
    },ext)
    await (await ready).saveAs('output/playwright/v4/'+result.name+'.'+ext)
  }
  await page.evaluate(()=>delete window.reviewFiles)
  return result
}
