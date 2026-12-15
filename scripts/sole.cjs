// Read-only inspection in review mode. The flight itself never maps the
// palette or agent buffers. Sample both the full gait and reactions.
async page=>{
  await page.waitForFunction(()=>window.game?.ready&&game.lab&&!document.getElementById('loading'))
  return page.evaluate(async()=>{
    const {lab,life,scene,gpu:{device},view}=game
    const {start=[-112,11.39,210.57,-Math.PI/2,14.8],at=13,frames=418,from=221,high=false}=window.soleOptions||{}
    await lab.shot({start,at})
    const n=life.population??(life.people.length+life.boats.length)
    const joints=view.actors.size/n/96
    const actors=life.people.filter(p=>p.exchange||p.lane?.market||Math.abs((p.lane?.x??0)+34.29)<25&&p.lane?.z===211)
    const last=Math.max(...actors.map(p=>p.id))+1
    const startID=Math.min(...actors.map(p=>p.id))
    const block=joints*96
    const bytes=(last-startID)*block
    const motion=(last-startID)*48
    const sample=device.createBuffer({size:bytes+motion,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
    const legs=scene.pack.performers
    const tracks=new Map()
    const metrics={}
    const add=(tag,value)=>{(metrics[tag]??=[]).push(value)}
    const worst=[]
    let wrong=0
    for(let j=0;j<frames;j++){
      lab.tick({stoop:j>=194&&j<232,brake:j>=251&&j<474,steer:j>=395&&j<461?-1:0})
      if(j<from){if(j%8===0)await device.queue.onSubmittedWorkDone();continue}
      const cmd=device.createCommandEncoder()
      cmd.copyBufferToBuffer(view.actors,startID*block,sample,0,bytes)
      cmd.copyBufferToBuffer(view.agents,startID*48,sample,bytes,motion)
      device.queue.submit([cmd.finish()])
      await sample.mapAsync(GPUMapMode.READ)
      const f=new Float32Array(sample.getMappedRange())
      const near=actors.filter(a=>a.range<19*19)
      for(let i=0;i<near.length;i++){
        const a=near[i],k=a.id-startID
        const m=bytes/4+12*k
        if(a.authority===1)add('positionErrorMm',Math.hypot(a.drawX-f[m+4],a.drawZ-f[m+6])*1000)
        if(a.lane)for(let l=0;l<i;l++){
          const b=near[l]
          if(Math.abs(a.y-b.y)>.4)continue
          const mid=bytes/4+(b.id-startID)*12
          const d=Math.hypot(f[mid+4]-f[m+4],f[mid+6]-f[m+6])
          if(d<.444)add('overlapMm',1000*(.444-d))
        }
        if(a.job===5||a.job===6||a.y>1.7||a.lane?.bridge)continue
        let low=100,best=100,forward=0,delta=1
        for(const foot of [7,13]){
          const ank=legs[a.kind][foot]
          const base=(k*joints+foot)*24
          for(const isToe of [0,1]){
            const mark=a.id*4+Number(foot===7)*2+isToe
            const z=ank[2]+(isToe?[.179,.164,.185,.181,.179,.165,.178,.181,.163,.18,.184][a.kind]:-.022)
            const q=i=>f[base+i]*ank[0]+f[base+i+2]*z+f[base+i+3]
            const x=q(0),y=q(4)-a.y,z0=q(8)
            if(!Number.isFinite(x+y+z0))wrong++
            const prev=tracks.get(mark)
            if(prev&&prev[3]===j-1&&Math.abs(y)<.019&&Math.abs(prev[1])<.019){
              const d=Math.hypot(x-prev[0],z0-prev[2])*60
              if(d<best)best=d
            }
            low=Math.min(low,y)
            tracks.set(mark,[x,y,z0,j])
          }
        }
        const key=a.approach>.136?'evade':a.lane?'stride':'idle'
        add(key+'Samples',1)
        if(low<10)add(key+'AbsHeightMm',1000*Math.abs(low))
        if(best<99){
          add(key+'SlipCmS',100*best)
          if(best>.6)worst.push([j,a.id,a.kind,+best.toFixed(2),+a.approach.toFixed(2),...Array.from(f.subarray(m+8,m+12)).map(v=>+v.toFixed(2))])
        }
        else add(key+'Unsupported',1)
      }
      sample.unmap()
    }
    sample.destroy()
    const report={joints,startID,last,wrong,errors:flightErrors}
    for(const [key,a] of Object.entries(metrics)){
      a.sort((x,y)=>x-y)
      report[key]=[a.length,...[.5,.9,.99,1].map(q=>+a[Math.floor(q*(a.length-1))].toFixed(3))]
    }
    report.worst=worst.sort((a,b)=>b[3]-a[3]).slice(0,18)
    return report
  })
}
