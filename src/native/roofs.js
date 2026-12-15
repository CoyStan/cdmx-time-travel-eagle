import {edges} from './housework.js'
import {hangPanel} from './washline.js'
import {laneWall} from './lanewalls.js'
// Enclosed upper rooms, eave beds and seasonal work. Coordinates are
// measured from the outer face of each house, matching calli.js.
import {random} from './math.js'
import {surf as S} from './materials.js'
import {SOLID,LIVE,DETAIL} from './scene.js'

const {min,max,PI,round}=Math
const bleach=[0xf0d5ae,0xefcea9,0xededcf,0xd2a177,0xe8c7ac,0xffffff,0xdfd9ca]
const cotton=[0xfff6e6,0xeca75c,0xb4462b,0xe5c6a3,0xe0d7bb,0x548181,0xfffbeb,0x843e2b,0xdfb77e,0xe7cb83]
const white=0xffffff
// Per-room streams allow rebuilding details without moving neighbours.
function kit(env,salt){
  const {scene,seed,loc,face,y}=env
  const rng=random(seed^salt)
  const r=(a=0,b=1)=>a+rng()*(b-a)
  const pick=a=>a[rng()*a.length|0]
  function place(name,u,dy,v,w=1,h=1,d=1,color=white,rot=0,near=24,far=144,tail=0){
    const id='terrace_'+name
    const [x,z]=loc(u,v)
    const add=(suffix,a,b,mask)=>scene.place(id+suffix,x,y+dy,z,face+rot,w,h,d,color,b,mask,a)
    const first=add('',0,near,LIVE)
    scene.commonBounds(first,add('L',near,far,DETAIL))
    if(tail)scene.commonBounds(first,add('D',far,tail,DETAIL))
    return first
  }
  // Hanging objects belong to the swept geometry, not the surface
  // a person can walk on. The parent shell already defines that.
  function trim(u,b,v,a,h,d,kind='wall'){
    const [x,z]=loc(u,v)
    return env.cover.block(x,y+b,z,a,h,d,face,kind)
  }
  function timbers(u,height,v,width,sign){
    const n=max(1,round(width/3.85))
    const item='beam'+pick([0,1])
    const span=width/n
    for(let j=0;j<n;j++){
      place(item,u,height,v+span*((j+.5)-n*.5),span/3.8,r(.877,1.103),r(.821,1.135),pick(bleach),sign*PI*.5,22,128)
    }
    trim(u+sign*.043,height-.198,v,.274,.239,width-.171)
  }
  return {r,pick,place,trim,timbers}
}
// Leave a true break in the rear upstand. A sloping half pipe reaches
// back to the wearing surface. Reuse the wall's original random draw.
export function drainWall(env,a,upper=false){
  const {seed,scene,quay,street,face,loc,y,bar}=env
  const [u,v,w,bottom,H,D,tint,far,platform,edge]=a
  const {r,pick,place,trim}=kit(env,upper?241591:118917)
  const slot=w>3.17&&r()<(quay?.932:street?.863:.626)
  const shade=upper?.69:.643
  if(!slot){
    bar(S.lime,tint,u,bottom,v,w,H,D,far,DETAIL,shade)
    return
  }
  const width=r(.844,1.08),len=max(.919,(v-edge+.216)/.44)
  const offset=pick([-1,1])*(w*.5-r(.493,1.45))
  const gap=.159*width
  const cut=u+offset
  const left=w*.5+offset-gap,right=w*.5-offset-gap
  bar(S.lime,tint,cut-gap-left*.5,bottom,v,left,H,D,far,DETAIL,shade)
  const [ax,az]=loc(cut+gap+right*.5,v)
  const m=[4.28,r(.3,2.8),r(.1,2.5),shade]
  const wall=(name,near,far,mask,id)=>scene.place(name,ax,y+bottom,az,face,right,H,D,tint,far,mask,near,m,id+S.lime)
  const first=wall('hewn',0,61,LIVE,128)
  scene.commonBounds(first,wall('box',61,far,DETAIL,64))
  place('pipe'+pick([0,1]),cut,platform+.024,edge,width,1,len,pick(bleach),PI,21,117)
  trim(cut,platform-.101,edge-.226*len,.269*width,.184,.45*len)
}
// Short upper storeys sometimes have a screened window opening onto the
// terrace. Cut through the outer wall. Retain a closed backing in shadow.
export function upperRoom(env,plan){
  const {scene,seed,loc,face,plaster,y,end,quay,street}=env
  const {u,rear,dd,ww,facade,set,platform,up}=plan
  const span=dd-set
  const wallY=platform-.051
  const height=up+.051
  const side=-end
  const direction=face+PI*.5*side
  const z=rear+span*.5
  const {r}=kit(env,359517)
  const open=span>1.731&&r()<(quay?.934:street?.843:.533)
  const depth=open?min(ww*.219,.719):0
  laneWall(env,{u:u-side*depth*.5,v:rear,width:ww-depth,depth:span,bottom:wallY,h:height,tint:facade,band:env.band,upper:true})
  if(!open)return
  const [px,pz]=loc(u+side*(ww-depth)*.5,z)
  const windowWidth=min(span*.61,r(.637,1.271)),windowHeight=min(height*.297,r(.483,.821))
  const sill=r(1.12,min(height-.56-windowHeight,1.53))
  const punch=[windowWidth,windowHeight,sill,.771+(seed%8192)/4511]
  const panel='opening'+((seed>>>8)%4)
  const add=(lod,near,far,mask)=>scene.place(panel+lod,px,y+wallY,pz,direction,span,height,depth,facade,far,mask,near,punch)
  const first=add(0,0,32,LIVE)
  scene.commonBounds(first,add(1,32,197,DETAIL))
  scene.commonBounds(first,scene.place('box',px,y+wallY,pz,direction,span,height,depth,facade,1016,SOLID,197,
    [4.147,punch[3],.794*punch[3],.57],64+S.lime))
  if(r()>.584){
    const [sx,sz]=loc(u+side*(ww*.5+.049),z)
    scene.place('hewn',sx,y+wallY+sill-.107,sz,direction,windowWidth+.341,.123,.234,0xb79e84,81,DETAIL,0,[2.038,r(),r(),.71],128+S.basalt)
  }
}
export function upperTerrace(env,plan){
  const {guard,quay,end,street}=env
  const {hold,work,garden}=edges(env,true)
  const {u,ww,dd,crest,raised,ctr,shaded}=plan
  const {r,pick,place,timbers,trim}=kit(env,359517)
  const side=-end
  const top=crest+.131,deck=top+(raised?.035:0)
  const length=dd+.543,span=ww+.398,z=ctr+.117
  // Timbers support the roof on its short sides.
  const woven=r()<(quay?.932:.771)
  const dry=r()<(street?.912:.673)
  if(woven){
    timbers(u+side*.5*span,crest-.173,z,length,side)
    if(r()<.67)timbers(u-side*.5*span,crest-.173,z,length,-side)
  }
  // The raised version has an unobstructed front lip but an upstand on
  // each side. Prefer the forward corners so the mat stays visible.
  const air=!shaded&&r()<(street?.579:.296)
  const k=r(.79,1.027)
  const wing=pick([-1,1])
  const cloak=wing*(ww*.5-1.083)
  if(air){
    const item='air'+pick([0,1,1,2,3])
    const front=z+.5*(dd+.642)
    hold(u+cloak,front,.84*k,.63)
    const scale=r(.712,1.115)
    const id=place(item,u+cloak,deck,front,k,scale,1,pick(cotton),0,32,170)
    const mesh=env.scene.pack.models['terrace_'+item]
    const drop=-mesh.min[1]*scale,width=(mesh.max[0]-mesh.min[0])*k
    hangPanel(trim(u+cloak,deck-drop,front+.116,width,drop,.227,'cloth'),id,0,'ledge')
  }
  if(dry){
    const a=r(-.207,.277)
    const offset=air?-wing*r(.45,.9):r(-.584,.687)
    const base=u+offset
    const kind=pick([0,0,1,1,2,3,4])
    const size=min((ww*.5-.212-Math.abs(offset))/1.274,r(.84,1.141))
    const v=ctr+(air?-.124:r(-.291,.233))
    hold(base,v,1.338*size,.862*size)
    place('mat'+kind,base,deck+.005,v,size,size,size,pick(bleach),a,17,44,115)
    const h=size*[.337,.299,.247,.533,.217][kind]
    if(h>.184)guard(base,deck,v,size*2.181,h,size*1.237,true,'goods')
  }
  work(u-ww*.5+.249,u+ww*.5-.249,ctr-dd*.5+.361,ctr+dd*.5-.124,deck)
  env.queue.push(()=>garden(u-ww*.5+.249,u+ww*.5-.249,ctr-dd*.5+.361,ctr+dd*.5-.124,deck))
}
export function lowerTerrace(env,plan){
  const {street,quay}=env
  const {len,depth,ceiling,eaves}=plan
  const {r,timbers}=kit(env,118117)
  if(depth>2.694&&eaves>.33&&r()<(quay?.694:street?.393:.178)){
    const side=r()<.5?1:-1
    timbers(side*(len+eaves)*.5,ceiling-.29,-depth*.5,depth+eaves-.128,side)
  }
}
