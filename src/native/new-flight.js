// A change of solar elevation loads a different solution for light
// transport in the streets. Preserve this paused flight in its own tab.
import {sunlight} from './surface-light.js'
const high=sunlight(location.search)[1]>.6
const button=document.getElementById('sunlightShift')
const choice=new URLSearchParams(location.search).get('sun')??(high?'high':'low')
const bar=document.createElement('div')
bar.id='sunStations'
bar.setAttribute('role','group')
bar.setAttribute('aria-label','New flight in different light')
const note=document.createElement('span')
note.textContent='New light ↗'
bar.append(note)
for(const [key,title] of [['low','Sunrise'],['high','Market'],['court','Court'],['copal','Copal'],['comal','Comal'],['lake','Canal'],['bridge','Bridge']]){
  const target=new URL(location.href)
  target.search=''
  target.hash=''
  target.searchParams.set('sun',key)
  const b=key===(high?'low':'high')?button:document.createElement('button')
  b.type='button'
  b.textContent=title
  b.title='New flight in '+title.toLowerCase()+' light, opens a new tab'
  b.setAttribute('aria-label',b.title)
  b.setAttribute('aria-pressed',String(choice===key))
  b.onclick=()=>window.open(target.href,'_blank','noopener')
  bar.append(b)
}
document.getElementById('resumeBar').before(bar)
