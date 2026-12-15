import {surf as S} from './materials.js'
import {SOLID,DETAIL,LIVE} from './scene.js'
import {random} from './math.js'
import {hangPanel} from './washline.js'
import {roofLight} from './roof-light.js'
import {dressRoom} from './room-detail.js'

// A conversion of an existing ground floor. One local coordinate frame
// places the rendered pieces, their contact volumes and the pilot's two
// openings. No infill, invisible throat, or material that disappears on
// approach. A wing or a lens can still strike either reveal.
export function windowHouse({scene,city,ground,mass:build,room}){
  const {x,y,z,face,width:W,depth:D,height:H,wall:T,main,band,seed}=room
  const c=Math.cos(face),s=Math.sin(face),rng=random(seed^7146399)
  const loc=(u,v)=>[x+u*c+v*s,z-u*s+v*c]
  // Keep material phase local to this room so extra pottery or a lintel
  // cannot move the next tree or change a roof across the canal.
  const mass=(mat,tint,x,y,z,w,h,d,opt)=>build(mat,tint,x,y,z,w,h,d,{...opt,noise:rng})
  function guard(u,b,v,w,h,d,solid=true,kind='wall',angle=0){
    if(!solid)return
    const [a,k]=loc(u,v)
    return ground.cover.block(a,y+b,k,w,h,d,face+angle,kind)
  }
  function bar(mat,tint,u,b,v,w,h,d,far=195,mask=DETAIL,ao=.69,shape='hewn',size){
    const [a,k]=loc(u,v)
    return mass(mat,tint,a,y+b,k,w,h,d,{yaw:face,mask,far,ao,shape,size})
  }
  function put(id,u,b,v,w=1,h=1,d=1,tint=0xffffff,far=146,mask=DETAIL,angle=0){
    const [a,k]=loc(u,v)
    return scene.place(id,a,y+b,k,face+angle,w,h,d,tint,far,mask)
  }
  function mod(id,u,b,v,w=1,h=1,d=1,tint=0xffffff,far=181,mask=DETAIL,angle=0){
    const [a,k]=loc(u,v),name='dwelling_'+id,near=id.startsWith('shade')?39:21
    const idx=scene.place(name,a,y+b,k,face+angle,w,h,d,tint,near,mask&LIVE)
    scene.place(name+'L',a,y+b,k,face+angle,w,h,d,tint,far,mask,near)
    return idx
  }
  function curtain(kind,u,b,v,w,h,tint,style='door',angle=0,far=181){
    const id=mod('drop'+kind,u,b,v,w,h,1,tint,far,DETAIL,angle)
    const tall=1.94*h,drop=tall*(kind===2?1.014:1.059)
    hangPanel(guard(u,b-drop,v,1.17*w,drop,.12,true,'cloth',angle),id,kind,style,tall)
  }
  function person(u,b,v,angle=0,job=1,goods){
    const [a,k]=loc(u,v)
    city.standing.push([a,y+b,k,face+angle,job,goods])
  }
  function structural(u,b,v,w,h,d,part){
    const o=guard(u,b,v,w,h,d)
    o.flyThrough=room.id
    o.part=part
    return o
  }
  function panel(u,b,v,w,h,d,part='jamb'){
    if(Math.min(w,h,d)<.001)return
    bar(S.lime,main,u,b,v,w,h,d,1240,SOLID,.63,'hewn')
    structural(u,b,v,w,h,d,part)
  }
  const floor=y-1.6
  bar(S.rubble,0xb39476,0,-floor-.022,0,W+.25,floor+.022,D+.21,1042,SOLID,.53)
  bar(S.fill,0xcfb292,0,-.052,0,W-.081,.053,D-.08,199,DETAIL,.62,'box',3.15)
  structural(0,-floor,0,W+.24,floor,D+.21,'floor')
  // The original terrace and parapets above this conversion are intact.
  if(!room.sky)structural(0,H,0,W+.12,.335,D+.12,'ceiling')
  for(const end of [-1,1]){
    const {u,width:w,sill,head}=end>0?room.front:room.back
    const v=end*(D-T)*.5
    for(const side of [-1,1]){
      const span=(W-w)*.5-side*u
      panel(side*(W-span)*.5,0,v,span,H,T)
      bar(S.lime,band,side*(W-span)*.5,.082,v+end*.008,span,.223,T+.026,162)
    }
    panel(u,0,v,w,sill,T,'sill')
    panel(u,head,v,w,H-head,T,'lintel')
  }
  // The long sides face patios. Cut high light wells on one side and
  // doors and bigger windows on the court. Daylight reaches the floor.
  for(const side of [-1,1]){
    const u=side*(W-T)*.5,court=side===room.court
    const a=-D*.5+T
    let edge=a
    const intervals=room.sideWindows.map(v=>[v,court?1.44:1.02,court?.97:1.62,court?2.37:2.44])
    if(court)intervals.splice(2,0,[0,1.71,0,2.36])
    for(const [v,w,sill,head] of intervals){
      const far=v-w*.5
      panel(u,0,.5*(edge+far),T,H,far-edge,'side')
      panel(u,0,v,T,sill,w,'side')
      panel(u,head,v,T,H-head,w,'side')
      bar(S.timber,0x75503c,u,head-.012,v,T+.103,.135,w+.438,180)
      if(sill)bar(S.basalt,0x967a62,u,sill-.096,v,T+.168,.096,w+.218,138)
      else for(let j=0;j<3;j++){
        const run=.28*(3-j)
        bar(S.rubble,0xb8997c,u+side*(T+run)*.5,-floor+floor*j/3,v,run,floor/3+.012,w+.28,151)
        guard(u+side*(T+run)*.5,-floor,v,run,floor*(j+1)/3,w+.28)
      }
      edge=v+w*.5
    }
    panel(u,0,.5*(edge-a),T,H,-a-edge,'side')
  }
  ;(city.flyThroughs??=[]).push(room)
  dressRoom({scene,city,ground,mass,room,loc,bar,put,mod,person,curtain,guard})
  if(room.sky)return opt=>roofLight({bar,structural,room},opt)
}
