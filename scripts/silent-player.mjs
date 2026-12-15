// Only isolated file:// sessions. No network, accounts, playback or device audio.
// Keep the short-lived browser profiles and scratch space in the private build.
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
const temp=resolve('output/low/tmp')
const home=resolve('output/low/home')
for(const path of [temp,home])mkdirSync(path,{recursive:true})
process.env.TMPDIR=temp
export async function silentBrowser(){
  const binary=process.env.EAGLE_SHELL
  return chromium.launch({...(binary?{executablePath:binary}:{}),headless:true,
    env:{PATH:'/usr/bin:/bin',HOME:home,TMPDIR:temp,XDG_CACHE_HOME:home,XDG_CONFIG_HOME:home},
    args:['--mute-audio','--disable-audio-output','--enable-gpu','--no-first-run',
      '--disable-background-networking','--disable-component-update','--disable-sync',
      '--no-default-browser-check','--disable-extensions','--disable-breakpad',
      '--host-resolver-rules=MAP * ~NOTFOUND','--disable-domain-reliability',
      '--disable-background-timer-throttling','--disable-backgrounding-occluded-windows',
      '--use-webgpu-adapter=swiftshader','--use-angle=swiftshader']})
}
export async function silentPage(browser,options={}){
  const page=await browser.newPage({...options,offline:true,serviceWorkers:'block'})
  await page.context().route(/^https?:/i,r=>r.abort('blockedbyclient'))
  await page.addInitScript(()=>{
    for(const key of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext'])
      Object.defineProperty(window,key,{value:undefined})
    HTMLMediaElement.prototype.play=()=>Promise.reject(new DOMException('silent'))
  })
  return page
}
