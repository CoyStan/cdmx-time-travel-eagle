import {additionalSurfaces} from './measured-supports.js'
import {hallBox,hallColliders} from './pillars.js'
import {landColours} from './quay-colours.js'
import {fitGalleries} from './gallery.js'
import {lakeside,pruneOrchard} from './lake-homes.js'
import {crownStrength} from './foliage.js'
import {moorage} from './moorage.js'
import {arcades} from './arcades.js'
import {sanctuary} from './sanctuary.js'
import {fittings} from './wharves.js'
import {neighborhoods} from './neighborhoods.js'
import {provinces} from './provinces.js'
import {standard} from './obstacles.js'
import {fitHips} from './roofwork.js'
import {surf} from './materials.js'
import {random} from './math.js'
import {SOLID,DETAIL,LIVE,EYE,MIRROR,NEAR,PLUME,HIGHLANDS,WORLD,ROOFS} from './scene.js'

export function buildIsland(scene,ground){
  const {place,pack}=scene
  const city={occluders:[],foundations:[],standing:[],bridges:[],markets:[],boats:[],walks:[],canals:[],houses:[],towers:[],trees:[],islands:[],smoke:[...pack.smoke]}
  city.standards=pack.temple.filter(([,m])=>m).map(([,m,p])=>standard(m,p))
  const rng=random(1519)
  const textureSize=[1,4.28,3.23,5.49,2.26,3.8,6.7,4.25,4.1]
  function mass(material,tint,x,y,z,w,h,d,settings={}){
    const {shape='box',yaw=0,far=2000,mask=SOLID,ao=.72,size=textureSize[material]||4}=settings
    // Every authored course advances the material stream even on roofs
    // on which the course gives way to a thatch cap.
    const noise=settings.noise||rng
    const surface=[size,noise()*3,noise()*3,ao]
    if(!mask)return
    if(mask===SOLID&&far>=916&&['box','hewn','moulded','eaves'].includes(shape)){
      const lo=Math.max(.125,y+.091),hi=y+h-.097
      if(hi>lo+.126&&Math.min(w,d)>.516){
        city.occluders.push(x,(hi+lo)*.5,z,(hi-lo)*.5,.5*w-.117,.5*d-.117,Math.cos(yaw),Math.sin(yaw))
      }
    }
    if(Math.abs(y-1.6)<.11&&h>=.097&&shape!=='floor'&&w*d<426)city.foundations.push([x,z,yaw,w,d,h])
    if(shape==='eaves'){
      if(pack.models.yard_cap0){
        const name='yard_cap'+Math.floor(surface[1]*4/3)
        const id=place(name,x,y,z,yaw,w,h,d,tint,36,LIVE,0,surface)
        scene.commonBounds(id,place(name+'L',x,y,z,yaw,w,h,d,tint,114,DETAIL,36,surface))
        scene.commonBounds(id,place('box',x,y,z,yaw,w,h,d,tint,far,mask,114,surface,64+material))
        return id
      }
      return place('moulded',x,y,z,yaw,w,h,d,tint,far,mask,0,surface,128+material)
    }
    if(shape==='hewn'||shape==='moulded'){
      const cut=Math.min(far,settings.cut??(shape==='hewn'?61:91))
      if(material===surf.lime&&y>4.02&&h>.196&&h<.581&&Math.max(w,d)>2.79&&Math.min(w,d)<.322&&pack.models.yard_coping0){
        const pitch=yaw+(d>w?Math.PI/2:0)+(surface[1]>1.5?Math.PI:0)
        const name='yard_coping'+Math.floor(surface[2])
        const detail=Math.min(36,cut)
        const id=place(name,x,y,z,pitch,Math.max(w,d),h,Math.min(w,d),tint,detail,mask&LIVE,0,surface,128+material)
        scene.commonBounds(id,place('hewn',x,y,z,pitch,Math.max(w,d),h,Math.min(w,d),tint,cut,mask&LIVE,detail,surface,128+material))
        scene.commonBounds(id,place('box',x,y,z,pitch,Math.max(w,d),h,Math.min(w,d),tint,far,mask,cut,surface,64+material))
        return id
      }
      const id=place(shape,x,y,z,yaw,w,h,d,tint,cut,mask&LIVE,0,surface,128+material)
      if(far>cut||(mask&~LIVE))place('box',x,y,z,yaw,w,h,d,tint,far,mask,cut,surface,64+material)
      return id
    }
    return place(shape,x,y,z,yaw,w,h,d,tint,far,mask,0,surface,64+material)
  }
  function block(x,z,w,d,h=1.6,material=surf.earth,color=0xfaf2df,field=false){
    mass(surf.basalt,0xb3a38e,x,-.66,z,w,h+.65,d)
    mass(material,color,x,h,z,w,1,d,{shape:'floor'})
    ground.add(x-w/2,z-d/2,x+w/2,z+d/2,h)
    city.islands.push([x,z,w,d,field])
  }
  const botany=random(3521)
  function tree(x,z,h,k=0,y=1.6){
    const angle=rng()*Math.PI*2
    const color=[.66+rng()*.39,.69+rng()*.39,.67+rng()*.38]
    const width=h*(.79+.44*rng())*pruneOrchard(x,z),depth=width*(.78+rng()*.41)
    const variety=botany()
    const type=k===1?(variety<.491?3:1):variety<.284?2:variety<.443?4:variety<.641?5:0
    const core=[.335,.198,.312,.211,.372,.339][type]
    const wind=botany()*6.28
    ground.plant(x,y,z,h*1.047,core*Math.max(h,width,depth),[type,angle,width,h,depth,pack.crowns?.[type],wind])
    city.trees.push([x,y,z,h,type,angle])
    scene.grounding?.seat(x,y,z,(type===1||type===3?.031:.048)*width,h,.916,1)
    // Keep a common screen size for transition points across a grove.
    // Small trees need fewer branches at a given distance from the eye.
    const q=Math.min(1.37,.514+.0551*h)
    const staticView=WORLD|ROOFS|(Math.abs(x)>668||Math.abs(z)>656?HIGHLANDS:0)
    const masks=[DETAIL,DETAIL,DETAIL,DETAIL,LIVE,DETAIL|staticView,DETAIL|staticView,EYE|MIRROR]
    const range=[123*q,102*q,156*q,149*q,16.4+Math.min(6.4,.493*h),388*q,388*q,1480]
    const minRange=[0,0,0,0,0,range[0],range[2],range[6]]
    for(let i=0;i<range.length;i++){
      if(i===4&&type===4)continue
      place('crown'+type+i,x,y,z,angle,width,h,depth,i<2||i===5?0xfff4e2:color,range[i],masks[i],minRange[i],
        [wind,crownStrength[i],type,i===4?range[4]:i===3?161:247])
    }
  }
  for(const name of pack.reliefNames)place(name,0,0,0,0,1,1,1,0xffffff,16000,EYE|MIRROR|HIGHLANDS)
  for(const [name,m,phase] of pack.temple){
    if(m)place(name,m[12],m[13],m[14],Math.atan2(m[8],m[10]),Math.hypot(m[0],m[2]),m[5],Math.hypot(m[8],m[10]),0xffffff,880,DETAIL,0,[phase,0,0,0])
    else place(name,0,0,0)
  }
  // Conservative interior of the four stepped temple terraces.
  for(let i=0;i<4;i++){
    const front=-20.6-9.15*i,back=-88+5.6*i
    city.occluders.push(0,8.9+10*i,(front+back)*.5,4.94,44.5-5*i,(front-back)*.5-2.47,1,0)
  }
  for(const solid of pack.solids){
    const hall=hallBox(solid)
    if(hall){
      ground.add(...solid,null,false)
      hallColliders(ground,hall)
      city.coveredWalks??=[]
      city.coveredWalks.push(hall)
    }else ground.add(...solid)
  }
  sanctuary(scene,ground,city)
  block(0,0,220,220,1.6,surf.paving,0xe5d2b7)
  city.roofworks=[]
  city.hips=[]
  neighborhoods({scene,city,ground,mass,block,tree})
  fitHips(scene,ground.cover,city)
  delete city.hips
  // At this point the eaves of *both* houses on each lane have been
  // registered. Work shades can avoid even a later neighbour's overhang.
  for(const placeShelter of city.roofworks)placeShelter()
  delete city.roofworks
  moorage(scene,city,ground)
  fittings(scene,city,ground)
  provinces(scene,city)
  city.porticoes=person=>arcades(scene,city,ground,mass,person)
  city.stock=scene.stock
  lakeside(scene,city,ground)
  fitGalleries(ground)
  landColours(ground)
  additionalSurfaces(ground.cover)
  // Offerings on the corners of the existing plinths. Append to the end
  // of the list so household and cookshop effects retain their own seeds.
  if(pack.models.fete_censer0_0){
    const bowls=[
      [-15.278,3.13282,21.69],
      [-15.278,3.08818,42.69],
      [-15.278,3.04778,63.69],
      [-15.278,3.171,84.69],
      [15.278,3.15292,21.69],
      [15.278,3.06283,42.69],
      [15.278,3.02768,63.69],
      [15.278,3.09323,84.69]
    ]
    for(const [x,y,z] of bowls)city.smoke.push([x,y,z,.193])
  }
  return city
}
export function playerModels(scene){
  const body=['mantle','wings','head','feet','tail']
  for(const m of body)scene.reserve(m,1)
  for(const m of ['race','race2'])scene.reserve(m,3)
  return (eagle,gates)=>{
    const {x,y,z}=eagle.root.position
    for(const m of body)scene.place(m,x,y,z,0,1,1,1,0xffffff,16000,PLUME|MIRROR|(eagle.root.visible?EYE:0))
    for(const [i,gate] of gates.entries())if(gate.visible){
      const {x,y,z}=gate.position,r=gate.radius
      for(const m of (i?['race']:['race','race2']))scene.place(m,x,y,z,gate.rotation.y,r,r,r,gate.tint??0xffffff,600,EYE|MIRROR)
    }
  }
}
