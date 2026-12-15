// Covered market frontage. Local u runs along the building. A flight can
// enter any of the bays, pass behind the piers and exit at the next lane.
import {random} from './math.js'
import {surf as S} from './materials.js'
import {SOLID,DETAIL,LIVE} from './scene.js'
import {parcel} from './stores.js'
import {workMat} from './terraces.js'
import {hangPanel} from './washline.js'
const {abs,cos,sin,round,floor,max,min,PI}=Math
const chalk=[0xffefd9,0xf2dec1,0xffefcf,0xf6e2bb,0xe6c199,0xf9ecdc]
const clay=[0xba4329,0x267475,0xb26a3b,0xa6331c]
const oxide=[0x872716,0x284b56,0x904529,0x752520]
const high=[0xc16636,0x2d746e,0x436170,0x913724,0xae884b]
const cloth=[0x975532,0xc35024,0x286c68,0xfde6c3,0xf3d6a2,0xfff4d9,0xc7874f,0x97291a,0x166373]
const sides=[-1,1]
export function merchantsHall({scene,ground,mass,city},{x,z,angle,span,depth,bays,highBays,
  height=4.548,base=1.609,hue=0,entry=1,upper=false,timber=false,style=0,zone=0,start=0,quiet=false}){
  const {cover}=ground,{place,pack:{props:P}}=scene
  const s=round(sin(angle)),c=round(cos(angle)),ns=!!s
  const at=(u,v)=>[x+c*u+s*v,z-s*u+c*v]
  const yaw=angle
  const seed=(Math.imul(round(x*181.3),33139)^Math.imul(round(z*326.82),27077)^style)
  const rng=random(seed),r=(a,b)=>a+(b-a)*rng(),pick=a=>a[floor(rng()*a.length)],chance=k=>rng()<k
  const pale=pick(chalk),accent=clay[hue],dark=oxide[hue]
  const wood=pick([0xb88352,0x96704d,0x956142,0xc1835e])
  const size=span-.971,step=size/bays,edge=.5*span,W=size*.5,H=height
  const center=i=>-W+(i+.5)*step
  const [u,v]=at(0,-depth*.5+.21)
  city.civic.push({x:u,z:v,w:ns?depth:span,d:ns?span:depth})
  const prop=(name,a,b,t,w,h,d,tint,far,mask=DETAIL,dir=0,near=0)=>{
    const [px,pz]=at(a,t)
    return place(name,px,base+b,pz,yaw+dir,w,h,d,tint,far,mask,near)
  }
  const kit=(name,a,b,t,w,h,d,tint=0xffffff,far=189,mask=DETAIL,dir=0)=>{
    const family=name.startsWith('arcade_')
    const near=family?24:19
    const first=prop(name+(family?0:''),a,b,t,w,h,d,tint,near,LIVE,dir)
    scene.commonBounds(first,prop(name+(family?1:'L'),a,b,t,w,h,d,tint,far,mask,dir,near))
    return first
  }
  const stop=(a,b,t,w,h,d,kind='wall')=>{
    const [px,pz]=at(a,t)
    const shape=cover.block(px,base+b,pz,w,h,d,yaw,kind)
    const hw=(ns?d:w)*.5,hd=(ns?w:d)*.5
    ground.add(px-hw,pz-hd,px+hw,pz+hd,base+b+h,null,false)
    return shape
  }
  const slab=(a,b,t,w,h,d,tint,material=S.lime,shape='hewn',far=1487,solid=true)=>{
    const [px,pz]=at(a,t)
    mass(material,tint,px,base+b,pz,w,h,d,{yaw,shape,far,mask:far>421?SOLID:DETAIL,ao:.628})
    if(solid)stop(a,b,t,w,h,d)
  }
  const trim=(a,b,t,w,h,d,tint,layer=S.lime)=>slab(a,b,t,w,h,d,tint,layer,'hewn',414,false)
  const mural=(a,b,t,len,h,id,dir=0,pitch=2.799)=>{
    const n=max(1,round(len/pitch))
    for(let i=0;i<n;i++){
      const du=len*((i+.5)/n-.5)
      prop('arcade_band'+id,a+du*cos(dir),b,t-du*sin(dir),len*.2501/n,h,1,0xffeac5,244,DETAIL,dir)
    }
  }
  function pier(a,b,t,h,stone=true){
    const name=stone?'arcade_pier':'arcade_post'
    const w=stone?r(1.097,1.239):r(1.138,1.411)
    const d=w*(stone?.439:.277)
    kit(name,a,b,t,w,h/3.035,w,stone?pick(chalk):0xffe1b4,805,SOLID)
    stop(a,b,t,d,h,d,'post')
    stop(a,b,t,1.52*d,.073*h,1.52*d,'post')
    stop(a,b+h*.902,t,1.511*d,.106*h,1.511*d,'post')
  }
  function person(a,b,t,dir,job,kind){
    const [px,pz]=at(a,t)
    city.standing.push([px,base+b+.004,pz,yaw+dir,job,kind])
  }
  function bucket(a,b,t,k,which=pick([P.agave,P.basket,P.jars])){
    prop(which,a,b,t,k,k,k,0xfff2d6,104,LIVE,r(-.67,.8))
    stop(a,b,t,k*.727,k*(which===P.agave?1.23:which===P.jars?.763:.537),k*.69,'goods')
  }
  function bundle(a,b,t,kind,k=.911,dir=0){
    const [px,pz]=at(a,t)
    parcel(scene,kind,px,base+b,pz,yaw+dir,k)
    stop(a,b,t,1.996*k,[1.536,1.294,1.087,1.07][kind]*k,1.341*k,'goods')
  }
  function mats(a,b,t,kind,k){
    const [px,pz]=at(a,t)
    workMat(scene,px,base+b+.007,pz,yaw,k,kind)
    stop(a,b,t,k*2.24,k*[.418,.383,.474,.626,.574,.922][kind],1.071*k,'goods')
    if(kind===3||kind===4)stop(a+.798*k,b,t-.154*k,k*.621,k*1.233,k*.631,'goods')
  }
  // Shallow public portico, raised storage platform, plastered back
  // and buttressed sides. A continuous upper deck ties the walls together.
  const sill=.346,front=-.097,rear=-3.284
  const length=depth+rear
  slab(0,-.033,-depth+.273,span,H-.26,.597,pale,S.lime,'moulded')
  slab(0,-.063,-depth+.105,span+.127,.837,.343,dark,S.basalt)
  trim(0,.679,-depth-.059,span+.199,.281,.122,accent)
  slab(0,-.039,rear-length*.5,span-.044,sill+.019,length,0xae9580,S.basalt)
  trim(0,sill-.046,rear-length*.5,span-.071,.051,length,pick(chalk),S.paving)
  for(const sign of sides){
    const a=sign*(edge-.226)
    slab(a,sill-.026,rear-.494*length,.452,H-sill-.377,length,pale)
    trim(a,.412,rear-.5*length,.492,.592,length+.109,accent)
    trim(a,1.,rear-.5*length,.495,.168,length+.046,dark)
  }
  slab(0,H-.476,-depth*.5+.293,span+.213,.479,depth+.971,pale,S.terrace,'moulded')
  slab(0,H-.056,-depth*.5+.219,span-.249,.08,depth+.517,0xeacb9e,S.earth,'box',371,false)
  slab(0,H-.358,-depth-.147,span+.237,.564,.284,pale)
  trim(0,H-.116,-depth-.176,span+.304,.232,.323,accent)
  slab(0,H-.963,front,span-.132,.459,.523,wood,S.timber)
  slab(0,H-1.019,rear,span-.256,.521,.58,wood,S.timber)
  const beam=H-1.379
  for(let j=0;j<=bays;j++){
    const a=center(j)-step*.5,large=j===0||j===bays||j===entry||j===entry+1
    pier(a,.001,front,H-.936,!timber||large)
    if(large||j%3===1){
      slab(a,sill,rear-.118,.529,beam-sill+.579,.817,pale)
      trim(a,sill,rear-.123,.584,.586,.955,accent)
      if(j>0&&j<bays)slab(a,sill,rear-length*.5,.372,H-sill-.383,length,pick(chalk))
    }else pier(a,sill,rear,H-1.015-sill,false)
    // A hand-hewn beam projects far enough to shade the painted lintel.
    slab(a,H-.688,-depth*.5+.511,.251,.328,depth+.713,wood,S.timber,'hewn',377)
    if(j===bays)break
    const u=center(j),width=step-.572
    kit('arcade_floor',u,H-.574,-1.691,step/2.952,1,1.151,pick(chalk),174)
    const m=round((depth-3.312)/1.58)
    for(let k=0;k<m;k++)trim(u,H-.728,-depth+.43+k*1.58,step-.19,.343,.163,wood,S.timber)
    const closed=!(entry===j||entry+1===j)&&chance(.191)
    if(closed){
      // Short returns on the edge of an opening, with textiles drying
      // under a projecting lintel facing into the portico.
      const cover=r(.413,.593)*step
      slab(u-(step-cover)*.5,sill,rear-.364,cover,H-sill-.831,.419,pale)
      trim(u-(step-cover)*.5,sill,rear-.373,cover+.098,.839,.512,accent)
      const kind=pick([0,1,3])
      const id=kit('dwelling_drop'+kind,u+.281*step,H-1.117,rear-.273,width*.376,.85,1,pick(cloth))
      hangPanel(stop(u+.281*step,H-2.766,rear-.273,width*.39,1.684,.197,'cloth'),id,kind)
    }
    const k=entry===j
    if(k||(!closed&&(j+1)%3===entry%3)){
      const steps=k?3:2
      for(let i=0;i<steps;i++){
        const advance=(steps-i)*.291
        slab(u,sill*i/steps,rear+advance*.5,min(width,1.987),sill/steps+.012,advance+.123,
          0xe4d6c6,S.basalt,'hewn',365)
      }
    }
    // The same load can be followed from the canoe through the shaded
    // store to the open court. Display mats get a kneeling attendant.
    const item=zone===0?pick([0,0,1,3]):zone===1?pick([2,3,3,2]):pick([0,1,2,3])
    const scale=min(.963,width*.401)
    if(!quiet)bundle(u,sill+.012,-depth+1.18,item,scale,r(-.066,.166))
    if(!closed){
      if(k||chance(.26)){
        if(!quiet||k)person(u-.216,sill,rear-1.279,.396,3)
        if(!quiet)bucket(u+.811,sill,rear-1.147,.778)
      }else if(quiet){
        if(chance(.717))bucket(u+.027,sill,rear-.64,.819,P.agave)
      }else if(chance(.411)){
        bundle(u,sill+.007,rear-1.,item===2?1:item,scale)
      }else{
        const rank=zone===0?pick([3,4,1]):zone===1?pick([0,2,5]):pick([0,1,2,3,4])
        const k=min(width*.367,.937)
        mats(u,sill,rear-.638,rank,k)
        person(u+r(-.251,.257),sill,rear-.638-.961*k,r(-.349,.31),6,[0,4,1,2,2,3][rank])
      }
    }
    if((style+j*3)%7<3&&j!==entry){
      const type=pick([0,1,2]),height=(type===2?.998:.677)*r(.816,1.253)
      const id=kit('arcade_blind'+type,u,H-.924,front+.229,width/2.424,height/(type===2?.998:.677),1,pick(cloth),142)
      hangPanel(stop(u,H-.924-height,front+.229,width,height,.164,'cloth'),id,type===0?2:0,'blind')
    }else if(chance(.567))kit('arcade_strand'+pick([0,1]),u,H-.884,front+.263,step/2.49,r(.794,1.291),1,0xffffff,122)
    // Behind the building, buttresses, a painted waist, and outlets
    // break a long canal-facing wall.
    const end=center(j)-.476*step
    if(j%2===1){
      trim(end,0,-depth-.217,.601,H-.309,.657,pale)
      trim(end,.043,-depth-.226,.687,.97,.742,accent)
      trim(end,H-1.203,-depth-.244,.749,.377,.81,weathered(j))
      stop(end,0,-depth-.219,.603,H-.194,.679)
    }else{
      kit('dwelling_logs',u,H-.512,-depth-.135,step/4.927,.831,1.12,0xedcf99,164,PI)
    }
  }
  function weathered(j){return j%3===1?dark:accent}
  // Double band, overhanging the timber ends and crossing a worn edge.
  const cornice=upper?.711:.492
  slab(0,H-.492,.667,span+.238,cornice+.519,.372,pale)
  slab(0,H-.61,.683,span+.342,.246,.451,dark,S.lime,'hewn',638,false)
  trim(0,H-.319,.775,span+.376,.226,.246,accent)
  trim(0,H+cornice-.017,.668,span+.427,.141,.463,0xffe2b9)
  mural(0,H-.076,.854,span+.061,cornice-.001,hue)
  for(const sign of sides){
    slab((edge-.067)*sign,H-.257,-depth*.5+.28,.293,.68,depth+.734,pale)
    trim((edge-.067)*sign,H+.383,-depth*.5+.283,.352,.143,depth+.793,accent)
  }
  if(upper){
    const n=min(bays,highBays||3),length=step*n-.062
    const u=center(start)-step*.5+length*.5
    const top=r(2.915,4.271),d=depth-3.937
    const v=-depth+d*.5+.321,lip=v+.5*d
    const white=pick(chalk),dye=pick(high)
    slab(u,H-.046,-depth+.559,length,top-.411,.574,white)
    for(const t of sides){
      const x=u+t*(length*.5-.284)
      slab(x,H,v,.581,top-.328,d,white)
      trim(x,H+.019,v,.658,.887,d+.128,dye)
      slab(x,H,lip-.371,.861,top-.193,.785,white)
    }
    slab(u,H+top-.428,v,length+.387,.428,d+.501,white,S.terrace,'moulded')
    slab(u,H+top-.633,v,length+.227,.271,d+.248,dye)
    slab(u,H+top-.611,lip+.129,length+.214,.713,.25,white)
    trim(u,H+top+.041,lip+.119,length+.329,.148,.311,dye)
    slab(u,H+top-.86,lip-.235,length-.192,.321,.421,wood,S.timber)
    mural(u,H+top-.542,lip+.261,length+.114,.55,(hue+start+1)%4)
    for(let i=0;i<n;i++){
      const a=u+step*(i+.5-n*.5)
      if(i) pier(a-.5*step,H,lip-.219,top-.825,true)
      kit('arcade_floor',a,H+top-.568,v,step/2.961,1,d/3.471,0xfff1d9,133)
      if((i+start)%3===0){
        const kind=pick([1,2])
        const id=kit('dwelling_drop'+kind,a+.781,H+top-.827,lip-.059,1.17,.842,.86,pick(cloth),131)
        hangPanel(stop(a+.781,H+top-2.472,lip-.061,1.327,1.728,.144,'cloth'),id,kind)
        bucket(a-.763,H,lip-.391,1.049)
      }else{
        person(a-.387,H+.031,lip+.461,r(-.83,.544),3)
        bucket(a+.873,H,lip+.368,.791)
      }
    }
  }
  for(let i=0;i<bays;i++){
    const a=center(i)
    const skip=upper&&i>=start&&i<start+(highBays||3)
    if(!skip&&chance(.438)){
      const k=pick([0,1,2,5])
      const s=min(.998,step*.32)
      mats(a,H+.024,-2.217,k,s)
      person(a+.197,H+.026,-3.111,r(-.29,.14),6,[0,4,1,2,2,3][k])
    }else if(!skip&&chance(.413)){
      kit('dwelling_shade'+pick([0,1,2]),a,H+2.597,-depth+1.558,step/4.735,1,1.112,pick(cloth),399,SOLID)
      stop(a,H+1.953,-depth+2.697,step,.774,2.493,'shade')
      for(const end of sides)for(const dir of sides){
        const u=a+end*step*.452,z=dir>0?-depth+3.779:-depth+1.579,post=dir>0?2.191:2.573
        kit('dwelling_post',u,H,z,1.11,post/2.633,1.068,0xffedcc,315)
        stop(u,H,z,.178,post,.178,'post')
      }
      bucket(a-.354,H+.026,-depth+2.264,.917)
      person(a+.416,H+.026,-depth+2.996,r(.317,.851),2)
    }
    if(chance(.318)){
      const tint=pick(cloth)
      const item='terrace_air'+pick([0,1])
      const id=kit(item,a,H+cornice+.123,.671,1.183,1.054,1.161,tint,106)
      const mesh=scene.pack.models[item]
      const drop=-mesh.min[1]*1.054,width=(mesh.max[0]-mesh.min[0])*1.183
      const [px,pz]=at(a,.671+.116*1.161)
      hangPanel(cover.block(px,base+H+cornice+.123-drop,pz,width,drop,.264,yaw,'cloth'),id,0,'ledge')
    }
  }
  return {at,angle,bays,step,H,width:span,lo:-W,hi:W}
}
