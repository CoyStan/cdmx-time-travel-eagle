// Controlled poses lit by the real plaza and the game's normal render path.
// Reload after a study to restore the live pedestrian routes.
async page=>{
  await page.waitForFunction(()=>window.game?.ready&&game.lab&&!document.getElementById("loading"))
  const config=await page.evaluate(()=>window.fitConfig||{})
  const m=await page.evaluate(async ({types=[0,1,2,3,4,5,6],pose=0,spin=0,at=3,x0=0,z0=83.1,active=false})=>{
    const {people}=game.life
    const saved=window.fitBase??=people.map(p=>({...p}))
    for(let j=0;j<people.length;j++)Object.assign(people[j],saved[j],{lane:null,x:3000})
    const ready=[]
    for(const [j,kind] of types.entries()){
      const a=people[j],X=x0+(j-(types.length-1)/2)*1.11
      const base=saved.find(i=>i.kind===kind)??saved[0]
      const r=active?{x:X,z:z0,dx:0,dz:1,length:10,yaw:spin}:null
      Object.assign(a,base,{x:X,y:1.614,z:z0,a:spin,kind,size:1,width:1,
        seed:pose+j*.63,behavior:.32,rate:0,lane:r,phase:0,speed:0,radius:0,
        job:0,paint:[0xe8b978,0x678985,0xf0dabb,0x984130,0xc89867,0x476275,0xe6c9a7][j],id:j,
        motion:[0,0,0,0],look:0,disturbance:0,sx:0,sz:0})
      ready.push([kind,game.ground.at(X,z0)])
    }
    await game.lab.shot({start:[x0,18,z0],at,lens:[x0-1.36,2.74,z0-7.79,x0,2.461,z0,35]})
    return ready
  },config)
  const views=config.views||{front:[-1.36,2.74,75.31,0,2.461,83.1,35],back:[2.93,2.995,90.64,0,2.46,83.1,35]}
  for(const [name,lens] of Object.entries(views)){
    await page.evaluate(async ({lens,at=3})=>{
      await game.lab.shot({start:[0,18,83.1],at,lens})
    },{lens,at:config.at})
    await page.screenshot({path:'output/playwright/v4/'+(config.name||'fit')+'-'+name+'.png'})
  }
  return [m,await page.evaluate(()=>[flightErrors,game.info.ms])]
}
