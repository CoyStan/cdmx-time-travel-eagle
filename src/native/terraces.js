import {edges} from './housework.js'
import {hangPanel} from './washline.js'
import {roofShade} from './roofwork.js'
import {LIVE,DETAIL} from './scene.js'
// A working surface of dried reeds supports a household lot.
// The same objects reappear, at different scales, in the market and boats.
export function workMat(scene,x,y,z,face,k,lot){
  const name='trade_mat'+lot
  scene.place(name,x,y,z,face,k,k,k,0xffffff,17,LIVE)
  scene.place(name+'_mid',x,y,z,face,k,k,k,0xffffff,42,DETAIL,17)
  scene.place(name+'_small',x,y,z,face,k,k,k,0xffffff,96,DETAIL,42)
}
// The usable rectangle excludes the setback room, drain side, parapet
// and the wells of light above the ground-floor entrances.
export function terrace(env){
  const {scene,cover,loc,guard,face,person:stand,post,mod,bar,put,props:setOut,P,S,left,right,deck,street,quay,lip,
    y,platform,ceiling,height,depth,end,main,lintel,band,top,cloth,pick,r,chance}=env
  const {max,min,abs,PI,floor}=Math
  // Hand props match the work surface. Torso and held object share
  // the posed hand frame in the actor dispatch.
  const samples=[0,4,1,2,2,3]
  const span=right-left
  if(span<1.43||depth<1.875)return
  const {hold,work,footprints,garden}=edges(env)
  function person(x,b,z,...extra){
    hold(x,z,.479,.514)
    stand(x,b,z,...extra)
  }
  function props(x,b,z,k){
    hold(x,z,.627*k,.564*k)
    setOut(x,b,z,k)
  }
  const center=(left+right)*.5
  const profession=pick([0,1,2,3,3,4,4,5])
  const safe=street||chance(.62)
  const hemp=pick([0xd9b277,0xa57240,0xe5bc81])
  // A working line, with variations in slack and clearance for a ladder.
  const line=span>3.46&&depth>2.769&&chance(quay?.723:street?.618:.286)
  const deckV=-depth+r(.432,.793)
  if(line){
    const reach=min(span-.32,r(3.31,5.17))
    const a=center+r(-.37,.37)*(span-reach),h=r(1.613,2.09)
    for(const sign of [-1,1])post(a+sign*.5*reach,platform,deckV,h+.093)
    bar(S.timber,lintel,a,platform+h-.052,deckV,reach+.331,.102,.123,157,DETAIL,.73,'box')
    const n=min(4,max(2,floor(reach/1.193)))
    const slot=(reach-.19)/n
    const style=pick([0,0,0,1,1,2,3])
    let key
    for(let j=0;j<n;j++){
      const u=a+slot*(j+.5-n*.5)
      const hue=pick(cloth),size=slot*r(.621,.917),tall=h*r(.45,.876)
      const kind=chance(.67)?style:pick([0,1,2])
      const id=mod('drop'+kind,u,platform+h+.031,deckV+.094,size/1.17,tall/1.94,r(.66,1.13),hue,139)
      mod('drop'+kind,u,platform+h+.031,deckV-.071,size/1.17,tall*.237,.58,hue,131,DETAIL,PI)
      bar(kind===2?S.plait:S.loom,hue,u,platform+h+.015,deckV+.019,size,.032,.191,69,LIVE,.813,'box',1.03)
      // Use the actual hem and the gaps between pieces. Both faces
      // of this fold share the same impulse and the same support.
      key??=id
      const [px,pz]=loc(u,deckV+.053)
      const drop=tall*(kind===2?1.014:1.059)
      const piece=cover.block(px,y+platform+h+.031-drop,pz,size,drop,.286,face,'cloth')
      piece.rack={id,key,kind,height:tall}
    }
    guard(a,platform+h-.052,deckV,reach+.331,.152,.142,true,'beam')
  }
  const depthFront=-.393,edgeBack=line?deckV+.472:-depth+.381
  const used=depthFront-edgeBack
  if(used<.439)return
  const full=span>2.394&&used>1.294&&safe
  let occupied=0
  const shade=[]
  if(full){
    const n=min(floor(span/2.52)||1,quay?4:street?3:2)
    const split=span/n
    for(let j=0;j<n;j++){
      const x=left+split*(j+.5)
      const topEdge=depthFront-.78
      const v=min(topEdge,max(edgeBack+.74,edgeBack+used*r(.428,.667)))
      const kind=chance(.714)?profession:pick([0,1,2,3,5])
      const size=min(split/2.67,used/1.62,r(.87,1.125))
      const direction=r(-.17,.17)
      const [X,Z]=loc(x,v)
      const spread=j===0||chance(.73)
      if(spread){
        hold(x,v,1.394*size,.842*size)
        // Keep chile and newly woven rolls out in the sun. Bring the
        // shade to pottery, flowers, open vessels and the seated worker.
        if(kind===0||kind===2||kind===5)shade.push({x,z:v})
        workMat(scene,X,y+platform+.002,Z,face+direction,size,kind)
        const h=[.482,.354,.457,1.19,1.247,.981][kind]*size
        if(h>.65)guard(x+.803*size,platform,v-.197*size,.592*size,h,.68*size,true,'goods')
        occupied++
      }else props(x,platform,v,r(.861,1.097))
      const goods=spread?samples[kind]:undefined
      if(v-edgeBack>1.397&&chance(quay?.66:.27))person(x+r(-.416,.316),platform,v-.957,r(-.18,.186),6,goods)
      else if(topEdge-v>.859&&chance(.46))person(x,platform,v+1.041,PI+r(-.201,.208),6,goods)
      else if(split>3.712&&chance(.51))person(x-1.622,platform,v,PI*.5+r(-.37,.37),1,goods)
      if(used>4.36&&chance(.692))props(x,platform,-1.021,r(.721,1.029))
    }
  }else if(chance(street?.84:.56)){
    props(center,platform,max(edgeBack+.416,-1.36),min(used*.624,1.08))
    if(span>4.01)props(center+1.621,platform,-1.071,.931)
  }
  if(!line&&!occupied&&span>2.6&&used>2.27&&chance(.41))person(center,platform,edgeBack+.567,PI*.147,0)
  // Draped top and two free tails loop over the parapet. Do not
  // put them over a blind or the ladder rails.
  if(span>2.211&&height>.109&&chance(street?.645:.261)){
    const u=center-end*(span*.25-.555)
    const kind=pick([0,1,2,1])
    const k=r(.718,1.253)
    const hue=pick(cloth)
    const top=lip?ceiling+height:platform+.017
    bar(S.timber,lintel,u,top-.016,.073,1.623,.116,.247,147)
    const scale=r(.381,.674),back=lip?.538*height:.041
    const id=mod('drop'+kind,u,top+.084,.209,k,scale,1,hue,182)
    bar(kind===2?S.plait:S.loom,hue,u,top+.077,.031,k*1.166,.04,.392,136,DETAIL,.93,'box',.847)
    const other=mod('drop'+kind,u,top+.093,-.16,k,back,.42,hue,86,LIVE,PI)
    function tail(piece,v,b,tall,yaw){
      const [px,pz]=loc(u,v)
      const drop=tall*(kind===2?1.014:1.059)
      hangPanel(cover.block(px,y+top+b-drop,pz,k*1.17,drop,.113,yaw,'cloth'),piece,kind,'fold',tall,id)
    }
    tail(id,.209,.084,1.94*scale,face)
    tail(other,-.16,.093,1.94*back,face+PI)
  }
  if(span>3.189&&chance(.437)){
    const u=center+end*span*.373
    mod('ladder',u,.013,.221,.97,(ceiling+height)/4.18,r(.82,1.12),0xffffff,162)
    guard(u,0,.694,.616,top+.75,.989,true,'post')
    hold(u,-.126,.448,.617)
  }
  work(left,right,edgeBack,depthFront,platform,profession)
  env.queue.push(()=>{
    if(shade.length)roofShade(env,footprints,hold,edgeBack,depthFront,shade)
    garden(left,right,edgeBack,depthFront,platform)
  })
}
