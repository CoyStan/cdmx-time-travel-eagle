// Room coordinates are centred horizontally with +V at the front wall.
// Sills, furnishings and seated work are measured above the finished floor.
import {surf as S} from './materials.js'
import {DETAIL,LIVE} from './scene.js'
import {workMat} from './terraces.js'
import {workroom} from './workroom.js'
import {roomBounds} from './workroom-bounds.js'

export function dressRoom({scene,city,room,loc,guard:collider,bar,put}){
  const {id,seed,width,depth,height,wall,front,back,face,band,y,court}=room
  const {PI,abs,min,max,floor}=Math
  const half=width*.5-wall,end=depth*.5-wall
  const red=band||0x9b4529
  const wood=0x936640
  const blue=0x3b6c70
  const cream=0xffefd0
  // Use both openings for the clearance of the longest straight-line pass.
  const space=side=>half-max(side*front.u+front.width*.5,side*back.u+back.width*.5)-.22
  const guard=(u,b,v,w,h,d,kind='goods')=>{
    const o=collider(u,b,v,w,h,d,true,kind)
    if(o){o.flyThrough=id;o.part=kind}
  }
  const lot=(name,u,b,v,k,angle=0)=>{
    if(!scene.pack.models[name])return
    put(name,u,b+(court&&b<.1?.015:0),v,k,k,k,0xfff3e3,27,LIVE,angle)
    const tag=name.startsWith('trade_')?'_mid':'L'
    if(scene.pack.models[name+tag]){
      const [x,z]=loc(u,v)
      scene.place(name+tag,x,y+b+(court&&b<.1?.015:0),z,face+angle,k,k,k,0xfff3e3,91,DETAIL,27)
    }
  }
  if(court){
    // Levelling course over the irregular stone footing. Coplanar
    // faces on a 20 m span break up when viewed at a grazing angle.
    bar(S.fill,0xe1c499,0,-.018,0,width-.418,.036,depth-.415,140,DETAIL,.85,'box',3.824)
    // Low-slung beams span the work bays. A shallow roof requires slim
    // joists. Keep the passage through the lintels wholly open.
    const h=min(.259,height-max(front.head,back.head)-.058)
    const n=floor(depth/.937)
    if(h>.064)for(let i=0;i<n;i++){
      // Carry the centre joist on the strip between the vent and the wider grille.
      const v=depth*((i+.5)/n-.5)+(room.id==='hearth'&&i*2+1===n ? 0.331 : 0)
      if(room.sky?.some(q=>abs(q.v-v)<q.d*.5+.14))continue
      bar(S.timber,wood,0,height-h,v,width+.259,h+.008,.149,311)
      guard(0,height-h,v,width+.259,h,.149,'beam')
    }
    for(const side of [-1,1]){
      const u=side*(half-.01),n=side===court?2:1
      for(let j=0;j<n;j++){
        const v=n===1?0:(j-.5)*(end+.842)
        const length=n===1?end*2:end-.853
        bar(S.lime,red,u,.022,v,.048,.301,length,131,DETAIL,.82,'box')
        bar(S.lime,0xc78754,u,.342,v,.049,.042,length,131,DETAIL,.82,'box')
      }
    }
  }
  for(const sign of [-1,1]){
    const q=sign===1?front:back
    const v=sign*(end+wall*.5),yaw=sign===1?0:PI
    const lintel=q.head
    const inner=sign*end,outer=sign*(depth*.5)
    for(const side of [-1,1]){
      const u=q.u+side*(q.width*.5+.113)
      bar(S.timber,wood,u,q.sill-.061,v,.15,lintel-q.sill+.139,wall+.105,276)
      bar(S.lime,red,u+side*.143,q.sill-.067,v,.134,lintel-q.sill+.23,wall+.087,238)
      if(abs(u)+.614<half){
        put('dwelling_drop'+((side+1)/2),u+side*.316,lintel+.041,outer+sign*.139,
          .422,(lintel-q.sill+.182)/1.98,.669,side<0?cream:0xe5a965,87,DETAIL,yaw)
        bar(S.timber,wood,u+side*.291,lintel+.044,outer+sign*.14,.812,.084,.112,161)
      }
    }
    const frieze=min(.336,height-lintel-.269)
    if(frieze>.104){
      for(let k of [-1,1]){
        put('arcade_band'+(seed%4),0,height-frieze-.059,v+k*(wall*.5+.028),
          (width-.32)/4,frieze,.52,0xf2e0bf,149,DETAIL,k<0?PI:0)
      }
    }
    // A woven roll is lashed above the window. Its partly uneven edge
    // sits above the structural headroom of the through-flight.
    if(scene.pack.models.arcade_blind00&&height-lintel>.38){
      put('arcade_blind00',q.u,lintel+.308,outer+.192*sign,q.width*.417,.337,.553,0xeac488,84,DETAIL,yaw)
    }
    for(const side of [-1,1]){
      if(space(side)<.937)continue
      if(id==='reed-house'&&sign<0&&side<0)continue
      if(id==='dyers'&&sign>0||id==='spinners'&&sign<0)continue
      const tint=side===1?blue:0xdba55a
      const u=(half-.471)*side,top=min(height-.174,2.893)
      bar(S.timber,wood,u,1.178,inner-sign*.23,.802,.107,.534,97)
      bar(S.timber,wood,u,.84,inner-sign*.092,.154,.36,.21,104)
      guard(u,.85,inner-sign*.24,.799,.91,.46)
      lot('trade_jar'+(side+2*sign+6)%5,u,1.281,inner-sign*.241,.648,yaw)
      put('dwelling_drop3',u,top,inner-sign*.119,.61,(top-1.51)*.46,.54,tint,68,DETAIL,yaw+PI)
      bar(S.timber,wood,u,top+.006,inner-sign*.113,.881,.078,.091,93)
    }
  }
  const work=workroom(room)
  // Use the bounds of each sculpted object, including its wide lip
  // or top beam. Low floor mats stay entirely beneath the opening.
  for(const {key,x,z,a,k,h} of work.list){
    const shape=roomBounds[key]
    if(!shape)continue
    for(const [cx,b,cz,w,r,d] of shape){
      const c=Math.cos(a),s=Math.sin(a)
      guard(x+k*(c*cx+s*cz),h+k*b+(court?.021:.007),z+k*(c*cz-s*cx),k*(abs(c)*w+abs(s)*d),r*k,k*(abs(s)*w+abs(c)*d))
    }
  }
  for(const {n,x,z,a,k} of work.stalls){
    const [u,v]=loc(x,z)
    workMat(scene,u,y+.021,v,face+a,k,n)
    const w=2.267*k,d=1.293*k,s=abs(Math.sin(a)),c=abs(Math.cos(a))
    guard(x,.006,z,c*w+s*d,[.49,.38,.46,1.32,1.30,.75][n]*k,c*d+s*w)
  }
  for(const {x,z,a,kind,goods,scale:k,pot} of work.staff){
    const [u,v]=loc(x,z)
    ;(city.households??=[]).push([u,y+.024,v,face+a,pot===null?6:5,goods,kind,k,pot])
    if(pot===null)continue
    const name='trade_fire'+pot
    if(!scene.pack.models[name])continue
    const place=(tag,lo,hi,pass)=>scene.place(name+tag,u,y+.014,v,face+a,k,k,k,0xffffff,hi,pass,lo)
    const base=place('',0,15,LIVE)
    for(const [tag,lo,hi] of [['_mid',15,36],['_low',36,74],['_small',74,108]]){
      scene.commonBounds(base,place(tag,lo,hi,DETAIL))
    }
    const c=Math.cos(a),s=Math.sin(a)
    for(const side of [-1,0,1]){
      const high=side?.532:.473,at=side?.314:.614,e=side*.714
      guard(x+k*(e*c+s*at),.014,z+k*(at*c-s*e),.594*k,high*k,.751*k)
    }
  }
  for(const [x,h,z,k,kind] of work.smoke){
    const [u,v]=loc(x,z)
    ;(city.warmth??=[]).push([u,y+h+.014,v,k,kind])
  }
}
