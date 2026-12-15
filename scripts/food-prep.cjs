// The living player never synchronises on joint readback. For tuning,
// take simultaneous measurements in the actual game on the owner's GPU.
async page=>page.evaluate(async()=>{
  const {gpu:{device},lab,life,view,scene,city}=game
  const {at=1,frames=232,step=1/24,market=2,flight=false,
    start=flight?[-46,3.14,230,0,13]:[-36,12,206,0,14]}=window.kitchenStudy||{}
  const [x,z]=city.markets[market]
  const lens=[x,6.74,z-2,x+9,3,z-4,59]
  await lab.shot({start,at,lens:flight?undefined:lens})
  const samples=city.shops.filter(p=>p.market===market&&p.worker.preparing)
  const size=32*96
  const bytes=device.createBuffer({size:size*samples.length,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
  const N=scene.pack.performers
  const diff=(a,b)=>a.map((v,i)=>v-b[i])
  const d3=(a,b)=>Math.hypot(...diff(a,b))
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
  const stats={},out={},prior=new Map()
  let frame=0
  for(;frame<frames;frame++){
    const turn=flight?lab.tick({brake:true},step):lab.dolly(lens,frame*step,step)
    const cmd=device.createCommandEncoder()
    samples.forEach(({worker:p},i)=>cmd.copyBufferToBuffer(view.actors,p.id*size,bytes,i*size,size))
    device.queue.submit([cmd.finish()])
    await bytes.mapAsync(GPUMapMode.READ)
    const f=new Float32Array(bytes.getMappedRange())
    for(const [j,s] of samples.entries()){
      const {worker:p,kind:t,scale:m}=s
      const mark=(text,value,side=0)=>{
        const key=t+text
        if(!Number.isFinite(value))throw Error('Invalid pose '+p.id+' '+frame)
        if(!stats[key])stats[key]=[]
        stats[key].push(value)
        if(!out[key]||value>out[key][0])out[key]=[value,p.id,frame,side,p.disturbance]
      }
      function place(index,x=0,y=0,z=0){
        const base=(j*32+index)*24
        const [a,b,c]=N[p.kind][index]||[0,0,0]
        return [0,4,8].map(k=>f[base+k]*(a+x)+f[base+k+1]*(b+y)+f[base+k+2]*(c+z)+f[base+k+3])
      }
      const tool=place(20)
      const d=[tool[0]-s.x,tool[2]-s.z]
      const y=(tool[1]-s.y)/m
      const v=(d[0]*Math.sin(s.yaw)+d[1]*Math.cos(s.yaw))/m
      const id=p.id,prev=prior.get(id),hands=[]
      const head=place(4,0,.044,.033)
      mark('Alert',p.disturbance)
      if(t===0){
        const u=(v-.519)/.244,surface=.227-.048*u+.016*u*u
        mark('ShoeMm',1000*(y-.046-surface))
        mark('SlideCm',v*100)
      }
      for(const [i,side] of [[10,1],[16,-1]]){
        const shoulder=place(i-2),elbow=place(i-1),wrist=place(i)
        const hand=place(i,-.022*side,-.091,.014)
        const fore=diff(wrist,elbow),palm=diff(hand,wrist)
        mark('BendDeg',Math.acos(Math.min(1,Math.max(-1,dot(fore,palm)/(Math.hypot(...fore)*Math.hypot(...palm)))))*180/Math.PI,side)
        mark('ReachCm',100*d3(shoulder,wrist),side)
        const k=hands.length
        if(prev)mark('PalmSpeed',d3(hand,prev[k])/step,side)
        hands.push(hand)
        const target=t===0?place(20,.133*side,.057,.002):
          t===1&&side>0?place(20,.019,-.021,-.018):
          t===2&&side<0?place(20,-.031,.117,-.008):
          t===3?place(20,side*.083,-.048,.006):null
        if(target)mark('MissMm',d3(hand,target)*1000,side)
      }
      if(prev)mark('HeadSpeed',d3(head,prev[2])/step)
      prior.set(id,[...hands,head])
    }
    bytes.unmap()
  }
  bytes.destroy()
  const summary={}
  for(const [label,a] of Object.entries(stats)){
    a.sort((a,b)=>a-b)
    const bad=out[label]
    summary[label]=[a.length,...[0,.5,.95,.99,1].map(q=>+a[Math.round(q*(a.length-1))].toFixed(3)),...bad.slice(1)]
  }
  return {workers:samples.length,summary,at,frames,step,start,errors:flightErrors}
})
