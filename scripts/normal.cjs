// Run against the primary URL without a query or the review utilities.
// Use real key press events on the ordinary game surface.
async page=>{
  await page.waitForFunction(()=>window.game?.ready&&!document.getElementById('loading'))
  const states=[]
  const path='output/playwright/v4/'+(await page.evaluate(()=>window.flightLabel||'launch'))
  const snap=async (name,dt)=>{
    const ms=dt*1e3-(Date.now()-start)
    if(ms>0)await page.waitForTimeout(ms)
    const p=await page.evaluate(()=>[game.info.frames,...Object.values(game.p).slice(0,3),game.pilot.state.speed,game.pilot.state.hitCount])
    states.push([name,...p])
    await page.screenshot({path:path+'-'+name+'.jpg',type:'jpeg',quality:94})
  }
  await page.evaluate(()=>{game.intervals.length=0;game.info.history.length=0})
  await page.keyboard.press("g")
  const start=Date.now()
  await snap("launch",.555)
  await snap("water",3.885)
  await snap("skim",6.887)
  await page.keyboard.down("a")
  await snap("bank",7.472)
  await page.keyboard.up("a")
  await page.keyboard.down("Space")
  await snap("recover",8.707)
  await page.keyboard.up("Space")
  await page.keyboard.press("p")
  const result=await page.evaluate(()=>{
    const s=game.info
    function dist(q){
      const v=q.slice().sort((a,b)=>a-b)
      return [v.length,...[.5,.90,.95,.99,1].map(f=>Number(v[Math.floor(f*(v.length-1))]?.toFixed(2)))]
    }
    return {size:s.size,errors:flightErrors,intervals:dist(game.intervals),gpu:dist(s.history.map(h=>h.total)),
      shaderMessages:s.shaders.flatMap(m=>m.messages),device:s.architecture}
  })
  return {states,...result}
}
