// Pass this file to the local Playwright CLI with run-code --filename.
// Only the app's canvas and its own WebAudio output are connected.
async page=>{
  await page.waitForFunction(()=>window.game?.ready&&game.lab&&!document.getElementById('loading'))
  const options=await page.evaluate(()=>{
    const query=new URLSearchParams(location.search)
    return {name:(query.get('take')||'motion').replace(/[^a-z0-9_-]/gi,''),
      seconds:Math.max(1,Math.min(150,Number(query.get('seconds'))||9)),
      actions:window.takeConfig?.actions||[[0,'KeyG',1],[.05,'KeyG',0]],
      ...window.takeConfig}
  })
  const ext=await page.evaluate(opts=>{
    game.lab.halt()
    game.audio.enable()
    game.audio.mute(false)
    const sound=game.audio.monitor()
    const canvas=document.getElementById('world')
    const stream=canvas.captureStream(60)
    stream.addTrack(sound.track)
    const mimeType=['video/mp4;codecs=avc1.64002a,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus'].find(t=>MediaRecorder.isTypeSupported(t))
    const rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:opts.bps||46000000,audioBitsPerSecond:192000})
    const chunks=[]
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
    const stopped=new Promise(resolve=>{rec.onstop=()=>resolve(new Blob(chunks,{type:mimeType}))})
    window.take={rec,sound,stream,stopped}
    return mimeType.includes('mp4')?'mp4':'webm'
  },options)
  const result=await page.evaluate(async opts=>{
    const {rec,sound,stream,stopped}=window.take
    const controls=[...opts.actions]
    const history=[]
    const key=([,code,on])=>window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code}))
    const origin=performance.now()
    const {p,pilot,info,life}=game
    game.intervals.length=0
    info.history.length=0
    rec.start(1000)
    game.lab.release()
    document.getElementById('hud').classList.add('hidden')
    await new Promise(resolve=>{
      function step(now){
        const t=(now-origin)/1000
        while(controls.length&&t>=controls[0][0])key(controls.shift())
        history.push([t,p.x,p.y,p.z,pilot.state.speed,pilot.state.bank,pilot.state.glide,pilot.state.skim,life.stats.reacting,game.status.guide,pilot.state.under,game.status.mode,pilot.state.phase,pilot.state.strokePower,pilot.state.beats,pilot.state.draft,pilot.state.tuck,pilot.state.load,
          pilot.state.airspeed,pilot.state.liftG,pilot.state.alpha,pilot.state.stall,pilot.state.pressure,pilot.state.slope,
          pilot.state.hitCount,pilot.state.brushCount,pilot.state.wingHits,pilot.state.arm,pilot.state.checkLeft,pilot.state.checkRight,
          game.camera.position.x,game.camera.position.y,game.camera.position.z,pilot.state.yaw,pilot.state.lastHit?.kind,
          pilot.state.lastBrush?.side,pilot.state.work,pilot.state.losses,pilot.state.brakingWork,pilot.state.flowWork])
        if(t<opts.seconds)requestAnimationFrame(step)
        else resolve()
      }
      step(origin)
    })
    rec.stop()
    game.lab.halt()
    game.audio.mute(true)
    const blob=await stopped
    for(const track of stream.getTracks())track.stop()
    sound.end()
    const times=history.slice(1).map((a,i)=>(a[0]-history[i][0])*1000).sort((a,b)=>a-b)
    const gpu=info.history.map(t=>t.total).sort((a,b)=>a-b)
    const q=arr=>[.5,.95,.99,1].map(a=>arr[Math.floor((arr.length-1)*a)])
    window.take.blob=blob
    window.take.log={history,info,errors:window.flightErrors}
    return {size:info.size,bytes:blob.size,frames:history.length,ms:q(times),gpuMs:q(gpu),
      skim:history.filter(h=>h[7]>.5).length,bridge:history.filter(h=>h[10]).length,
      speed:Math.max(...history.map(h=>h[4])),reactions:Math.max(...history.map(h=>h[8])),hits:pilot.state.hitCount,brushes:pilot.state.brushCount,beats:pilot.state.beats,errors:window.flightErrors}
  },options)
  for(const suffix of [ext,'json']){
    const dl=page.waitForEvent('download')
    await page.evaluate(s=>{
      const a=document.createElement('a')
      a.href=URL.createObjectURL(s==='json'?new Blob([JSON.stringify(take.log)],{type:'application/json'}):take.blob)
      a.download='flight.'+s;a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),5000)
    },suffix)
    await (await dl).saveAs('output/playwright/v4/'+options.name+'.'+suffix)
  }
  await page.evaluate(()=>{delete window.take})
  return result
}
