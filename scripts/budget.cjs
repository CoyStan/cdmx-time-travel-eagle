// Inspect native indexed-indirect argument buffers. Each sample is taken
// after a real render, including the reflection and the dynamic sun pass.
async page=>{
  const p=await page.evaluate(async()=>{
    const {view,info,gpu:{device},scene,lab}=game
    const {eye,lakeEye,shadows}=view.views
    const n=eye.subset.draws.size
    const buffers=[eye,lakeEye,shadows[2]]
    const host=device.createBuffer({size:n*buffers.length,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
    const counters={}
    const types=[[/^basin/,'relief'],[/^(sprig|bosque)/,'woodland'],[/^pueblo/,'town'],[/^crown/,'canopy'],
    [/^trade_mat/,'terraces'],[/^trade_/,'pottery'],[/^(hewn|moulded|dwelling_|eave)/,'dwellings'],[/^(edgeRush|rafts|float)/,'marsh'],[/^(piles|faced|embark)/,'stone'],[/^actor/,'people'],[/^(dugout|wake)/,'boats'],[/^(Maize|Squash|Amaranth|maguey|tule|pad)/,'garden'],
    [/^(Fenders|Basalt|Steps|Span)/,'banks'],[/^stall/,'market'],[/^(talud|stucco|stake|ashlar|floor|box|basalt|reed\d)/,'buildings'],
    [/^(wings|mantle|head|feet|tail)/,'eagle']]
    for(const [name,shot] of Object.entries(window.drawSurvey||{sunrise:'sunrise',canal:'canal',trader:'trader',plaza:'plaza',rooftops:'rooftops',basin:'basin',approach:{start:[5,52,716,3.14]}})){
      info.history.length=0
      await lab.shot(shot)
      for(let j=0;j<25;j++)await lab.present(1/60)
      const cmd=device.createCommandEncoder({label:'Film geometry audit'})
      buffers.forEach((q,i)=>cmd.copyBufferToBuffer(q.subset.draws,0,host,i*n,n))
      device.queue.submit([cmd.finish()])
      await host.mapAsync(GPUMapMode.READ)
      const bytes=new Uint32Array(host.getMappedRange())
      const groups={},total=[0,0,0]
      for(const m of scene.models){
        const type=types.find(([test])=>test.test(m.name))?.[1]||'other'
        const group=groups[type]||=[0,0,0]
        for(let i=0;i<3;i++){
          const k=i*n/4+5*m.id
          const tri=bytes[k+1]*bytes[k]/3
          total[i]+=tri;group[i]+=tri
        }
      }
      host.unmap()
      const k=a=>a.map(t=>Math.round(.001*t))
      counters[name]={total:k(total),gpuMs:info.history.map(t=>+t.total.toFixed(1)),...Object.fromEntries(Object.entries(groups).map(([n,d])=>[n,k(d)]).filter(([,d])=>Math.max(...d)>8))}
    }
    host.destroy()
    return {counters,frames:info.size,hardware:[info.vendor,info.architecture],issues:flightErrors}
  })
  return p
}
