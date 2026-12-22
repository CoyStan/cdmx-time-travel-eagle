import {launch} from './tour.js'
import { clamp } from './flight.js'
import {random,V3} from './native/math.js'

const $=id=>document.getElementById(id)
const {sin,cos,atan2,hypot,PI}=Math
const wrap=a=>atan2(sin(a),cos(a))
const gold='#ffda8d'
function circle(ctx,r,fill,stroke,width){
  ctx.beginPath();ctx.arc(0,0,r,0,PI*2)
  if(fill){ctx.fillStyle=fill;ctx.fill()}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
}
function diamond(ctx,x,y,w,color){
  ctx.save();ctx.translate(x,y);ctx.rotate(PI/4);ctx.fillStyle=color;ctx.fillRect(-w/2,-w/2,w,w);ctx.restore()
}

function mapSystem(city){
  const ink=document.createElement('canvas')
  ink.width=ink.height=2400
  const pen=ink.getContext('2d'),r=random(1518)
  pen.translate(1200,1200);pen.scale(1.5,1.5)
  pen.fillStyle='#153c42';pen.fillRect(-800,-800,1600,1600)
  const block=(x,z,w,l,fill)=>{
    pen.fillStyle=fill;pen.fillRect(x-w/2,z-l/2,w,l)
  }
  for(let [x,z,w,l,g] of city.islands){
    block(x,z,w+1,l+1,'#ac9c70')
    block(x,z,w-2,l-2,g?'#596f50':'#836947')
    if(g)continue
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)block(x+w*.186*i,z+l*.186*j,w*.155,l*.155,r()>.6?'#aa8d5e':'#987e56')
  }
  for(let b of city.bridges)block(b.x,b.z,b.rot?4:b.span,b.rot?b.span:4,'#b8a579')
  block(0,0,220,220,'#dfba75');block(0,0,213,213,'#897355')
  for(let i=0;i<5;i++)block(0,-49,101-i*14,84-i*12,i%2?'#876b44':'#d1b177')
  block(0,42,10,134,'#cdaa72');block(0,0,218,9,'#cdaa72')
  for(let i=0;i<160000;i++)block(r()*1600-800,r()*1600-800,r()*2,.89,r()<.5?'#fff3':'#0003')
  const houses=city.flyThroughs||[]
  function draw(ctx,state,full=false,target=null,plan=null,rooms){
    const {yaw,p}=state
    const scale=ctx.canvas.width/400
    ctx.setTransform(scale,0,0,scale,200*scale,200*scale)
    ctx.clearRect(-200,-200,400,400)
    const mag=full?.225:1.01, rad=full?177:162
    circle(ctx,rad+14,'#101d20ce','#ffdea0bd',2)
    ctx.save();circle(ctx,rad,'#173c43');ctx.clip()
    if(!full){ctx.rotate(yaw);ctx.translate(-p.x*mag,-p.z*mag)}else ctx.rotate(PI/2)
    ctx.scale(mag,mag);ctx.drawImage(ink,-800,-800,1600,1600)
    for(const [x,z] of city.markets)diamond(ctx,x,z,full?18:7,'#a7e4da')
    for(const [x,y,z] of city.towers)diamond(ctx,x,z,full?15:6,'#ffce81')
    diamond(ctx,0,-44,full?36:12,'#fff2c8')
    // A pair of gold jambs on the actual axis of the opening. The
    // same bearings line up in the rotating inset and north-up atlas.
    if(!plan)for(const r of houses){
      if(!full&&hypot(r.x-p.x,r.z-p.z)>186)continue
      const chosen=rooms?.includes(r.id)
      ctx.save();ctx.translate(r.x,r.z);ctx.rotate(-r.face)
      ctx.scale(1/mag,1/mag)
      const w=full?4.5:7.5,d=full?5.5:10
      ctx.fillStyle=chosen?'#152e33':'#0c282bed'
      ctx.fillRect(-w-3,-d-2,w*2+6,d*2+4)
      ctx.fillStyle=chosen?'#ffdf8c':'#86fff5'
      ctx.fillRect(-w-1,-d,3,d*2);ctx.fillRect(w-2,-d,3,d*2)
      if(chosen)circle(ctx,16,null,'#ffe4a2',2)
      ctx.restore()
    }
    if(plan){
      const {course,index}=plan
      const gates=course.gates
      ctx.beginPath();ctx.lineJoin=ctx.lineCap='round'
      ctx.moveTo(course.start[0],course.start[2])
      for(const g of gates)ctx.lineTo(g.x,g.z)
      ctx.strokeStyle='#071715a1';ctx.lineWidth=6.5/mag;ctx.stroke()
      ctx.strokeStyle='#fbe3ab';ctx.lineWidth=2.9/mag;ctx.stroke()
      if(full){
        const last=gates[gates.length-1]
        diamond(ctx,course.start[0],course.start[2],13/mag,'#bffff1')
        diamond(ctx,last.x,last.z,11/mag,'#ffae54')
      }else{
        const g=gates[index]
        if(g){
          ctx.beginPath();ctx.moveTo(p.x,p.z);ctx.lineTo(g.x,g.z)
          ctx.strokeStyle='#ffad35';ctx.lineWidth=3.7/mag;ctx.stroke()
        }
        for(let i=index;i<gates.length;i++){
          const g=gates[i]
          diamond(ctx,g.x,g.z,i===index?14:9,i===index?'#ffbd55':'#faf2d1')
        }
      }
    }else if(target)diamond(ctx,target.x,target.z,23/mag,'#ffb532')
    ctx.restore()
    circle(ctx,rad,null,'#f7dfab',2)
    for(let j=0;j<64;j++){
      ctx.save();ctx.rotate(j*PI/32)
      ctx.fillStyle=j%4?'#e1bd7780':'#ffe8b6'
      ctx.fillRect(-1,rad+3,2,j%4?4:8)
      if(j%16===0)diamond(ctx,0,rad+13,9,gold)
      ctx.restore()
    }
    ctx.save()
    if(full){ctx.rotate(PI/2);ctx.translate(p.x*mag,p.z*mag);ctx.rotate(-yaw)}
    ctx.shadowColor='#000';ctx.shadowBlur=8;ctx.beginPath();ctx.moveTo(0,-23);ctx.lineTo(14,16);ctx.lineTo(0,9);ctx.lineTo(-14,16);ctx.closePath()
    ctx.fillStyle='#fff7db';ctx.strokeStyle='#1f311d';ctx.lineWidth=2;ctx.fill();ctx.stroke();ctx.restore()
    if(!full){
      ctx.save();ctx.translate(sin(yaw-PI/2)*154,-cos(yaw-PI/2)*154)
      circle(ctx,17,'#172321','#e9ce8e',1.5)
      ctx.fillStyle='#ffebbe';ctx.font='bold 20px Georgia';ctx.textAlign='center';ctx.fillText('N',0,7);ctx.restore()
    }
  }
  return draw
}

