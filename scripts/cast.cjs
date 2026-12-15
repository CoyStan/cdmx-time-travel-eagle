// Portrait check with the real crowd atlas, light, actor compute and views.
// Read just the posed head, then place a world camera by its axes.
// Set window.castStudy on the local reviewer, then run this file from
// playwright-cli run-code. No GPU mapping in the pilot.
async page=>{
  const {label,at=3,near=[-33.47,5.91,215.242],fov=33,distance=.644,joint=4,focus=[0,.027,.039],
    targets=[474,461,465,397,459,475,440,463,464,388,438,345],yaw=.294,rise=.04}=await page.evaluate(()=>castStudy)
  if(!/^[a-z0-9_]+$/i.test(label))throw Error('Simple names only')
  await page.evaluate(async({start,at})=>game.lab.shot({start,at}),{start:near,at})
  const shots=await page.evaluate(async({targets,yaw,rise,distance,fov,joint,focus})=>{
    const {view,scene,gpu,life}=game
    const size=96*32
    const host=gpu.device.createBuffer({size:targets.length*size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
    const enc=gpu.device.createCommandEncoder()
    for(let i=0;i<targets.length;i++)enc.copyBufferToBuffer(view.actors,targets[i]*size,host,i*size,size)
    gpu.device.queue.submit([enc.finish()])
    await host.mapAsync(GPUMapMode.READ)
    const f=new Float32Array(host.getMappedRange())
    const {sin,cos}=Math
    const result=targets.map((id,i)=>{
      const a=life.people.find(p=>p.id===id)||life.boats.find(p=>p.id===id)
      const kind=a.kind===undefined||a.sweep?4:a.kind
      const stem=scene.pack.performers[kind][joint]
      const n=(i*32+joint)*24
      const local=(x,y,z)=>[0,4,8].map(k=>f[n+k]*(stem[0]+x)+f[n+k+1]*(stem[1]+y)+f[n+k+2]*(stem[2]+z)+f[n+k+3])
      const Y=typeof yaw==='number'?yaw:yaw[i]
      const look=local(...focus)
      const lens=[...local(focus[0]+sin(Y)*distance,focus[1]+.002+rise*distance,focus[2]+.017+cos(Y)*distance),...look,fov]
      if(Math.hypot(...look)<.01)throw Error('No pose for person '+id)
      return {id,kind,lens}
    })
    host.unmap();host.destroy()
    return result
  },{targets,yaw,rise,distance,fov,joint,focus})
  for(const {id,lens} of shots){
    const s=await page.evaluate(async info=>game.lab.shot(info),{start:near,at,lens})
    await page.screenshot({type:'jpeg',quality:96,path:'output/playwright/v4/'+label+'-'+id+'.jpg'})
  }
  return {shots,errors:await page.evaluate(()=>flightErrors)}
}
