// A house in a gap between two planted chinampas. Local +V looks out to
// the open water. A traveller may use either of the opposite openings.
// All measurements in the shared aperture record are relative to the floor.
import {SOLID,DETAIL,LIVE} from './scene.js'
import {surf as S} from './materials.js'
import {random} from './math.js'
import {lakeYard} from './lake-yard.js'
import {dressRoom} from './room-detail.js'

const {sin,cos,abs,min}=Math
export const lakeHomes=[
  {
    id:'reed-house',x:69.45,z:569,y:1.54,face:0,width:7.34,depth:10.8,height:3.76,
    wall:.39,main:0xe7d5b9,band:0x9d3d2a,seed:151927,
    front:{u:0,width:2.16,sill:1.02,head:3.02},
    back:{u:0,width:2.16,sill:1.02,head:3.02}
  }
]
// Keep crowns trained back from the spinners’ courtyard. The trees and
// tree-contact skeleton use one common width. Neither trunk is relocated.
export function pruneOrchard(x,z){
  return z>123&&z<125&&x>-40&&x<-30?.653:1
}
const scales=[1,4.28,3.23,5.49,2.26,3.8,6.7,4.25,4.1]
export function lakeside(scene,city,ground){
  for(const home of lakeHomes){
    const room={...home,front:{...home.front},back:{...home.back}}
    house(scene,city,ground,room)
    ;(city.flyThroughs??=[]).push(room)
  }
}

