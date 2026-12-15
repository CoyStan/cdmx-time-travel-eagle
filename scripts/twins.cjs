// Microbenchmark for WebGPU pass choices. Compare the same camera and
// instant, alternating order on every repetition. Do not infer real-time
// pacing from this run. It explicitly waits for measurement after a draw.
async page=>page.evaluate(async()=>{
  const {view,lab,info,gpu:{device},pilot,camera}=game
  const {start=[-112,11.39,210.57,-Math.PI/2,14.8],at=13,
    keys=[[194,232,'stoop'],[251,474,'brake'],[395,461,'steer',-1],[472,836,'stoop']],
    route=[81,188,255,320,360,408,471,588,668],repeat=8,
    variants=[{visibility:2,casters:0,fibres:0,reflectedFibres:0},{visibility:6,casters:1,fibres:1,reflectedFibres:1}],
    still,controls={}}=window.twinOptions||{}
  if(!device.features.has('timestamp-query'))throw Error('Requires timestamp queries')
  const prior={...view.controls}
  const samples={}
  const reset=(variant={})=>Object.assign(view.controls,prior,controls,variant)
  async function compare(label,t){
    const times=variants.map(()=>[])
    const eye=camera.position.array()
    await device.queue.onSubmittedWorkDone()
    info.benchmark=true
    let misses=0
    const order=variants.map((_,i)=>i)
    for(let k=0;k<=repeat;k++){
      if(k%2===0)order.push(order.shift())
      order.reverse()
      for(const id of order){
        reset(variants[id])
        info.history.length=0
        view.render(t,0,pilot.state)
        await device.queue.onSubmittedWorkDone()
        const entry=info.history[0]
        if(!k)continue
        if(entry)times[id].push(entry)
        else misses++
      }
    }
    samples[label]={eye,misses,times}
    reset()
    info.benchmark=false
  }
  reset()
  try{
    if(still){
      for(const [k,q]of Object.entries(still)){
        const {time}=await lab.shot(q)
        await compare(k,time)
      }
    }else{
      await lab.shot({start,at})
      for(let j=0;j<=route.at(-1);j++){
        const ctrl={}
        for(const [lo,hi,key,val=true] of keys)if(j>=lo&&j<hi)ctrl[key]=val
        const time=lab.tick(ctrl)
        if(route.includes(j))await compare(j,time)
        else if(j%7===0)await device.queue.onSubmittedWorkDone()
      }
    }
  }finally{
    info.benchmark=false
    Object.assign(view.controls,prior)
  }
  return {device:info.architecture,size:info.size,controls,variants,errors:flightErrors,samples}
})
