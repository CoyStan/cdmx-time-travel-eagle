// Map the indirect counts only on representative frames. The regular
// flight does not copy argument buffers or wait for query results.
async page=>page.evaluate(async()=>{
  const {lab,gpu:{device},view,scene,life}=game
  const {eye,lakeEye,shadows,fine}=view.views
  const {route=[0,36,188,270,320,362,407,452,514,644,728],
    start=[-112,11.39,210.57,-Math.PI/2,14.8],at=13,
    keys=[[194,232,'stoop'],[251,474,'brake'],[395,461,'steer',-1],[472,836,'stoop']],
    controls={},still}=window.costOptions||{}
  const cameras=[eye,lakeEye,shadows[2],fine]
  const n=eye.subset.draws.size
  const len=eye.subset.blockers.size-43520*4
  const host=device.createBuffer({size:n*cameras.length+len,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
  const samples={}
  const opts={...view.controls}
  Object.assign(view.controls,controls)
  async function capture(id){
    const cmd=device.createCommandEncoder({label:'Read per-camera counters'})
    cameras.forEach((q,i)=>cmd.copyBufferToBuffer(q.subset.draws,0,host,i*n,n))
    cmd.copyBufferToBuffer(eye.subset.blockers,43520*4,host,n*cameras.length,len)
    device.queue.submit([cmd.finish()])
    await host.mapAsync(GPUMapMode.READ)
    const bytes=new Uint32Array(host.getMappedRange())
    const bins={},total=[0,0,0,0]
    for(const m of scene.models){
      const values=cameras.map((_,j)=>{
        const k=j*n/4+5*m.id
        total[j]+=bytes[k+1]*bytes[k]/3
        return bytes[k+1]
      })
      if(values.some(x=>x))bins[m.name]=[m.ne/3,...values]
    }
    samples[id]={total,bins,wet:[...bytes.slice(n*cameras.length/4,n*cameras.length/4+17)],
      lens:game.camera.position.array(),planes:[...new Float32Array(bytes.buffer,n*cameras.length+68)].map(x=>+x.toFixed(2)),visible:life.stats.active,doorway:life.stats.nearby}
    host.unmap()
  }
  if(still){
    for(const [k,shot] of Object.entries(still)){
      await lab.shot(shot)
      await capture(k)
    }
  }else{
    await lab.shot({start,at})
    for(let j=0;j<=route.at(-1);j++){
      const ctrl={}
      for(const [lo,hi,key,val=true] of keys)if(j>=lo&&j<hi)ctrl[key]=val
      lab.tick(ctrl)
      if(route.includes(j))await capture(j)
      else if(j%7===0)await device.queue.onSubmittedWorkDone()
    }
  }
  host.destroy()
  Object.assign(view.controls,opts)
  return {views:['eye','lake','near','fine'],controls,samples,errors:flightErrors}
})
