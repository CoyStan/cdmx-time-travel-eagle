// The gable returns of a court house used to be the two flat ends of
// one full-length mass. Split off the end of the backing wall itself.
// A screened aperture has full depth and is closed by an inset grille.
import {random} from './math.js'
import {surf as S} from './materials.js'
import {SOLID,LIVE,DETAIL} from './scene.js'
const {PI,min,max,abs,sin,cos}=Math
export function ends(env,wall){
  const {scene,plaster,loc,face,seed,y,street}=env
  const {u=0,v,width,depth,bottom,h,tint,band,upper=false,thatch}=wall
  const centre=loc(u,v+.5*depth)
  const near=abs(centre[0])<39&&centre[1]>118&&centre[1]<328
  const use=!!scene.pack.models.opening00&&width>3.207&&depth>1.63&&h>1.958
  const choose=side=>random((seed^(upper?380173:677929))+(side+2)*3313)
  const cut=[]
  for(const d of [-1,1]){
    const rng=choose(d)
    const r=(a,b)=>a+rng()*(b-a)
    const exterior=street||near
    const open=use&&rng()<(near?.98:upper?.214:street?.697:thatch?.265:.469)
    if(!open){cut.push(0);continue}
    const thick=min(width*.213,r(.547,.694))
    cut.push(thick-.066)
    const yaw=face+d*PI*.5
    const [x,z]=loc(u+d*(width-thick)*.5,v+.5*depth)
    const reach=r(upper?.597:.817,min(1.481,depth*.537))
    const high=min(h*.329,r(.476,near?1.024:.872))
    const sill=min(h-.363-high,max(.893,h*r(.342,.472)))
    const pitch=r(.307,3.446)
    const type=rng()<.362?0:1+(3*rng()|0)
    const code='opening'+type
    const chart=[reach,high,sill,pitch]
    const at=y+bottom,first=near?34:21,second=exterior?163:111
    const bay=(lod,lo,hi,mask)=>scene.place(code+lod,x,at,z,yaw,depth,h,thick,tint,hi,mask,lo,chart)
    const a=bay(0,0,first,LIVE)
    scene.commonBounds(a,bay(1,first,second,DETAIL))
    scene.commonBounds(a,scene.place('box',x,at,z,yaw,depth,h,thick,tint,1183,SOLID,second,
      [4.149,pitch,.794*pitch,.571],64+S.lime))
    if(!Number.isInteger(a))continue
    const [px,pz]=loc(u+d*width*.5,v+.5*depth)
    const style=rng()<(near?.89:exterior?.651:.417)?(rng()<.5?1:2):0
    const winding=style===1?.242:style===2?.305:.138
    const clear=abs(px+180)<4||abs(px-328.366)<4
    const protectedWall=clear&&pz>7&&pz<115
    const trimmed=protectedWall?0:style
    // Keep the supporting sill and grain of the lintel at the exact size
    // used by the compiler. The old blocking wall still covers the grille.
    if(!protectedWall){
      const box=(b,w,height,d)=>{
        env.cover.block(px+sin(yaw)*d*.449,at+b,pz+cos(yaw)*d*.449,w,height,d,yaw,'wall')
      }
      box(sill-.117,reach*1.31,.131,winding)
      box(sill+high-.013,reach*1.45,.174,trimmed===1?.224:.183)
    }
    ;(scene.endWindows??=[]).push([px,at+sill,pz,yaw,reach,high,trimmed,tint,band,depth,near])
  }
  // The original full-length plaster consumes one material sample.
  // Keep it that way across every added bay so neighbouring houses,
  // their props, and actors all retain their authored colours and poses.
  const length=width-cut[1]-cut[0]
  plaster(tint,u+(cut[0]-cut[1])*.5,bottom,v+.5*depth,length,h,depth,upper?1016:1218)
}
