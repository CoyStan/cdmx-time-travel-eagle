// Original hall dimensions in src/precinct.js. U follows the columns.
// V faces the court, Y starts at the platform. Coordinates are metres.
const {sin,cos,PI,abs}=Math
const podium=3.52
export const halls=[
  ['rainwalk',-80,-50,1,74,28,13,0xa43b25],
  ['northwalk',79,-83,0,44,21,8,0x286977],
  ['westwalk',-85,55,1,74,19,12,0x266478],
  ['eastwalk',81,57,-1,76,20,12,0x9b3223],
  ['southwalk',42,87,2,45,18,9,0xb44725]
].map(([id,x,z,turn,w,d,posts,colour],i)=>{
  const face=turn*PI*.5,c=Math.round(cos(face)),s=Math.round(sin(face))
  const width=w-3.6,depth=d-3.7
  const bays=posts-1,pitch=(width-1)/bays
  const transform=(u,v)=>[x+c*u+s*v,z-s*u+c*v]
  const row=depth*.5-.6,front=depth*.5-6,back=-depth*.5
  const aisle=(row+front)*.5
  return {id,x,y:podium,z,i,colour,face,c,s,width,depth,bays,pitch,transform,row,front,back,aisle}
})
// Only the flat wall panels and false door slabs go. The measured plinth,
// stairs, row of columns, ceiling, cornices and parapets stay in place.
export function previousWalls(h,emit){
  const {bays,width,depth,pitch}=h
  emit(0,0,-3,width,5.4,depth-6)
  emit(0,0,-3,width+.09,1.22,depth-5.87)
  for(let j=0;j<bays;j++){
    const u=(j+.5-bays*.5)*pitch
    emit(u,0,depth/2-5.93,2.32,4.12,.18)
    emit(u,4.09,depth/2-5.94,2.71,.34,.48)
  }
}
// Find the conservative boxes which the guide still uses in its climb.
export function hallBox([a,b,c,d,y]){
  if(abs(y-11.74)>.01)return
  return halls.find(h=>abs(a+c-2*h.x)<.01&&abs(b+d-2*h.z)<.01)
}
// Cut by the eight measured corners of each panel, independently of
// vertex ordering. Check all 108 panels before editing the index range.
// The old library and its other material ranges remain byte-for-byte.
export function openPortals(pack,v,e){
  const model=pack.models['Burnished stucco']
  const expected=108
  if(!model)throw Error('Missing the five original platform halls')
  const vertices=new Float32Array(v.buffer,v.byteOffset,v.byteLength/4)
  const corners=new Map(),groups=new Int16Array(model.nv)
  const mm=x=>Math.round(Math.fround(x)*1000)
  const point=(x,y,z)=>(mm(x)*16500+mm(y))*240000+mm(z)
  let n=0
  for(const hall of halls)previousWalls(hall,(u,y,t,w,h,d)=>{
    ++n
    for(const a of [-1,1])for(const b of [-1,1])for(const dy of [0,h]){
      const [x,z]=hall.transform(u+a*w*.5,t+b*d*.5)
      corners.set(point(x,hall.y+y+dy,z),n)
    }
  })
  for(let j=0;j<model.nv;j++){
    const k=10*(j+model.v)
    const h=vertices[k+1]
    if(h>3.51&&h<8.93)groups[j]=corners.get(point(vertices[k],h,vertices[k+2]))||0
  }
  const counts=new Uint8Array(n+1),spans=[]
  const end=model.e+model.ne
  for(let i=model.e;i<end;i+=3){
    const panel=groups[e[i]]
    if(!panel||groups[e[i+1]]!==panel||groups[e[i+2]]!==panel)continue
    counts[panel]++
    const last=spans.at(-1)
    if(last?.[1]===i)last[1]+=3
    else spans.push([i,i+3])
  }
  if(n!==expected||counts.slice(1).some(c=>c!==12))throw Error('Update the panel cuts for this precinct library')
  let out=model.e
  for(let k=0;k<spans.length;k++){
    const start=spans[k][1],stop=spans[k+1]?.[0]??end
    if(!k)out=spans[k][0]
    e.copyWithin(out,start,stop)
    out+=stop-start
  }
  model.ne=out-model.e
  return n
}