function compass(ctx,heading,target){
  ctx.setTransform(2,0,0,2,410,0);ctx.clearRect(-205,0,410,54)
  const alpha=ctx.createLinearGradient(-205,0,205,0)
  for(const [off,col] of [[0,'#ffffff00'],[.24,'#ffffffc9'],[.5,'#fff'],[.76,'#ffffffc9'],[1,'#ffffff00']])alpha.addColorStop(off,col)
  ctx.shadowColor='#001b3266';ctx.shadowBlur=5;ctx.shadowOffsetY=2
  ctx.fillStyle=alpha
  ctx.fillRect(-205,29,410,1)
  for(let i=0;i<72;i++){
    const x=wrap(i*PI/36-heading)*198
    if(Math.abs(x)>209)continue
    if(i%9===0){
      ctx.textAlign='center';ctx.font=(i%18===0?'700 15px':'600 10px')+' "Manrope Variable",sans-serif'
      ctx.fillText(['E','SE','S','SW','W','NW','N','NE'][i/9],x,21)
    }
    const h=i%9===0?7:i%3===0?5:3
    ctx.fillRect(x-.5,30-h,1,h)
  }
  diamond(ctx,0,37,7,gold)
  if(target!==null)diamond(ctx,clamp(wrap(target-heading)*198,-190,190),20,10,'#ffbd49')
}