function house(scene,city,ground,room){
  const {x,y,z,face,width:W,depth:D,height:H,wall:t,main,band,seed}=room
  const s=sin(face),c=cos(face),rng=random(seed)
  const loc=(u,v)=>[x+c*u+s*v,z-s*u+c*v]
  function guard(u,b,v,w,h,d,solid=true,kind='wall'){
    if(!solid)return null
    const [a,j]=loc(u,v)
    const o=ground.cover.block(a,y+b,j,w,h,d,face,kind)
    o.flyThrough=room.id
    return o
  }
  function put(name,u,b,v,w=1,h=1,d=1,tint=0xffffff,far=181,mask=DETAIL,angle=0){
    const [a,j]=loc(u,v)
    return scene.place(name,a,y+b,j,face+angle,w,h,d,tint,far,mask)
  }
  // Small dressed bevels share the same backing volume as the distant
  // facade. The roof never fills the hole in the free pilot's height grid.
  function bar(id,color,u,b,v,w,h,d,far=221,mask=DETAIL,ao=.71,shape='hewn',size){
    if(min(w,h,d)<.001)return
    const [a,j]=loc(u,v)
    const surface=[size??scales[id]??3.81,rng()*3,rng()*3,ao]
    const cut=shape==='box'?0:min(68,far)
    const model=(name,lo,hi,pass,behavior)=>scene.place(name,a,y+b,j,face,w,h,d,color,hi,pass,lo,surface,behavior+id)
    if(cut)model(shape,0,cut,mask&LIVE,128)
    if(far>cut||mask&~LIVE)model('box',cut,far,mask,64)
  }
  function slab(id,color,u,b,v,w,h,d,shape='hewn',kind='wall'){
    bar(id,color,u,b,v,w,h,d,1390,SOLID,.643,shape)
    guard(u,b,v,w,h,d,true,kind)
  }
  const earth=0xb38b64,dark=0x663724,cream=0xf4ead1,clay=0xcba17a
  const exterior=D/2,half=W*.5
  const foundation=W+1.47,apron=D+5.545
  const dx=(abs(c)*foundation+abs(s)*apron)*.5,dz=(abs(s)*foundation+abs(c)*apron)*.5
  // A short landing leads to the side door. Don't extend an invisible
  // collision floor over the water beyond the masonry.
  city.islands.push([x,z,2*dx,2*dz,false])
  ground.add(x-dx,z-dz,x+dx,z+dz,y-.189,null,false)
  slab(S.basalt,0xb6a993,0,-y-.817,0,foundation,y+.64,apron,'box')
  slab(S.rubble,earth,0,-.231,0,foundation+.021,.112,apron+.013,'box')
  bar(S.fill,0xd3ae85,0,-.132,0,foundation+.026,.041,apron+.018,650,SOLID,.85,'box',3.7)
  slab(S.lime,0xcead84,0,-.125,0,W+.27,.125,D+.23,'box')
  bar(S.fill,0xe6c899,0,-.031,0,W-.168,.035,D-.18,154,DETAIL,.91,'box',3.17)
  // The two windows have continuous solid thresholds and full depth.
  // The structural timber on top of the opening carries the plaster.
  for(const sign of [-1,1]){
    const q=sign>0?room.front:room.back
    const v=sign*(exterior-t*.5)
    const left=q.u-q.width*.5,right=q.u+q.width*.5
    slab(S.lime,main,(left-half)*.5,0,v,left+half,H,t,'moulded')
    slab(S.lime,main,(right+half)*.5,0,v,half-right,H,t,'moulded')
    slab(S.lime,main,q.u,0,v,q.width+.034,q.sill-.094,t)
    slab(S.lime,cream,q.u,q.sill-.109,v,q.width+.089,.109,t+.198)
    slab(S.timber,0xb68358,q.u,q.head,v,q.width+.484,.226,t+.131,'hewn','beam')
    slab(S.lime,main,q.u,q.head+.19,v,q.width+.031,H-q.head-.19,t)
    bar(S.lime,band,0,.063,v,W+.048,.61,t+.055,610,DETAIL,.77,'box')
    bar(S.lime,0xc77242,0,.714,v,W+.059,.057,t+.066,320,DETAIL,.81,'box')
    bar(S.basalt,0x887d6e,0,-.132,v,W+.17,.212,t+.144,508)
  }
  // A deep opening on the sun side, three vent slots on the opposite
  // side, and woven blinds prevent light coming through a filled wall.
  for(const sign of [-1,1]){
    const u=sign*(half-t*.5)
    const slots=sign<0?[[-3.22,1.96,.917,3.06],[.59,2.26,0,2.81],[3.701,1.502,1.12,3.084]]:
      [[-3.99,.79,1.97,3.07],[-1.98,.79,1.97,3.07],[2.63,1.64,1.071,2.96]]
    let cursor=-exterior+t-.051
    const wall=(v0,v1,b,h)=>{
      if(v1-v0<.001||h<.002)return
      slab(S.lime,main,u,b,.5*(v0+v1),t,h,v1-v0)
      if(b===0){
        bar(S.lime,band,u,.064,.5*(v0+v1),t+.068,.611,v1-v0+.018,417,DETAIL,.72,'box')
        bar(S.lime,clay,u,.699,.5*(v0+v1),t+.071,.059,v1-v0+.014,204,DETAIL,.81,'box')
      }
    }
    for(const [v,w,floor,head] of slots){
      const start=v-w*.5,end=v+w*.5
      wall(cursor,start,0,H)
      wall(start-.021,end+.021,0,floor)
      wall(start-.024,end+.024,head+.138,H-head-.138)
      slab(S.timber,dark,u,head,v,t+.128,.172,w+.29,'hewn','beam')
      if(floor>0)bar(S.lime,cream,u,floor-.128,v,t+.184,.149,w+.39)
      cursor=end
    }
    wall(cursor,exterior-t+.051,0,H)
  }
  // Joists seated in a bed of cane. The roof light admits a stripe of
  // sunlight even when the direct path through the windows is shaded.
  const top=H+.279,slot=-.834,skyW=2.03,skyD=1.366
  const piece=(u,v,w,d)=>slab(S.lime,main,u,H,v,w,.279,d,'box','beam')
  for(const k of [-1,1]){
    const size=exterior+.214-skyD*.5-k*slot
    piece(0,slot+k*(skyD+size)*.5,W+.494,size)
    const wide=half+.247-skyW*.5
    piece(k*(skyW+wide)*.5,slot,wide,skyD+.043)
    bar(S.lime,main,k*(skyW*.5+.048),top-.03,slot,.173,.212,skyD+.143,398)
    bar(S.lime,clay,0,top-.03,slot+k*(skyD*.5+.048),skyW+.178,.231,.178,398)
  }
  for(let i=-3;i<=3;i++){
    bar(S.timber,0x936338,i*.285,H+.109,slot,.074,.082,skyD+.339,275)
  }
  guard(0,H+.097,slot,skyW,.274,skyD,true,'beam')
  for(let i=0;i<13;i++){
    const v=D*(.5-(i+.5)/13)
    if(abs(v-slot)<skyD*.5+.072)continue
    slab(S.timber,0xae7449,0,3.45,v,W+.731,H-3.417,.178,'hewn','beam')
  }
  for(const k of [-1,1]){
    const v=k*(exterior-.102)
    bar(S.lime,band,0,H+.073,k*(exterior+.185),W+.503,.109,.143,486)
    slab(S.lime,cream,0,top-.023,v,W+.046,.323,.201)
    slab(S.lime,main,k*(half-.107),top-.034,0,.223,.357,D-.169)
  }
  dressRoom({scene,city,ground,room,loc,guard,bar,put})
  lakeYard({room,scene,ground,loc,guard,put,slab,bar,top,apron,foundation})
}
