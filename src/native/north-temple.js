import {surf as S} from './materials.js'
import {SOLID,DETAIL,LIVE} from './scene.js'
import {
  northBase as base,deckLevel as deck,topLevel,cause,landing,foot,stairRun,
  red,blue,bone,basalt,weather,sides,stage,sanctum
} from './north-plan.js'
const {PI,min,cos,sin,abs}=Math
// Twin sanctuaries at the north end of the city. A different footprint,
// taper, carving programme, summit and access from the larger precinct.
export function northTemple({scene,city,ground,mass}){
  const {place,commonBounds}=scene
  const [X,Z]=cause
  const guard=(x,y,z,w,h,d,a=0,kind='wall')=>ground.cover.block(x,y,z,w,h,d,a,kind)
  const guide=(x,y,z,w,d)=>ground.add(x-w*.5,z-d*.5,x+w*.5,z+d*.5,y,null,false)
  const seal=(x,y,z,w,h,d)=>city.occluders.push(x,y+h*.5,z,h*.5,w*.5,d*.5,1,0)
  const solid=(x,y,z,w,h,d,color,mat=S.lime,shape='hewn',far=1837)=>{
    mass(mat,color,x,y,z,w,h,d,{shape,far})
    guard(x,y,z,w,h,d)
    guide(x,y+h,z,w,d)
  }
  const courses=(x,y,z)=>(u,b,v,w,h,d,paint,surf,edge,inset)=>{
    const q=guard(x+u,y+b,z+v,w,h,d)
    if(inset>0)q.leanX=q.leanZ=inset/h
    guide(x+u,y+b+h,z+v,w,d)
  }
  function pair(name,x,y,z,cut=84,tint=0xffffff,w=1,h=w,d=w,yaw=0){
    const a=place(name+0,x,y,z,yaw,w,h,d,tint,cut,DETAIL)
    commonBounds(a,place(name+1,x,y,z,yaw,w,h,d,tint,1837,SOLID,cut))
  }
  function carving(name,x,y,z,yaw,s,h,d,tint,w,high,deep){
    const cuts=[0,17*s,68*s,1318]
    let a
    for(let i=0;i<3;i++){
      const b=place('coatl_'+name+i,x,y,z,yaw,s,h,d,tint,cuts[i+1],i===2?SOLID:DETAIL,cuts[i])
      if(i)commonBounds(a,b)
      else a=b
    }
    guard(x,y,z,w*s,h*high,d*deep,yaw)
    guide(x,y+h*high,z,w*s,deep*d)
  }
  function fire(x,y,z,north,k,lit=true,yaw=0){
    pair('coatl_fire'+Number(north),x,y,z,28*k,0xffffff,k,k,k,yaw)
    ground.cover.post(x,y,z,.74*k,1.91*k,'wall')
    guide(x,y+1.91*k,z,1.57*k,1.57*k)
    if(lit)city.smoke.push([x,y+1.911*k,z,k])
  }
  // The platform remains level behind the great stair. Lower faces of
  // the platform alternate between dressed stone and renewed render.
  solid(X,base,383,86.866,.652,80.871,0xb39f88,S.basalt)
  solid(X,base+.643,383,86.502,.941,80.364,weather)
  solid(X,deck-.363,383,86.774,.272,80.692,red)
  solid(X,deck-.108,383,86.9,.108,80.768,0xe8d8bb,S.paving)
  const size=76,depth=60
  for(let i=0;i<4;i++){
    const y=deck+i*8
    pair('north_stage'+i,X,y,Z,107)
    stage(i,courses(X,y,Z))
    seal(X,y+.117,Z,size-8.96*i-7.143,7.727,depth-8.96*i-7.143)
    seal(X,y+.223,Z,size-8.96*i-4.539,3.44,depth-8.96*i-4.539)
  }
  // Ten modules of eleven treads, each cut to the local rise/run.
  const sx=.781,sy=.8,sz=stairRun/36.85
  for(const s of sides){
    const cx=X+s*12.205*sx
    for(let i=0;i<10;i++){
      const k=((i*3+s+1)+(i>>1))%4
      pair('monument_course'+k,cx,deck+3.2*i,foot-stairRun*i*.1,61,
        [1.018,.955,.89],.928*sx,.96,sz*1.2)
    }
    const color=s>0?red:blue
    for(let j=0;j<2;j++){
      pair('coatl_wall'+j,X+s*(j?24.084:1.191)*sx,deck,foot,99,color,sx,sy,sz)
    }
  }
  for(let i=0;i<110;i++){
    const f=foot-i*stairRun/110,b=f-stairRun/110,y=deck+(i+1)*32/110
    const cap=y+(i<86?.913:1.364)
    ground.add(X-22.17*sx,b,X+22.17*sx,f,y)
    ground.add(X-2.424*sx,b,X+2.424*sx,f,cap)
    for(const s of sides){
      const x=X+s*24.084*sx
      ground.add(x-2.04*sx,b,x+2.04*sx,f,cap)
    }
    if(i%11===9)seal(X,deck,(landing+b)*.5,39.7,y-deck-.641,b-landing-.08)
  }
  for(const s of sides){
    const north=s<0,color=north?blue:red
    const x=X+s*9.722,y=topLevel,z=Z-1.946
    pair('north_house'+Number(north),x,y,z,81)
    sanctum(north,courses(x,y,z))
    seal(x,y+.365,z-1.849,12.423,16.579,7.774)
    const crest=(u,v,a,i)=>{
      const k=1+.033*cos(i*14.94+s*2.47)
      carving(north?'shell':'papalotl',x+u,y+17.602,z+v,a,.881,k*.838,.822,color,
        north?1.226:1.51,north?2.27:1.996,.485)
    }
    for(const t of sides){
      for(let i=-3;i<=3;i++)crest(i*1.779,4.912*t,t>0?0:PI,i+3*t)
      for(let i=-2;i<=2;i++)crest(6.189*t,i*1.779,t*PI*.5,i+7*t)
      fire(x+5.539*t,y,z+9.642,north,.812,t===s)
    }
    // Three sets of incense and offerings terminate each outer landing.
    const stone=north?0x567474:0xc77a41
    carving('head',X+20.019*s,deck,foot+.355,-s*.278,1.326,1.173,1.199,stone,2.32,1.749,3.42)
    fire(X+22.225*s,deck,foot-.197,north,1.077)
    fire(X+15.12*s,deck,foot+2.53,north,.869,s>0)
    for(let j=0;j<3;j++){
      const u=X+s*40.03,v=Z-19.16+j*19.69
      carving('head',u,deck,v,s*PI*.5,1.052,1.13,1.019,stone,2.327,1.748,3.33)
      for(const t of sides)fire(u,deck,v+t*2.761,north,.847,j===1&&t===s,s*PI*.5)
    }
    for(const i of [0,1]){
      const x=X+s*(11.117+i*20.88)
      carving('head',x,deck,343.529,PI,.929,1.07,.892,stone,2.311,1.754,3.38)
      fire(x+s*2.293,deck,343.519,north,.827,s===1-i*2,PI)
    }
    pair('coatl_hall'+Number(north),X+31.273*s,deck,410.335,67,0xfff1dd,.918,.966,.966)
    const q=(a,b,c,w,h,d)=>guard(X+s*31.273+a*.918,deck+b*.966,410.335+c*.966,w*.918,h*.966,d*.966)
    q(0,3.922,0,13.66,1.965,6.92)
    q(0,-.018,0,12.729,.611,5.634)
    q(0,.511,-2.057,12.127,3.637,1.343)
    q(0,.511,-.778,3.293,1.425,1.694)
    for(const t of sides){
      q(t*5.683,.56,-.105,1.066,3.563,4.413)
      q(t*2.1,.56,2.141,.887,3.56,.952)
      q(t*3.907,.56,0,1.922,1.234,1.67)
    }
    guide(X+s*31.273,deck+5.69,410.335,12.7,6.809)
    city.smoke.push([X+s*31.273,deck+1.805,409.828,.568])
    fire(X+s*38.98,deck,410.425,north,1.15)
  }
  carving('head',X,deck,foot+.99,0,1.837,1.515,1.641,0xc99a5d,2.326,1.736,3.36)
  // The low stair presents three broad entries with paved returns.
  for(const [offset,w]of [[0,37.754],[-30.981,13.16],[30.981,13.16]]){
    const n=9
    for(let i=0;i<n;i++){
      const y=(deck-base)*(i+1)/n,z=426.154-i*.335
      solid(X+offset,base,z,w,y,.348,0xd1c1a9,S.paving,'hewn',618)
      for(const s of sides){
        solid(X+offset+s*(w/2+.643),base,z,1.299,y+.282,.344,bone)
        solid(X+offset+s*(w/2+.643),base+y+.239,z,1.396,.196,.385,red)
      }
    }
  }
  city.towers.push([X,topLevel+19,Z])
  city.civic.push({x:X,z:383,w:86.9,d:80.87})
}

