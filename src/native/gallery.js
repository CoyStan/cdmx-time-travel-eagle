// These dimensions are also used by the artist's kit compiler. Metres,
// with the roof deck at y = 0 and +Z facing the open court. The perch
// and swept-wing contacts match even the rear and side return openings.
import {stores,storeParts} from './roof-stores.js'
import {galleries} from './gallery-plan.js'
const {cos,sin,abs}=Math
export const gallerySpans=[
  [4.41,2.86,3.08], [4.41,2.86,3.08], [4.41,2.86,3.08],
  [3.4,2.37,2.56], [3.4,2.37,2.56], [2.57,1.39,1.92], ...stores,
]
export function structure(style,block){
  if(style>=6)return storeParts(style,block)
  const left=style===0?-.283:style===1?.452:0
  if(style<3){
    const h=2.354,shift=style===2?-.425:.052
    // Closed wall, return or deep reveals on the shaded side.
    const back=style!==1
    const gap=back?.812:1.259
    for(const side of [-1,1]){
      let length=1.919-.5*gap+side*shift
      block('rear',side*(1.919-length*.5),-.034,-1.131,length,h+.036,.277)
      const w=style===2?.267:1.08+side*left
      block('jamb',side*(1.922-w*.5),-.028,1.011,w,h+.028,.233)
      if(style===1&&side===1){
        block('return',side*1.806,-.04,-.696,.232,2.398,.691)
        block('return',side*1.806,-.04,.731,.232,2.398,.456)
        block('sill',side*1.806,-.04,.081,.232,.984,.872)
        block('head',side*1.806,1.823,.081,.232,.531,.871)
      }else{
        block('return',side*1.806,-.031,-.038,.232,h+.035,1.892)
      }
    }
    block('sill',-shift,-.035,-1.132,gap+.019,1.087,.284)
    block('head',-shift,1.823,-1.132,gap+.019,.542,.284)
    if(style===2)block('pier',-.249,-.039,1.031,.241,h+.097,.263)
    block('top',0,2.226,-.014,4.231,.281,2.687)
    block('beam',0,2.096,1.129,3.627,.206,.264)
    if(style===2){
      block('cloth',-.944,1.355,1.168,1.282,.724,.118,'cloth')
      block('shelf',.72,.06,-.686,1.652,.361,.503,'goods')
    }else{
      const side=style===1?1:-1
      block('cloth',-left+side*.438,.412,1.168,.753,1.629,.128,'cloth')
      block('pot',-left+(style===1?-.608:.552),0,.733,.41,.473,.414,'goods')
      for(const a of [-1,1])block('lip',a*1.845,2.482,.022,.195,.279,2.401)
      block('lip',0,2.483,-1.08,3.509,.26,.214)
    }
  }else if(style<5){
    for(const x of [-1.418,1.418])for(const z of [-.937,.902])block('stem',x,-.013,z,.114,2.235,.119,'post')
    block('awning',0,1.949,0,3.295,.341,2.239,'shade')
    if(style===4)block('blind',-.47,.761,-.903,1.602,1.265,.132,'cloth')
  }else{
    for(const x of [-1.081,1.081])block('leg',x,-.014,-.024,.109,1.763,.112,'post')
    block('rail',0,1.626,-.024,2.361,.118,.127)
    block('warp',-.191,.281,-.024,1.342,1.398,.103,'cloth')
  }
}
// The roof additions have no effect on the order or seed of the underlying
// houses. The low free-flight grid and the high guided clearance use the
// same authored dimensions but different footprints under overhangs.
export function fitGalleries(ground){
  for(const [style,x,y,z,yaw,w,h,d] of galleries){
    const c=cos(yaw),s=sin(yaw)
    structure(style,(kind,u,b,v,W,H,D,part='wall')=>{
      const a=x+c*u*w+s*v*d,r=z-s*u*w+c*v*d
      ground.cover.block(a,y+b*h,r,W*w,H*h,D*d,yaw,part)
    })
    const [W,D,H]=gallerySpans[style]
    const a=.5*(abs(c)*W*w+abs(s)*D*d),b=.5*(abs(c)*D*d+abs(s)*W*w)
    ground.add(x-a,z-b,x+a,z+b,y+h*H,null,false)
  }
}
