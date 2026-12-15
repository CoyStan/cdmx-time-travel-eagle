import {build,stops} from './world.js'
import {renderer} from './gl.js'
import coast from './coast.json' with {type:'json'}
const $=id=>document.getElementById(id),canvas=$('sky'),map=$('map'),ctx=map.getContext('2d'),dialog=document.querySelector('dialog')
let gpu
try{gpu=renderer(canvas)}catch(e){$('title').textContent=e.message;throw e}
let dirty=true,city=0,p,yaw,bank,world,speed,t=0,last=0,paused=true,trip=null,drag=null
const keys=new Set(),{sin,cos,acos,PI}=Math,rad=PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
function pause(v){dirty=true;paused=v;$('pause').textContent=v?'Fly':'Pause'}
function reset(){
 dirty=true
 p=[0,city===2||city===3||city===4?47:28,city>=2?166:108];yaw=bank=0;speed=14;drag=null
}
function select(k){
 city=k;world=build(k);gpu.load(world);reset()
 const [name,year,label]=stops[k]
 $('title').textContent=name;$('era').textContent='Flight of the eagle   /   '+year;$('place').textContent=label
 map.style.display='none';trip=null;$('home').textContent='Approach'
}
const point=([,,,lat,lon])=>[cos(lat*rad)*sin(lon*rad),sin(lat*rad),cos(lat*rad)*cos(lon*rad)]
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0)
function route(k){
 const a=point(stops[city]),b=point(stops[k]),angle=acos(clamp(dot(a,b),-1,1))
 return {a,b,k,angle,km:Math.round(angle*6371),f:0}
}
function navigate(k){
 dialog.close();keys.clear()
 if(k===city){reset();return}
 trip=route(k);map.style.display='block';$('home').textContent='Arrive';pause(false)
 $('title').textContent=stops[city][0]+' → '+stops[k][0]
 $('era').textContent=stops[city][1]+'   /   '+stops[k][1]
 $('place').textContent='Great-circle crossing · accelerated time'
}
function atlas(){
 if(trip){select(trip.k);pause(true)}
 $('routes').replaceChildren()
 stops.forEach(([name,year],k)=>{
  const button=document.createElement('button')
  button.innerHTML='<b>'+name+'</b><span>'+year+'　·　'+(city===k?'Here':route(k).km.toLocaleString()+' km')+'</span>'
  button.onclick=()=>navigate(k);$('routes').append(button)
 })
 keys.clear();dialog.showModal()
}
const land=coast.map(poly=>poly.map(([lon,lat])=>point([0,0,0,lat,lon])))
function crossing(dt){
 const {a,b,angle,k,km}=trip
 const f=trip.f=Math.min(1,trip.f+dt/9)
 const along=u=>a.map((v,i)=>(v*sin((1-u)*angle)+b[i]*sin(u*angle))/sin(angle))
 const mid=along(.5),lon=Math.atan2(mid[0],mid[2]),lat=Math.asin(mid[1])
 const right=[cos(lon),0,-sin(lon)],up=[-sin(lat)*sin(lon),cos(lat),-sin(lat)*cos(lon)]
 const w=innerWidth,h=innerHeight,r=Math.min(w*.425,h*.355),cx=w/2,cy=h*.53
 if(map.width!==w||map.height!==h){map.width=w;map.height=h}
 const xy=v=>[cx+r*dot(right,v),cy-r*dot(up,v)]
 ctx.fillStyle='#0a191f';ctx.fillRect(0,0,w,h)
 const grad=ctx.createRadialGradient(cx-r*.4,cy-r*.55,0,cx,cy,r)
 grad.addColorStop(0,'#326575');grad.addColorStop(1,'#102e39')
 ctx.fillStyle=grad;ctx.beginPath();ctx.arc(cx,cy,r,0,2*PI);ctx.fill()
 ctx.strokeStyle='#6f9699';ctx.stroke()
 ctx.strokeStyle='#96b5a0';ctx.lineWidth=.9
 ctx.beginPath()
 for(const poly of land){
  let first=true
  for(const v of poly){
   if(dot(mid,v)<0){first=true;continue}
   if(first)ctx.moveTo(...xy(v));else ctx.lineTo(...xy(v));first=false
  }
 }
 ctx.stroke()
 for(const [u,color] of [[1,'#c1a062'],[f,'#ffecb7']]){
  ctx.strokeStyle=color;ctx.lineWidth=u===1?1:3;ctx.beginPath()
  for(let i=0;i<=120;i++)ctx.lineTo(...xy(along(u*i/120)))
  ctx.stroke()
 }
 for(const v of [a,b,along(f)]){
  ctx.fillStyle='#fff1bd';ctx.beginPath();ctx.arc(...xy(v),v===a||v===b?3:5,0,2*PI);ctx.fill()
 }
 ctx.font='15px Georgia';ctx.fillText(stops[city][0],...xy(a).map((v,i)=>v+(i?22:0)))
 ctx.fillText(stops[k][0],...xy(b).map((v,i)=>v+(i?-13:0)))
 $('read').textContent=Math.round(km*(1-f)).toLocaleString()+' km to arrival'
 if(f>=1){select(k);pause(true)}
}
$('open').onclick=atlas;$('close').onclick=()=>dialog.close()
$('pause').onclick=()=>pause(!paused)
$('home').onclick=()=>{if(trip)select(trip.k);else reset();pause(true)}
addEventListener('keydown',e=>{
 if(dialog.open)return
 if(e.code==='Space'&&e.target.tagName==='BUTTON')e.target.blur()
 if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault()
 if(e.repeat)return
 if(e.code==='Space')pause(!paused)
 if(e.code==='KeyH')document.body.classList.toggle('photo')
 if(e.code==='KeyM')atlas()
 if(e.code==='KeyR')$('home').click()
 if(e.code.startsWith('Arrow')||['KeyW','KeyA','KeyS','KeyD'].includes(e.code))pause(false)
 keys.add(e.code)
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',()=>{keys.clear();drag=null})
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,s:0,v:0};pause(false)}
canvas.onpointermove=e=>{if(drag){drag.s=clamp((e.clientX-drag.x)/86,-1,1);drag.v=clamp((drag.y-e.clientY)/80,-1,1)}}
canvas.onlostpointercapture=()=>drag=null
const down=(...k)=>+k.some(x=>keys.has(x))
addEventListener('resize',()=>dirty=true)
function loop(now){
 if(paused&&!dirty){last=now;requestAnimationFrame(loop);return}
 dirty=false
 const dt=paused||dialog.open?0:Math.min(.09,(now-last)*.001);last=now;t+=dt
 if(trip){crossing(dt);requestAnimationFrame(loop);return}
 const steer=drag?.s??(down('ArrowRight','KeyD')-down('ArrowLeft','KeyA'))
 const climb=drag?.v??(down('ArrowUp','KeyW')-down('ArrowDown','KeyS'))
 speed+=((down('ShiftLeft','ShiftRight')?32:14)-speed)*dt*2.4
 bank+=(steer*.6-bank)*dt*3.7;yaw+=bank*dt*1.34
 p[0]+=sin(yaw)*speed*dt;p[2]-=cos(yaw)*speed*dt;p[1]=clamp(p[1]+climb*dt*14,2,190)
 let floor=2
 for(const [x,z,w,d,h] of world.colliders){
  const gap=Math.max(Math.abs(p[0]-x)-w,Math.abs(p[2]-z)-d)
  if(gap<22)floor=Math.max(floor,h+2-Math.max(0,gap)*1.8)
 }
 p[1]=Math.max(p[1],floor)
 if(Math.hypot(p[0],p[2])>405){reset();pause(true);atlas()}
 gpu.frame(p,yaw,-.19+climb*.13,bank,t)
 $('read').textContent=Math.round(p[1])+' m　 /　'+Math.round(speed*3.6)+' km/h'
 requestAnimationFrame(loop)
}
select(0);pause(true);requestAnimationFrame(loop)
