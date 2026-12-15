// Local Playwright CLI, on a game URL with ?review=1. For example
//   eval '()=>{window.surveyRequest={label:"banks",views:["skim","ferry","rock"]}}'
//   run-code --filename=scripts/survey.cjs
// All captures read the displayed browser surface. No image effects offline.
async page=>{
  await page.waitForFunction(()=>window.game?.ready&&!document.getElementById('loading'))
  const options=await page.evaluate(()=>window.surveyRequest||{})
  const {views=['sunrise','canal','skim','span','stalls','trader','plaza','summit','rooftops','district','aerial','basin','fields','portrait'],
    label='current',format='jpg',quality=94,controls={}}=options
  const old=await page.evaluate(controls=>{
    const prior={...game.view.controls}
    Object.assign(game.view.controls,controls)
    return prior
  },controls)
  const result=[]
  const shots=Array.isArray(views)?Object.fromEntries(views.map(v=>[v,v])):views
  try {
    for(const [id,station] of Object.entries(shots)){
      const stats=await page.evaluate(async ({station,prior,base})=>{
        const {lab,view,gpu}=game
        Object.assign(view.controls,prior,base,station.controls)
        const s=await lab.shot(station)
        const round=x=>+x.toFixed(3)
        const p=[s.x,s.y,s.z].map(round)
        if(!view.meter)return {p}
        const {device}=gpu
        const data=gpu.buffer('Review exposure',16,GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ)
        const cmd=device.createCommandEncoder()
        cmd.copyBufferToBuffer(view.meter,0,data,0,16)
        device.queue.submit([cmd.finish()])
        await data.mapAsync(GPUMapMode.READ)
        const [iris,key,demand]=Array.from(new Float32Array(data.getMappedRange())).map(round)
        data.unmap();data.destroy()
        return {p,iris,key,demand}
      },{station,prior:old,base:controls})
      if(!/^[a-z0-9_.-]+$/i.test(id+label))throw new Error('Use a simple shot name')
      const path='output/playwright/v4/'+label+'-'+id+'.'+format
      await page.screenshot({path,...(format==='jpg'?{type:'jpeg',quality}:{type:'png'})})
      result.push({id,...stats})
    }
  } finally {
    await page.evaluate(p=>Object.assign(game.view.controls,p),old)
  }
  return {result,...await page.evaluate(()=>({errors:flightErrors,ms:game.info.ms?.total,size:game.info.size}))}
}