export function coveredWalkPlan(h,add){
  const {width:w,depth:d,row,front,back,bays,pitch:p,i}=h
  const base=.01
  const r=p*.5,door=3.18,clear=4.045
  const rebate=.317
  const side=(p-door)*.5
  // Keep the existing platform, eaves and painted pillars. Separate
  // their physical surfaces from the safety envelope over the roof.
  add('above',0,5.4,0,w+1.67,1.88,d+1.66)
  for(const sign of [-1,1]){
    add('above',sign*(w*.5+.11),7.28,0,.53,.69,d-.34)
    add('above',0,7.28,sign*(d*.5+.11),w+.71,.69,.53)
    for(let j=0;j<2*(bays+1);j++){
      add('above',(j/(2*bays+1)-.5)*w,7.97,sign*(d*.5+.11),.89,.72,.52)
    }
    add('flank',sign*(w*.5-.25),0,-3,.5,5.409,d-6)
  }
  // The outer western face carries the long running course beside the
  // temple wall. Keep its surveyed limit across the whole frontage.
  if(i===0)add('heel',0,0,back-.412,w+1.67,5.4,.837)
  // Some rear apertures see daylight across the full width of the
  // building. The other recesses retain a wall for cloth and offerings.
  for(let j=0;j<=bays;j++){
    const a=(j-bays*.5)*p
    add('foot',a,0,row,1.42,.61,1.42)
    add('shaft',a,.61,row,1.01,3.83,1.01)
    add('head',a,4.44,row,1.21,.58,1.21)
    add('capital',a,5.02,row,1.58,.38,1.58)
    if(j===bays)continue
    const u=a+r
    const open=i!==0&&((j+i)%3===1||j===Math.floor(bays*.5))
    for(const s of [-1,1]){
      const z=s>0?front-rebate:back+rebate
      if(s<0&&!open){
        add('blind',u,0,z,p,5.4,rebate*2,j,s)
      }else{
        for(const sign of [-1,1]){
          const x=u+sign*(p-side)*.5
          add('pier',x,0,z,side,5.4,rebate*2,j,s)
          add('frame',u+sign*(door*.5+.085),0,z,.253,clear,.919,j,s)
        }
        add('lintel',u,clear,z,door,5.4-clear,rebate*2,j,s)
        add('beam',u,clear-.083,z,door+.715,.328,.984,j,s)
        add('step',u,0,z,door,.124,.923,j,s)
      }
    }
    // Joists across the walk and chamber, set above the flight line.
    add('tie',u,5.149,0,.242,.251,d+.517,j)
    add('cross',u,4.806,row,p,.372,.58,j)
    // Short benches leave the centre of each doorway clear, even
    // where the rearmost doors are open across a whole building.
    if(!open)add('seat',u,base,back+1.036,p-.27,.511,.853,j)
    if(j&&((j+i)%2))add('table',a,base,front+.391,1.401,1.588,.797,j)
    if(j&&((j+i)%3))add('pot',a,base,front-1.084,.707,1.061,.727,j)
    add('mat',u,.016,(back+front)*.5,2.21,.026,Math.min(4,d-8.2),j,open?1:0)
  }
}
export function hallColliders(ground,h){
  coveredWalkPlan(h,(key,u,y,v,w,H,d)=>{
    if(key==='mat')return
    const [x,z]=h.transform(u,v)
    // A beam can be passed under as well as over. A solid ground wall
    // would command a climb through the underside of the colonnade.
    const high=y>3.8
    const kind=high?'beam':key==='table'||key==='pot'?'goods':key==='shaft'||key==='frame'?'post':'wall'
    const o=ground.cover.block(x,h.y+y,z,w,H,d,h.face,kind)
    o.portico=h.id
  })
  roofContacts(ground,h)
}

