import {openPlayer,install} from './paired-flight.mjs'
import {flights} from './flight-lines.mjs'
import {mkdirSync} from 'node:fs'
const [file,out]=process.argv.slice(2)
mkdirSync(out,{recursive:true})
const {browser,page,errors}=await openPlayer(file,1088,612)
try{
  await page.evaluate(install)
  await page.evaluate(start=>rigStart({start,label:'tree'}),flights.tree.start)
  for(const n of [119,122,123,124,125,126,127,128,129,131,133,135,137,139,142,149,155,161,168,174,180,184]){
    await page.evaluate(async n=>{
      await rigTo(n)
      const {camera:c,lab,view,p}=game
      window.orbitSaved={pos:c.position.array(),rot:c.rotation.array(),fov:c.fov}
      c.position.set(6.45,3.01,208.74)
      c.lookAt(new p.constructor(11.3,3.36,209.84))
      c.fov=36
      view.resetHistory()
      await lab.present()
      await lab.present()
    },n)
    await page.screenshot({path:out+'/side-'+n+'.jpg',type:'jpeg',quality:96})
    await page.evaluate(()=>{
      const {camera:c,view}=game
      c.position.set(...orbitSaved.pos)
      c.rotation.set(...orbitSaved.rot)
      c.fov=orbitSaved.fov
      view.resetHistory()
    })
  }
  console.log(errors)
}finally{await browser.close()}
