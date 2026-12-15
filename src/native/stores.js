// Goods arriving by canoe. Choose deep street-facing rooms with covered
// floors. The dry store at the back takes one course of the original
// walls. Its low partition, lintel and overhang stay solid in flight.
import {random} from './math.js'
import {surf as S} from './materials.js'
import {DETAIL,LIVE,SOLID} from './scene.js'
import {workMat} from './terraces.js'
import {hangPanel} from './washline.js'
const {PI,min,max,round,floor}=Math
const chalk=[0xffe2bd,0xfff1dc,0xd2a576,0xffedd6]
const red=[0xb04c2c,0x983727,0x245659,0x943c22,0xd19656,0x8d281f]
const cotton=[0x175863,0xfff0c9,0xda8139,0xab3824,0xe4bf8b,0xfff5e2,0x942518,0xb84a23,0xffdb97,0xf4d9ab]
const height=[1.538,1.278,1.02,1.018]
export function parcel(scene,t,x,y,z,angle,k=1){
  const key='trade_load'+t
  const draw=(tag,lo,hi,mask)=>scene.place(key+tag,x,y,z,angle,k,k,k,0xffffff,hi,mask,lo)
  const anchor=draw('',0,13,LIVE)
  scene.commonBounds(anchor,draw('_mid',13,31,DETAIL))
  scene.commonBounds(anchor,draw('_low',31,71,DETAIL))
  scene.commonBounds(anchor,draw('_small',71,197,SOLID))
}
export function store({city,scene,seed,loc,bar,put,mod,curtain,plaster,steps,guard,props,face,len,depth,y,h,plinth,main,alt,band,lintel,quay}){
  const rng=random(seed^0x2d9b5)
  const r=(a,b)=>a+rng()*(b-a),pick=a=>a[floor(a.length*rng())]
  const {props:P}=scene.pack
  const dye=quay?0x9b3422:pick(red),hue=quay?3:pick([0,1,2,3])
  const sid=city.stores.length
  const workers=[]
  const act=(u,v,angle,job,kind,bay=0,figure=-1)=>{
    const [a,b]=loc(u,v)
    workers.push(person=>{
      const p=person(a,y+floorY+.002,b,face+angle,job>=5?2:job)
      p.store=sid;p.job=job
      if(figure>=0)p.kind=figure
      if(kind>=0)p.exchange={id:14600+sid*37+bay,yaw:face+angle,kind}
    })
  }
  const mask=(name,u,b,v,a,h,d,tint=0xffffff,far=184,m=DETAIL)=>{
    const [px,pz]=loc(u,v)
    const item=(i,lo,hi,bit)=>scene.place('arcade_'+name+i,px,y+b,pz,face,a,h,d,tint,hi,bit,lo)
    const id=item(0,0,24,LIVE)
    scene.commonBounds(id,item(1,24,far,m))
    return id
  }
  function stop(u,b,v,width,high,deep,kind='wall'){
    return guard(u,b,v,width,high,deep,true,kind)
  }
  const floorY=plinth+.061
  const top=h-min(h-plinth-2.173,r(.593,.855))
  const pier=top-floorY
  const wall=clampThickness(depth),rear=wall-depth
  function clampThickness(d){return min(r(.687,1.462),d-2.899)}
  const left=r(.423,min(1.486,.097*len)),right=r(.518,min(2.049,.115*len))
  const span=len-left-right
  const n=max(2,round(span/(quay?3.11:r(2.813,3.767))))
  const begin=left-len*.5,step=span/n
  const mainBay=quay?floor(n*.5):floor(r(.268,.734)*n)
  const center=i=>begin+(i+.5)*step
  const entrance=center(mainBay)
  const white=quay?pick(chalk):alt
  // Raised dry floor, rubbed stone edging and an earthen threshold.
  plaster(white,0,plinth+.008,-depth*.5,len+.158,.044,depth+.204,657,SOLID)
  bar(S.earth,0xe4bb86,0,floorY-.022,-depth*.5,len-.139,.022,depth-.108,248,DETAIL,.667,'box')
  bar(S.basalt,0xb19577,0,plinth-.068,.091,len+.32,.119,.227,439,DETAIL)
  plaster(main,0,plinth,-depth+.5*wall,len,h-plinth,wall)
  const inner=stop(0,plinth,-depth+.5*wall,len,h-plinth,wall)
  inner.reveal=-rear
  bar(S.lime,dye,0,plinth+.046,rear+.021,len-.07,.815,.098,343)
  bar(S.lime,dye,0,top-.059,rear+.021,len-.07,.46,.101,284)
  const doorW=min(1.679,step*.715)
  const doorH=2.031
  bar(S.timber,0x291e1c,entrance,floorY,rear+.079,doorW,doorH,.013,349,DETAIL,.16,'box')
  curtain(pick([0,1,1,2]),entrance-.233,floorY+doorH-.022,rear+.231,.934,.982,pick(cotton))
  bar(S.timber,lintel,entrance,floorY+doorH-.032,rear+.117,doorW+.505,.211,.326)
  steps(entrance,floorY-.015,min(step-.612,2.331),.092,min(.574,plinth*1.67))
  for(const e of [-1,1]){
    const m=e<0?left:right,u=e*(len-m)*.5
    plaster(white,u,plinth,.5*rear,m,h-plinth,-rear+.127)
    stop(u,plinth,.5*rear,m,h-plinth,-rear+.127)
    bar(S.lime,dye,u,plinth+.04,.5*rear,m+.029,.736,-rear+.199,404)
    bar(S.lime,dye,u,plinth+.886,.102,m+.04,.067,.068,153)
  }
  // End grain and a line of beams remain visible inside under the reeds.
  const ceiling=h-.139
  bar(S.plait,0xe8bf78,0,ceiling,-.5*depth,len+.095,.148,depth+.204,512,SOLID,.53)
  stop(0,ceiling,-.5*depth,len+.095,.179,depth+.204)
  bar(S.timber,lintel,0,top-.104,-.11,len+.312,.287,.425,534,SOLID)
  const lintelBlock=stop(0,top-.112,-.112,len+.183,.288,.426)
  lintelBlock.lintel=true
  const bred=h-top-.123
  if(bred>.017){
    plaster(white,0,top+.126,-.139,len+.086,bred+.043,.461,754,SOLID)
    stop(0,top+.126,-.139,len+.086,bred+.043,.461)
    bar(S.lime,dye,0,top+.132,-.102,len+.254,min(.157,bred),.542,375,DETAIL)
    if(bred>.326){
      const count=round(len/2.16)
      for(let j=0;j<count;j++){
        put('arcade_band'+hue,len*((j+.5)/count-.5),top+.223,.115,len*.2501/count,bred-.169,1,0xffedcc,252)
      }
    }
  }
  function load(u,v,k,type){
    const [a,b]=loc(u,v)
    parcel(scene,type,a,y+floorY,b,face+r(-.078,.077),k)
    stop(u,floorY,v,k*1.973,k*height[type],k*.919,'goods')
    if(type===1||type===0)stop(u+(type?-.918:.647)*k,floorY,v+(type?.411:-.048)*k,k*.415,k*1.686,k*.41,'goods')
  }
  function item(u,v,k,t){
    props(u,floorY+.003,v,k,t)
    if(!scene.pack.stock)stop(u,floorY,v,k*.677,k*(t===P.jars?.714:t===P.agave?1.1:.48),.667*k,'goods')
  }
  const textile=quay||seed%3!==1
  const opposite=rng()<.5?-1:1
  for(let i=0;i<=n;i++){
    const at=begin+step*i
    if(i>0&&i<n){
      const drum=(i===mainBay||i===mainBay+1)&&pier>2.471
      const m=drum?.453:.264
      mask(drum?'pier':'post',at,floorY,-.141,1,pier/3.123,1,pick(chalk),568,SOLID)
      stop(at,floorY,-.141,m,pier,m,'post')
      stop(at,floorY,-.141,m*1.518,.234,m*1.518,'post')
      if(drum)stop(at,top-.321,-.141,m*1.513,.327,m*1.513,'post')
    }
    bar(S.timber,lintel,at,ceiling-.227,rear*.5,.212,.276,.608-rear,324)
    stop(at,ceiling-.227,rear*.5,.212,.276,.608-rear)
    if(i===n)break
    const u=center(i),slot=(i-mainBay)*opposite
    if(i!==mainBay){
      const k=min((step-.248)/2.437,r(.881,1.087))
      const t=textile?pick([0,1,1,1,0,3]):pick([2,2,3,3])
      load(u,rear+.724,k,t)
      if(slot===1||slot===-1&&n===2){
        // A weaver kneels on an open bay with a length spread on a mat.
        if(rear< -3.471){
          const [a,b]=loc(u,-.49)
          const matK=min((step-.539)/2.513,.875)
          workMat(scene,a,y+floorY,b,face,matK,textile?3:2)
          stop(u,floorY,-.493,2.186*matK,.594*matK,.967*matK,'goods')
          if(textile)stop(u+.768*matK,floorY,-.577,.582*matK,1.16*matK,.61*matK,'goods')
          act(u,-.49-.992*matK,r(-.07,.048),6,textile?2:1,i,1)
        }else{
          act(u-.234,-.726,.114,1,textile?2:1,i,pick([1,5,2]))
          item(u+.672,-.617,.853,P.jars)
        }
      }else if(slot===-1){
        act(u-.498,-.713,PI*.49,2,textile?2:1,i,pick([1,5,2]))
        act(u+.498,-.676,-PI*.51,2,textile?2:1,i,pick([3,5]))
      }else if(slot<0||n===3){
        const w=min((step-.454)/2.533,.84)
        load(u,-.691,w,textile?(t===0?3:0):2)
      }else{
        act(u+.284,-.657,r(-.71,-.211),3,-1,i,7)
        item(u-.593,-.631,.864,P.basket)
      }
    }else if(n>2){
      act(u+.653,-1.78,-.14,1,textile?2:0,i,pick([2,3,5]))
      item(u-.82,-.971,.814,P.agave)
    }
    if(i!==mainBay&&pier>2.536){
      if(i===0||i===n-1&&slot<0){
        const type=slot<0?2:1
        const a=type===2?.96:.63
        const id=mask('blind'+type,u,top-.108,.065,(step-.16)/2.417,1,1,pick(cotton),195)
        hangPanel(stop(u,top-.118-a,.04,step-.203,a,.163,'cloth'),id,type===0?2:0,'blind')
      }else if(rng()<.527){
        mask('strand'+pick([0,1]),u,top-.071,.055,step/2.447,.843,1,0xffffff,125)
      }else{
        const tall=r(.728,1.313),width=step*r(.261,.471),a=u+opposite*step*.205
        const kind=pick([1,2,0])
        const id=mod('drop'+kind,a,top-.067,.094,width/1.17,tall/1.94,1,pick(cotton))
        hangPanel(stop(a,top-.1-tall,.072,width,tall,.158,'cloth'),id,kind)
      }
    }
  }
  city.stores.push({workers,entrance,quay})
  return {offset:(left-right)*.5,entrance,wide:span,doorW}
}
export function workmen(city,person){
  for(const shop of city.stores)for(const spawn of shop.workers)spawn(person)
  delete city.stores
}
