import {silentBrowser,silentPage} from '../silent-player.mjs'
import {pathToFileURL} from 'node:url'
let browser
try{
  browser=await silentBrowser()
  const page=await silentPage(browser)
  await page.goto(pathToFileURL('output/low/Tenochtitlan.html').href+'?review=buffer')
  await page.waitForFunction(()=>window.flightErrors?.length||window.game?.ready,null,{timeout:240000})
  const status=await page.evaluate(()=>({errors:window.flightErrors,info:window.game?.info,ready:window.game?.ready}))
  console.log(JSON.stringify(status))
  if(!status.ready)process.exitCode=1
}catch(e){
  console.log(e.message.split('\n').filter(v=>v.includes('[err]')||v.includes('Error')||v.includes('failed')).slice(-6).join('\n')||e.message.slice(0,360))
  process.exitCode=1
}finally{await browser?.close()}
