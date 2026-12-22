import {gates} from './space.js'
const $=id=>document.getElementById(id)
export function inFlight(s,rift,heroes){
  const sparks=$('sparks')
  const dust=Array.from({length:76},(_,i)=>{
    const piece=document.createElement('i')
    piece.style.background=i%4?'#ffe3a0':'#09262a'
    sparks.appendChild(piece)
    return piece
  })
  function burst(){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
    dust.forEach((piece,i)=>{
      const a=i*137.51,d=27+(i*17)%51
      piece.animate([0,.4,1].map(t=>({
        transform:'rotate('+(a+t*49)+'deg) translateX('+(d*(.12+t))+'vmax) rotate('+t*312+'deg) scale('+(1+2*t)+')',
        opacity:t===1?0:.95
      })),{duration:450,easing:'ease-out'})
    })
  }
  const write=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value}
  function refresh(){
    document.documentElement.classList.toggle('future',s.modern)
    write('previewEra',s.modern?'2026   ·   Ver 1519  ⇄':'1519   ·   Ver 2026  ⇄')
    write('eraName',s.modern?'2026 · Ciudad de México':'1519 · Tenochtitlan')
    write('discovered',rift.found.size+' / 6')
    const {x,z,y}=s.p
    let near=Infinity,name=''
    if(s.modern)for(const h of heroes){
      const d=Math.hypot(x-h.x,z-h.z)
      if(d<near&&d<88){near=d;name=h.name.split(/,| \(/)[0]}
    }
    else name=Math.hypot(x,z+49)<147?'Templo Mayor':Math.abs(x)<26&&z>80&&z<535?'Canal de Tlacopan':Math.hypot(x,z)>680?'Lago de Texcoco':''
    write('landmark',rift.lift?'↑  Corriente ascendente':name)
    let range=Infinity,hint=''
    gates.forEach(([a,h,b],i)=>{
      if(rift.found.has(i))return
      const d=Math.hypot(a-x,h-y,b-z)
      if(d>=range)return
      range=d
      const angle=Math.atan2(a-x,z-b)+s.yaw
      const turn=Math.atan2(Math.sin(angle),Math.cos(angle))
      hint=(turn<-.28?'‹  ':turn>.28?'›  ':'◇  ')+Math.round(d)+' m'+(h>y+6?'  ↑':h<y-6?'  ↓':'')
    })
    write('waypoint',hint||'Completo')
  }
  return {burst,refresh}
}
