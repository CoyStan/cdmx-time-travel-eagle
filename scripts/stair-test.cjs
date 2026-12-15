// Playwright inspection against the real compute palettes, after pose
// blending and leg IK. This is the only place we read the joints back.
async page=>{
  await page.waitForFunction(()=>window.game?.ready&&game.lab&&!document.getElementById('loading'))
  return page.evaluate(async()=>{
    const {lab,life,scene,gpu:{device},view}=game
    const {start=[.01,79.,22.,.021,14.1],at=3,frames=328}=window.stairsOptions||{}
    await lab.shot({start,at})
    const agents=life.people.filter(p=>p.procession)
    const first=agents[0].id
    const block=view.actors.size/(life.population??life.people.length+life.boats.length)
    const bytes=block*(agents.at(-1).id-first+1)
    const sample=device.createBuffer({size:bytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
    const metrics={},last=new Map()
    const quant=(a,n=2)=>Number(a.toFixed(n))
    const add=(tag,value)=>(metrics[tag]??=[]).push(value)
    let worst=0,who,bad=0,slip=0,slider
    for(let j=0;j<frames;j++){
      lab.tick({})
      const command=device.createCommandEncoder()
      command.copyBufferToBuffer(view.actors,first*block,sample,0,bytes)
      device.queue.submit([command.finish()])
      await sample.mapAsync(GPUMapMode.READ)
      const f=new Float32Array(sample.getMappedRange())
      for(const a of agents){
        const model=scene.pack.performers[a.kind]
        const delta=a.tread
        const active=delta>2&&delta<131||delta>146&&delta<277
        const id=active?delta<136?'up':'down':'turn'
        for(let leg=0;leg<=1;leg++){
          const heel=7+6*leg
          const phase=(delta+2-leg)%2
          const [x,y,z]=model[heel]
          const k=(a.id-first)*block/4+heel*24
          const toe=[.179,.164,.185,.181,.179,.165,.178,.181,.163,.18,.184][a.kind]
          const sole=(distance,axis,offset=0)=>f[k+axis]*x+f[k+axis+1]*offset+f[k+axis+2]*(z+distance)+f[k+axis+3]
          for(const off of [toe,-.038]){
            const xx=sole(off,0),yy=sole(off,4),zz=sole(off,8)
            const h=4+40*Math.max(0,Math.min(132,Math.ceil((-zz-9.82)*132/36.85)))/132-.011
            const penetration=h-yy
            if(!Number.isFinite(penetration))bad++
            if(penetration>worst){worst=penetration;who={j,actor:a.id,kind:a.kind,leg,off,p:[xx,yy,zz],phase,delta}}
            if(penetration>.027)add(id+'PenetrationMm',penetration*1000)
            if(phase<1.094&&off>0){
              const key=a.id*2+leg,prior=last.get(key)
              if(prior&&prior[0]===j-1){
                const deltaMM=60000*Math.hypot(xx-prior[1],yy-prior[2],zz-prior[3])
                add(id+'ToeSlipMmS',deltaMM)
                if(deltaMM>slip){slip=deltaMM;slider={j,k:a.id,kind:a.kind,leg,off,p:[xx,yy,zz],phase,delta,prior,a:a.a}}
              }
              add(id+'SupportErrorMm',Math.abs(penetration)*1000)
              last.set(key,[j,xx,yy,zz])
            }
          }
        }
      }
      sample.unmap()
    }
    sample.destroy()
    const report={frames,agents:agents.length,bad,errors:flightErrors,who,worst,slider}
    for(const [k,a] of Object.entries(metrics)){
      a.sort((x,y)=>x-y)
      report[k]=[a.length,...[.5,.95,.99,1].map(q=>quant(a[Math.floor(q*(a.length-1))]))]
    }
    return report
  })
}