// Service roofs sit back from the outer columns. All measurements use
// the top of the cornice. Goods and low vents are perchable. The pilot
// can cross the drying shade beneath either open end.
export const copings=10.8
export function hallRoof(h,put){
  const front=h.depth*.5-3.14,rear=-h.depth*.5+3.04
  const step=h.width/(h.width>55?4:3)
  const n=h.width>55?4:3
  for(let i=0;i<n;i++){
    const u=(i+.5-.5*n)*step
    const choice=(i*11+h.i*17)%7
    const near=choice===4||choice===5
    const face=near?Math.PI:0
    const v=near?front:rear
    if(choice!==6){
      put('port',u-.88,v,face,choice)
      if(choice%3!==1)put('store',u-.6,v+(near?-2.97:2.97),face,choice)
      put('reed',u+3.77,v,face,choice)
    }else put('reed',u,v,face,choice)
    const x=u+(i%2?-2.41:2.03)
    if(i%2===0||h.i<2)put('vent',x,near?rear:front,face,choice)
    if((i+h.i)%3===0)put('dry',x-3.85,near?rear:front,face,choice)
  }
}
export function roofSections(kind,add){
  switch(kind){
    case 'port':
      for(const side of [-1,1]){
        for(const v of [-1.557,1.553])add('post',side*2.522,.003,v,.161,2.406,.178)
        add('beam',side*2.523,2.192,0,.173,.147,3.751)
      }
      add('shade',0,2.239,0,5.621,.374,3.968)
      add('cloth',0,.781,-1.563,3.606,1.506,.119)
      break
    case 'vent':
      add('wall',0,0,0,2.149,.77,2.473)
      add('beam',0,.681,0,2.36,.253,2.589)
      break
    case 'store':
      add('goods',-.268,0,.071,2.357,.483,.922)
      add('goods',.976,0,.146,.576,.81,.589)
      break
    case 'reed':add('goods',0,0,0,1.176,.547,2.624);break
  }
}
function roofContacts(ground,h){
  hallRoof(h,(tag,u,v,a)=>{
    const [x,z]=h.transform(u,v),angle=h.face+a
    const c=cos(angle),s=sin(angle)
    roofSections(tag,(kind,U,y,V,w,H,d)=>{
      const X=x+c*U+s*V,Z=z-s*U+c*V
      const top=copings+y+H
      // These obstacles stand on a suspended deck. The chase line can
      // approach the underside of all of them through the colonnade.
      // Preserve their material separately for local contact effects.
      const b=ground.cover.block(X,copings+y,Z,w,H,d,angle,'beam')
      b.rooftop=kind
      b.portico=h.id
      if(top>11.74){
        const l=.5*(abs(c)*w+abs(s)*d),r=.5*(abs(c)*d+abs(s)*w)
        ground.add(X-l,Z-r,X+l,Z+r,top,null,false)
      }
    })
  })
}
export function hallPeople(put){
  let n=0
  for(const h of halls){
    const staff=(u,y,v,a,work,i)=>{
      const [x,z]=h.transform(u,v)
      put(x,y,z,h.face+a,work,[3,2,1,5,2,1,5,5][i%8],(i+h.i*7)%5,.944+.074*sin(i*3.795+u))
      n++
    }
    coveredWalkPlan(h,(kind,u,y,v,w,H,d,j,open)=>{
      if(kind!=='mat'||open>0||(j*3+h.i)%7>3)return
      const a=(j+h.i)*7
      staff(u-.377,h.y+.059,v-.356,.298,6,a)
      if((j+h.i)%3===0)staff(u+.713,h.y+.058,v+.706,-2.131,6,a+1)
    })
    let j=0
    hallRoof(h,(tag,u,v,a,choice)=>{
      if(tag!=='port')return
      const side=a?-1:1
      const i=h.i*7+(++j)
      staff(u+.731*side,copings+.086,v-.038*side,a-.73,6,i)
      if(choice%2===1)staff(u-1.459*side,copings+.081,v+.287*side,a+1.393,2,i+1)
    })
  }
  return n
}
