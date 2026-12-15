// Audit the shoulder cut using live skinned positions and panel offsets.
// The capsule is an estimate of the upper arm. A small value calls for
// a visual check. No readbacks run during play.
async page=>page.evaluate(async()=>{
  const {lab,gpu:{device},scene:{pack},view:{fabric,actors},life}=game
  const {start=[-33.474,11.26,215.18],at=3.1,frames=122,step=6,
    targets=[397,464,465,436,437,355,356,484],lens=[-33.474,3.07,215.18,-33.017,2.71,205.61,58]}=window.seamOptions||{}
  await lab.shot({start,at,lens})
  const pitch=32*96,span=128*48
  const host=device.createBuffer({size:targets.length*(pitch+span),usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
  const collision=[],summary={},bins={}
  const {min,max,sqrt,hypot}=Math
  let checks=0,inside=0,missing=0
  const profile=(index,amount)=>{
    const a=bins[index]??=[]
    a.push(amount)
  }
  for(let j=0;j<frames;j++){
    lab.dolly(lens,j/60,1/60)
    if(j%step)continue
    const command=device.createCommandEncoder(),live=[]
    for(const id of targets){
      const p=life.people[id],shape=p.kind
      if(![2,3,9].includes(shape))continue
      const slot=fabric.lookup[id]
      if(!slot){missing++;continue}
      const base=live.length*(pitch+span)
      live.push({id,shape,base})
      command.copyBufferToBuffer(actors,id*pitch,host,base,pitch)
      const offset=fabric.lookup.byteLength+span*(3*(slot-1)+1)
      command.copyBufferToBuffer(fabric.state,offset,host,base+pitch,span)
    }
    device.queue.submit([command.finish()])
    await host.mapAsync(GPUMapMode.READ)
    const data=host.getMappedRange()
    for(const {id,shape,base} of live){
      const f=new Float32Array(data,base,pitch/4),d=new Float32Array(data,base+pitch,span/4)
      const b=pack.performers[shape]
      const grid=pack.models['actor'+shape+'0'].drapes[1]
      const transform=([x,y,z],bone)=>[0,4,8].map(i=>{const k=i+bone*24;return f[k]*x+f[k+1]*y+f[k+2]*z+f[k+3]})
      const roots=[8,14].map(index=>{
        const a=transform(b[index],index),end=transform(b[index+1],index)
        const delta=end.map((v,i)=>v-a[i])
        return {a,delta,size:hypot(...delta)}
      })
      const length=life.people[id].size
      const scale=max(length,life.people[id].width)
      let narrow=1,touch=-1
      for(let k=0;k<128;k++){
        const node=grid.nodes[k]
        const q=[d[12*k],d[12*k+1],d[12*k+2]]
        for(let i=3;i<7;i++){
          const v=node[i],amount=(v&1023)/1023
          const p=transform(node,v>>10)
          for(let j=0;j<3;j++)q[j]+=amount*p[j]
        }
        for(const {a,delta,size} of roots){
          const x=q[0]-a[0],y=q[1]-a[1],z=q[2]-a[2]
          const t=min(1,max(0,(x*delta[0]+y*delta[1]+z*delta[2])/(size*size)))
          const r=hypot(x-t*delta[0],y-t*delta[1],z-t*delta[2])
          const gap=r-scale*(.068-.026*t)
          if(gap<narrow){narrow=gap;touch=k}
          if(gap<-.002)inside++
          checks++
        }
      }
      if(!Number.isFinite(narrow))throw Error('Non-finite seam offset')
      profile(id,narrow*1000)
      if(narrow<-.002)collision.push({id,j,touch,mm:+(narrow*1000).toFixed(2)})
    }
    host.unmap()
  }
  host.destroy()
  for(const [id,values] of Object.entries(bins)){
    values.sort((a,b)=>a-b)
    summary[id]=[0,.5,1].map(q=>+values[Math.round(q*(values.length-1))].toFixed(1))
  }
  collision.sort((a,b)=>a.mm-b.mm)
  return {checks,inside,missing,summary,collision:collision.slice(0,12),errors:flightErrors}
})

