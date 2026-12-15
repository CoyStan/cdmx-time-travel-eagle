// Local, read-only GPU inspection during the unassisted market approach.
// No maps occur in normal flight. Run with playwright-cli on ?review=1.
async page=>{
  return page.evaluate(async()=>{
    const {lab,view,life,scene,gpu:{device},info}=game
    const {start=[-112,11.39,210.57,-Math.PI/2,14.8],at=13,until=476,from=214,
      lens,step=6,dt=1/60}=window.clothOptions||{}
    const {fabric}=view
    await lab.shot({start,at,lens})
    const {state,stats,tasks}=fabric
    const host=device.createBuffer({size:state.size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
    let broken=0,invalid=0,checks=0,slow=0,frozen=0
    const measures={},traces=[]
    const track=(tag,v)=>(measures[tag]??=[]).push(v)
    async function inspect(j,still=false){
      const cmd=device.createCommandEncoder()
      let max=0
      for(let s=0;s<stats.panels;s++)max=Math.max(max,tasks[4*s+1]+128)
      if(!max)return
      cmd.copyBufferToBuffer(state,fabric.lookup.byteLength,host,0,max*48)
      device.queue.submit([cmd.finish()]);await host.mapAsync(GPUMapMode.READ)
      const f=new Float32Array(host.getMappedRange())
      let top=0,person=0,row=0,nodes=0,sum=0
      for(let s=0;s<stats.panels;s++){
        const id=tasks[4*s],idx=tasks[4*s+1],chart=tasks[4*s+2]
        if(Math.floor(idx/384)!==fabric.lookup[id]-1)broken++
        const model=Math.floor(chart/384),slot=chart%384/128
        const type=scene.pack.models['actor'+model+'0'].drapes[slot].panel
        for(let k=0;k<128;k++){
          const q=(idx+k)*12
          const d=1000*Math.hypot(f[q],f[q+1],f[q+2])
          const motion=1000*Math.hypot(f[q]-f[q+4],f[q+1]-f[q+5],f[q+2]-f[q+6])
          if(!Number.isFinite(d+motion+f[q+3]+f[q+8]+f[q+9]+f[q+10]))invalid++
          if(still){frozen=Math.max(frozen,motion);continue}
          checks++
          if(k>=112&&d>1e-5)broken++
          if(motion>30)slow++
          if(motion>top){top=motion;person=id;row=k}
          if(k%4===0&&k<16){
            if(tasks[4*s+3])continue
            track('hemMm',d)
            track(['','wrap','shirt','panel','tail'][type]+'Mm',d)
            track('travelMm',motion)
            nodes++;sum+=d*d
          }
        }
      }
      if(still){host.unmap();return}
      track('maxMotionMm',top);track('actors',stats.actors)
      track('panels',stats.panels);track('shortage',stats.missed)
      traces.push({j,...stats,rms:+Math.sqrt(sum/Math.max(1,nodes)).toFixed(3),peakTravel:+top.toFixed(3),person,row})
      host.unmap()
    }
    info.history.length=0
    for(let j=0;j<until;j++){
      const delta=Array.isArray(dt)?dt[j%dt.length]:dt
      if(lens)lab.dolly(lens,j*delta,delta)
      else lab.tick({stoop:j>=194&&j<232,brake:j>=251&&j<474,steer:j>=395&&j<461?-1:0},delta)
      if(j>=from&&j%step===0)await inspect(j)
      else if(j%8===0)await device.queue.onSubmittedWorkDone()
    }
    await lab.present();await inspect(until,true)
    host.destroy()
    for(const s of info.history){
      if('Cloth' in s)track('clothMs',s.Cloth)
      track('totalMs',s.total)
    }
    const summary={checks,invalid,broken,over30mm:slow,frozen,errors:flightErrors}
    for(const [tag,values] of Object.entries(measures)){
      values.sort((a,b)=>a-b)
      summary[tag]=[values.length,...[.5,.9,.99,1].map(q=>+values[Math.floor(q*(values.length-1))].toFixed(4))]
    }
    return {summary,traces}
  })
}
