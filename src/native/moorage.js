// Berths are set beside landings, beyond the farthest sweep of a paddle.
// At the (+) bank bow north is along local u. The axis convention makes
// the two painters land to starboard irrespective of canal side.
import {parcel} from './stores.js'
import {marsh} from './marsh.js'
import {random} from './math.js'
import {SOLID,LIVE,DETAIL} from './scene.js'

const {abs,sin,cos,sign,PI}=Math
// x of shore, z centre, cargo (pottery, produce, flowers), freeboard,
// occupant, distance out from the coping.
const stations=[
  [-11,161.66,1,.968,true,1.817],
  [11,151.42,0,.798,false,1.561],
  [-11,195.674,2,.937,true,1.841],
  [11,201.337,0,1.003,true,1.517],
  [11,192.974,1,.898,false,1.391],
  [11,214.846,2,.853,false,1.936],
  [-11,227.139,1,.967,true,1.756],
  [11,235.89,0,.907,false,1.854],
  [-11,236.158,2,.857,false,1.754],
  [-11,253.13,1,.839,true,1.573],
  [11,260.368,2,.996,true,1.821],
  [-11,288.916,0,.927,false,1.447],
  [11,302.327,1,1.016,false,1.835],
  [-11,303.674,2,.914,true,1.811],
  [-11,340.378,1,.919,false,1.917],
  [11,352.387,1,1.001,true,1.411],
  [11,375.327,2,.913,true,1.707],
  [-11,373.341,2,1.068,false,1.853],
  [-11,411.71,0,.941,true,1.573],
  [11,420.58,1,1.122,false,1.566]
]
const roofs=[
  [11,207,0,0xb6522d],
  [-11,296,1,0xfde4c9],
  [11,382,2,0x3b7a74],
  [11,158,1,0xdaaf6e],
  [-11,202,2,0xc57c44]
]
const crates=[
  // Replaces the isolated pots in the way of the cargo.
  [11,202.68,0,.881],[11,195.84,1,.844],[11,210.834,3,.749],
  [-11,196.65,2,.964],[-11,223.17,1,.914],[-11,230.2,3,.958],
  [11,240.09,2,.783],[11,263.03,0,.953],
  [-11,292.271,1,.911],[11,298.97,3,.881],
  [-11,344.07,0,.765],[11,349.128,2,.836],[11,378.364,3,.813],
  [-11,412.77,2,.81],[11,422.918,1,.938]
]
const used=(x,z,c,range)=>abs(x-c[0])<2.14&&abs(z-c[1])<range
export function receiving(x,z){
  return roofs.some(t=>used(x,z,t,3.226))||crates.some(t=>used(x,z,t,2.004))||
    (x>10.57&&x<13.1&&z>189.2&&z<205)
}
export function moorage(scene,city,ground){
  if(!scene.pack.models.dugout80)return
  const {cover}=ground
  const rng=random(90462),R=(a,b)=>a+rng()*(b-a)
  const pick=a=>a[rng()*a.length|0]
  const margin=marsh(scene.place)
  for(const [x,z,load,size,attended,d] of stations){
    const s=sign(x),a=s>0?0:PI
    const mx=x-s*d,seed=rng()*2*PI
    city.boats.push({x:mx,z,a,angle:a,moored:true,attended,kind:6+load,size,paint:0xffebc8,
      seed,speed:0,spin:0,delay:0,stroke:0,moving:0,rate:0,motion:[0,0,0,0]})
    for(const i of [-1,1]){
      const px=mx+s*.742*size,pz=z+i*2.916*size
      scene.place('trade_bollard',px,0,pz,a,size,size,size,0xffe7d0,131,DETAIL)
      cover.post(px,-.28,pz,.111*size,1.451*size+.28)
    }
  }
  const workers=[]
  city.wharfPassages=[]
  const spawn=(x,y,z,a,job,kind,id,product=-1)=>workers.push(person=>{
    const p=person(x,y,z,a,job>=5?2:job)
    p.kind=kind;p.job=job;p.quayside=true;p.onStep=y<1.59||y>1.64
    if(product>=0)p.exchange={id:18000+id,kind:product,yaw:a}
  })
  for(const [i,[x,near,pattern,tint]] of roofs.entries()){
    const q=city.landings.find(([u,v,a,stairs])=>stairs&&abs(x-u)<.04&&abs(v-near)<.61)
    if(!q)continue
    const [,z,yaw]=q,s=sign(x),name='trade_pier'+pattern
    city.wharfPassages.push({x:s*14.38,z,width:8.41,reach:1.118})
    const loc=(a,b)=>[x-s*b,z+s*a]
    const hand=[0,0,0,pattern===1?-1:1]
    const view=(level,lo,hi,bits)=>scene.place(name+level,x,0,z,yaw,1,1,1,tint,hi,bits,lo,hand)
    const anchor=view('',0,20,LIVE)
    scene.commonBounds(anchor,view('_mid',20,56,DETAIL))
    scene.commonBounds(anchor,view('_low',56,96,DETAIL))
    scene.commonBounds(anchor,view('_small',96,521,SOLID))
    const block=(u,dy,v,w,h,d,kind='shade')=>{
      const [a,b]=loc(u,v)
      return cover.block(a,dy,b,w,h,d,yaw,kind)
    }
    for(const e of [-1,1]){
      for(const v of [-1.177,2.179]){
        const [a,b]=loc(e*2.565,v)
        const y=v>0?-.266:1.451
        cover.post(a,y,b,.14,4.797-.186*v-y)
        block(2.318*e,3.73-.186*v,v,.674,.835,.187)
      }
      const [px,pz]=loc(e*2.508,2.316)
      for(let j=0;j<4;j++){
        margin.rush(px+s*R(-.169,.37),-.029,pz+e*s*R(.05,.46),rng()*PI,.581,R(.76,1.123),.671)
      }
      margin.surface(px-.324*s,pz+s*e*.607,yaw)
    }
    for(let j=0;j<4;j++){
      const v=j-.93
      block(0,4.107-.186*v,v,5.294,.616,1.13)
    }
    const net=block(hand[3]*2.645,1.766,.491,.239,2.772,3.399,'cloth')
    net.net=true
    net.edge=scene.pack.nets?.[pattern]
    ground.add(x-1.473,z-2.691,x+1.473,z+2.691,5.16,null,false)
    // The steps of the cut-stone model are deep enough for one foot.
    // Keep off the two noses of the side walls and the central aisle.
    const at=(u,y,v,a,job,kind,id,prop)=>{
      const [px,pz]=loc(u,v)
      if(city.standing.some(([tx,y,tz])=>(px-tx)**2+(pz-tz)**2<.752))return
      spawn(px,y,pz,yaw+a,job,kind,id,prop)
    }
    if(i===0||i===3||i===4){
      at(1.112,1.224,1.008,-2.473,2,3,i,2)
      at(.376,1.68,.189,.623,1,5,i,2)
      at(-1.439,1.612,-.79,.188,3,7,i)
    }else{
      at(-.94,1.68,.201,-.111,1,1,i,3)
      at(.691,1.612,-.757,.426,3,0,i)
    }
    if(i===0){
      const [a,b]=loc(-1.114,.608)
      scene.place(scene.pack.props.jars,a,1.452,b,yaw,.56,.61,.471,0xffffff,104,LIVE)
    }
  }
  for(const [i,[x,z,kind,k]] of crates.entries()){
    const s=sign(x),yaw=-s*.5*PI
    const px=x+s*.792
    // Offset the lower mats from the narrow lip of the canal wall.
    parcel(scene,kind,px,1.617,z,yaw+R(-.088,.054),k)
    cover.block(px,1.609,z,k*2.189,k*[1.611,1.421,1.044,1.076][kind],1.013*k,yaw,'goods')
    if(i%3!==2){
      const pz=z-1.464*s
      const free=!city.trees.some(([cx,,cz])=>(cx-px)**2+(cz-pz)**2<.761)
      if(free&&!city.standing.some(([cx,,cz])=>(cx-px)**2+(cz-pz)**2<.82)){
        spawn(px,1.614,pz,yaw+R(.25,1.168),1,pick([5,3,2]),50+i,[2,2,0,1][kind])
      }
    }
  }
  // Keep the loading party beside the stacked mantles and clear of the
  // through lane. These two share the same hand-off clock.
  spawn(11.674,1.613,198.196,.143,2,5,33,2)
  spawn(11.857,1.613,199.242,3.188,2,3,33,2)
  spawn(11.636,1.612,191.229,-.817,0,7,36)
  city.stores.push({workers})
}
