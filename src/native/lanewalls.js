import {ends} from './side-window.js'
// The lane-facing wall of a patio house. The volume of the room stops
// behind the pierced bay. This lets the returns, shutter and timber grille
// occlude one another as the pilot looks back along a street.
import {random} from './math.js'
import {SOLID,DETAIL,LIVE} from './scene.js'
import {surf as S} from './materials.js'
const {PI,min,max,floor,abs}=Math
const woods=[0xb89571,0x816242,0x916844,0x775742,0xab824e,0x704832]
const stones=[0xaf9b88,0x81796b,0xbbae97,0x806454,0x967665]
export function laneWall(env,plan){
  const {scene,plaster,loc,face,seed,y,street}=env
  const {u=0,v,width,depth,bottom,h,tint,band,upper=false,thatch}=plan
  const rng=random(seed^(upper?439593:7841451))
  const r=(a=0,b=1)=>a+(b-a)*rng(),pick=a=>a[floor(a.length*rng())]
  const can=!!scene.pack.models.opening00&&h>2.06&&width>3.616&&depth>1.228
  const vent=can&&(width>12.2||r()<(upper?.933:street?.693:thatch?.46:.56))
  const thick=vent?r(.497,.664):0
  const skip=vent?thick-.076:0
  ends(env,{...plan,v:v+skip,depth:depth-skip})
  if(!vent)return
  const yaw=face+PI
  const left=u-width*.5,right=u+width*.5
  const num=width<6.87?1:min(3,max(1,floor(width/r(4.618,8.13))))
  const bays=[]
  for(let i=0;i<num;i++){
    const span=width/num
    bays.push(left+(i+r(.246,.754))*span)
  }
  // A narrow lintel stands slightly proud of the face. One texture
  // phase per length of wood keeps the grain continuous across its end.
  function beam(mat,lime,x,b,z,w,h,d,ao=.67,far=81){
    const [xx,zz]=loc(x,z)
    const roll=[mat===S.timber?2.366:3.116,r(.3,2.61),r(.247,2.64),ao]
    scene.place('hewn',xx,y+b,zz,yaw,w,h,d,lime,far,DETAIL,0,roll,128+mat)
  }
  const tall=h>3.41
  const rise=upper?r(.852,1.242):tall?h-r(1.358,1.945):r(1.24,1.632)
  const scale=upper||tall?r(1.114,1.619):thatch?r(.67,.954):r(.763,1.147)
  const order=pick([0,0,1,2,3])
  const openings=[]
  for(const [i,x] of bays.entries()){
    const lo=i===0?left:(x+bays[i-1])*.5
    const hi=i===num-1?right:(x+bays[i+1])*.5
    const span=hi-lo
    const a=(lo+hi)*.5
    const offset=2*(x-a)
    const panel=span-abs(offset)
    const w=min(panel-.411,r(.714,1.044)*scale)
    const high=min(.371*h,r(.478,.743)*scale)
    const sill=min(h-high-.465,rise+r(-.063,.056))
    const [px,pz]=loc(x,v+thick*.5)
    const type=r()<.73?order:pick([0,1,2,3])
    const opening=[w,high,sill,r(.13,3.665)]
    const open=(lod,near,far,mask)=>scene.place('opening'+type+lod,px,y+bottom,pz,yaw,panel,h,thick,tint,far,mask,near,opening)
    const start=open(0,0,25,LIVE)
    scene.commonBounds(start,open(1,25,119,DETAIL))
    const material=[4.16,opening[3],.794*opening[3],.568]
    scene.commonBounds(start,scene.place('box',px,y+bottom,pz,yaw,panel,h,thick,tint,1021,SOLID,119,material,64+S.lime))
    // The panel mesh is centered on the opening. Continue its plain wall
    // to the nearest corner or the neighbour's section.
    if(abs(offset)>.031){
      const [bx,bz]=loc(offset>0?lo+offset*.5:hi+offset*.5,v+thick*.5+.006)
      const reach=abs(offset)+.046
      const k=scene.place('moulded',bx,y+bottom,bz,yaw,reach,h,thick,tint,55,LIVE,0,material,128+S.lime)
      scene.commonBounds(k,scene.place('box',bx,y+bottom,bz,yaw,reach,h,thick,tint,1021,SOLID,55,material,64+S.lime))
    }
    const head=bottom+sill+high
    const fitting=scene.pack.models.yard_vent0&&r()<(upper?.653:tall?.731:.293)
    if(!fitting&&w>.523){
      const [x0,z0]=loc(x,v+.029)
      openings.push([x0,y+head-high*.287,z0,Math.sin(yaw),Math.cos(yaw),high])
    }
    if(fitting||r()<.816)beam(S.timber,pick(woods),x,head-.019,v-.047,w+r(.217,.544),r(.107,.17),.181,.683,113)
    if(fitting){
      const [vx,vz]=loc(x,v-.061)
      const size=w+.313,style=pick([0,0,0,1,1,2,2])
      const tall=r(.829,1.096),reach=r(.767,.987)
      const hue=pick([0xf3c17c,0xffedd0,0xa94934,0x447e7a,0xe1c29a])
      const name='yard_vent'+style
      const add=(s,near,far,mask)=>scene.place(name+s,vx,y+head+.093,vz,yaw,size,tall,reach,hue,far,mask,near)
      const k=add('',0,19,LIVE)
      scene.commonBounds(k,add('L',19,85,DETAIL))
      const proj=(style===0?.339:style===1?.244:.287)*reach
      const down=[.415,.563,.731][style]*tall
      const [cx,cz]=loc(x,v-proj*.5-.041)
      env.cover.block(cx,y+head+.094-down,cz,size,down,proj+.03,yaw,style===1?'cloth':'shade')
    }
    if(r()<.591)beam(S.basalt,pick(stones),x,bottom+sill-.115,v-.063,w+.221,.118,.216)
    if(r()<.322){
      const length=w+r(.169,.361)
      for(const side of [-1,1]){
        beam(S.lime,band,x+side*.5*length,bottom+sill-.063,v-.027,r(.091,.167),high+.112,.071,.759,92)
      }
    }
  }
  return openings
}
