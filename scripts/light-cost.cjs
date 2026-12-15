// Run with the local Playwright CLI against /?review=1. Warm each shot.
// Device timestamps can overlap on the Apple GPU. Compare the full span.
async page=>{
  const data=await page.evaluate(async()=>{
    const {view,lab,info}=game
    const toggles=window.lightToggles||[{refraction:0},{refraction:1}]
    const prior={...view.controls}
    const views=window.costViews||['canal','skim','span','sunrise','trader']
    const samples=window.costSamples||108
    const runs=[]
    for(let i=0;i<views.length;i++){
      const name=views[i]
      for(const controls of (i%2?Array.from(toggles).reverse():toggles)){
        Object.assign(view.controls,prior,controls)
        await lab.shot(name)
        info.history.length=0
        for(let f=0;f<samples;f++)await lab.present(1/60)
        const ms=info.history.map(t=>+t.total.toFixed(3)).sort((a,b)=>a-b)
        runs.push({name,controls,ms,median:ms[Math.floor(ms.length*.5)]})
      }
    }
    Object.assign(view.controls,prior)
    return {runs,size:info.size,errors:flightErrors}
  })
  return data
}