export const starts=[launch,[-33,5.2,236,0],[70,78,36,.67],[-488,15,324,1.02]]
const courses=[
  {start:[0,12,471,0], gates:[[0,4.8,422],[0,3.1,352],[0,2.5,287],[0,3,217],[0,2,158]]},
  {start:[0,15,229,0],gates:[[0,12,165],[0,9,90],[0,13,12],[0,43,-38],[0,66,-91],[0,80,-170]]},
  {start:[43,27,475,0],gates:[[40,22,414],[6,17,345],[-61,22,295],[-138,27,283],[-194,17,240],[-204,23,163],[-163,24,92],[-92,28,51],[0,32,40],[82,26,60],[141,27,136]]}
]
const saved=k=>{try{return Number(localStorage.getItem('eagle1519-'+k))||0}catch{return 0}}
const save=(k,n)=>{try{localStorage.setItem('eagle1519-'+k,n)}catch{}}
const clock=n=>n.toFixed(2)+'s'

export function navigation(scene,pilot,audio,city,{departures=starts,restart,trials}={}){
  const state=pilot.state
  const draw=mapSystem(city)
  let current=-1,checkpoint=0,spawn=0,now=0,until=0,notified='',lastPaint=0,previousSkim=0
  let longest=saved('skim')
  const compass2d=$('compass').getContext('2d'),small=$('map').getContext('2d')
  const meshes=scene.gates??Array.from({length:3},()=>({
    visible:false,position:new V3(),rotation:new V3(),radius:1
  }))
  scene.gates=meshes
  const found=new Set()
  const names=[['Templo Mayor',0,-51,66],['Temple of the Wind',-47,63,31],['Canal market',-33,211,27],['Chinampas',-489,325,82],['Eastern market',29,-270,37],['Northern causeway',-692,0,59],['Lake Texcoco',0,733,81]]
  function toast(title,tag='',t=2.3){
    const n=$('notice')
    n.children[0].innerText=tag;n.children[1].innerText=title
    until=now+t;n.classList.add('show')
  }
  function saveSkim(){
    if(previousSkim>longest){
      longest=previousSkim
      save('skim',longest)
    }
  }
  function setCourse(id){
    // The next launch or a retry can interrupt a skim in progress.
    saveSkim()
    current=id;checkpoint=0
    const race=(trials?.courses??courses)[id]
    const origin=id<0?departures[spawn]:race.start
    const local=restart?.(origin,id,spawn,race?.plunge)
    if(!restart)pilot.reset(...origin)
    until=0;lastPaint=-1;notified='';previousSkim=0
    $('notice').classList.remove('show')
    $('objective').textContent=$('target').textContent=''
    if(trials)trials.start(id,meshes,local)
    else showRings()
  }
  function showRings(){
    meshes.forEach((m,i)=>{
      const course=courses[current],at=checkpoint+i
      const gate=course?.gates[at]
      m.visible=!!gate
      if(!gate)return
      m.position.set(...gate)
      const last=course.gates[at-1]||course.start, next=course.gates[at+1]||gate
      m.rotation.y=atan2(last[0]-next[0],last[2]-next[2])
      m.radius=[4.6,9,12][current]
      m.scale?.setScalar(m.radius)
    })
  }
  showRings()
  function free(id){spawn=id;setCourse(-1)}
  function update(time,flying,force=false){
    now=time
    const {p,heading,skimLength}=state
    if(until<time)$('notice').classList.remove('show')
    let marker=meshes[0].visible?meshes[0].position:null
    let bearing=marker?atan2(marker.x-p.x,p.z-marker.z):null
    if(trials?.active&&flying){
      trials.update()
      marker=meshes[0].visible?meshes[0].position:null
      bearing=marker?atan2(marker.x-p.x,p.z-marker.z):null
    }else if(!trials&&current>=0&&marker&&flying){
      let dist=marker.distanceTo(p),dr=wrap(bearing-heading)
      $('objective').textContent='Gate '+(checkpoint+1)+' / '+courses[current].gates.length+'   ·   '+clock(state.raceTime??state.elapsed)
      $('target').textContent=(dr<-.5?'◀  ':'')+Math.ceil(dist)+' m'+(dr>.5?'  ▶':'')+(marker.y-p.y>8?'  ↑':marker.y-p.y<-8?'  ↓':'')
      if(dist<meshes[0].radius+1.8){
        checkpoint++
        if(checkpoint>=courses[current].gates.length){
          const t=state.raceTime??state.elapsed,record=!saved(current)||t<saved(current)
          if(record)save(current,t)
          toast(clock(t),record?'New best time':'Course complete',4)
          audio?.chime('finish')
          current=-1;spawn=0
          $('objective').textContent=$('target').textContent=''
        }else audio?.chime('gate')
        showRings()
      }
    }else if(flying){
      if(skimLength>5){
        $('objective').textContent='Water skim  ·  '+Math.floor(skimLength)+' m'
        previousSkim=skimLength
      }else if(previousSkim>0){
        $('objective').textContent=''
        if(previousSkim>longest){
          if(previousSkim>20&&until<time){audio?.chime('gate');toast(Math.round(previousSkim)+' m','Longest skim')}
          saveSkim()
        }
        previousSkim=0
      }
      for(const [name,x,z,r] of names){
        if(hypot(x-p.x,z-p.z)>r||found.has(name)||until>=time)continue
        found.add(name);toast(name,'Discovered  ·  '+found.size+' / '+names.length);audio?.chime('discover')
      }
      if(!state.instinct&&hypot(p.x,p.z)>845&&notified!=='return'){
        toast('Returning to the island','Lake Texcoco');notified='return'
      }else if(hypot(p.x,p.z)<820)notified=''
    }
    if(time-lastPaint<.04&&!force)return
    lastPaint=time
    const label=state.waterRun?(state.waterRun.emerge?'Surfacing':'Underwater'):state.entryPitch?'Plunging':state.breach>.12?'Breaching':
      state.wall?state.wallAim?.wet?'Canal slide':'Wall skim':state.focusTurn>.37?'Carving':state.target?'Swooping':
      state.waterDrive?'Skipping':state.pivot>.69?'Power turn':state.tuck>.52?'Tucked':state.brake>.52?'Braking':state.skim>.43?'Skimming':state.pop>0?'Vaulting':state.dive>.3?'Diving':state.glide>.2?'Climbing':state.flap>.52?'Flapping':Math.abs(state.bank)>.42?'Banking':'Gliding'
    $('mode').textContent=label
    $('height').textContent=state.depth>.04?'−'+state.depth.toFixed(1):Math.round(p.y)
    $('speed').textContent=Math.round(state.speed*3.6)
    compass(compass2d,heading,bearing)
    draw(small,state,false,marker,trials?.active&&marker?trials.run:null)
  }
  function menu(){
    const ctx=$('atlas').getContext('2d')
    if(trials)trials.menu(c=>draw(ctx,state,true,null,{course:c,index:0}))
    else{
      draw(ctx,state,true,meshes[0].visible?meshes[0].position:null)
      document.querySelectorAll('.route span').forEach((e,i)=>e.textContent=saved(i)?clock(saved(i)):courses[i].gates.length+' gates')
    }
    $('record').textContent=Math.round(Math.max(longest,state.bestSkim))+' m'
  }
  function preview(id,rooms){
    const [x,,z,yaw]=departures[id]
    draw($('atlas').getContext('2d'),{p:{x,z},yaw},true,null,null,rooms)
  }
  return {update,menu,free,preview,saveSkim,setCourse,reset:()=>setCourse(current),toast,trials}
}
