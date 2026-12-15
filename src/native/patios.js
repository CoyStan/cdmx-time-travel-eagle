import {calli} from './calli.js'
import {surf as S} from './materials.js'
import {random} from './math.js'
import {SOLID,LIVE,DETAIL,EYE,MIRROR,NEAR} from './scene.js'

const {sin,cos,min,max,round,abs,PI}=Math
const right=PI/2
const walls=[0xf7f1dc,0xf5e6cc,0xc89066,0xfdf9e6,0xdba58b,0xf2e4d2,0xfdfbee,0xccc0ac,0xfae6cb,0xc37d5c]
const clay=[0xc59d77,0xaa8265,0xc79b72,0xe0c5ab,0xab9984,0xebd6b2,0xbf8966]
const roofs=[0xb6926c,0xe8c79f,0xcfad85,0xdcbf9c,0xc4ad94,0xb98c6e,0xe2ccab,0xe6d9c7]
const trim=[0xa43621,0xc15a44,0xa53325,0x842419,0xb14e33,0x285a67,0x196964,0x693d35,0xba7e36]
const cloth=[0xb05937,0xd49250,0xa93728,0xf3e5c9,0xe5c395,0x387373,0xfbdfb0,0x984435,0x886657,0x4e676c]
const maize=[0xbb8741,0xddb14a,0xe9c494,0xd37e39]
const reeds=[0xbb955f,0xe4b770,0xb78652,0xd9ad6c,0xc1a77b,0xd09452,0xd6b477]
const y=1.6

// Cadastral generator. A family plot consists of several rooms facing a
// compacted clay court, an entrance passage, working space and a perimeter.
// Each room shares its exterior wall with a lane, a canal or the next plot.
export function domestic({scene,city,ground,mass,tree,garden}){
  const {place,pack:{props:P}}=scene
  const rng=random(94655),R=(a,b)=>a+rng()*(b-a),pick=a=>a[rng()*a.length|0],chance=f=>rng()<f
  const facade=(name,x,yy,z,a,w=1,h=1,d=1,tint=0xffffff,far=150,mask=DETAIL)=>place(name,x,yy,z,a,w,h,d,tint,far,mask)
  const wall=(x,z,w,d,h,col,foot=y,far=1200)=>{
    mass(S.lime,col,x,foot,z,w,h,d,{far,ao:.52,shape:'hewn'})
    ground.add(x-w*.5,z-d*.5,x+w*.5,z+d*.5,foot+h)
  }
  const room=calli({scene,city,ground,mass})
  function compound(x,z,w,d,wealth,frontage=0){
    const elite=chance(wealth),pale=elite||chance(.37+wealth*.81)
    const straw=!elite&&chance(.869-wealth*.86)
    const style={elite,straw,paint:pick(pale?walls:clay),band:pick(trim),pale}
    const a=frontage||pick([1,-1,2,-2])
    const ns=abs(a)===1,sign=Math.sign(a)
    const W=ns?d:w,D=ns?w:d
    const angle=ns?sign*right:a>0?0:PI
    const sx=round(cos(angle)),sz=-round(sin(angle))
    const loc=(u,v)=>[x+u*sx-v*sz,z+u*sz+v*sx]
    const wing=(u,v,b,l,dir,large=false,street=false)=>{
      const [cx,cz]=loc(u,v)
      room(cx,cz,ns?l:b,ns?b:l,angle+dir,style,large,street)
    }
    const panel=(u,v,b,l,tall)=>{
      const [cx,cz]=loc(u,v)
      const color=chance(.76)?style.paint:pick(clay)
      wall(cx,cz,ns?l:b,ns?b:l,tall,color)
      if(chance(.73))mass(S.lime,chance(.25)?style.band:color,cx,y+tall-.06,cz,(ns?l:b)+.079,.163,(ns?b:l)+.079,{far:305,mask:DETAIL})
    }
    const left=R(.19,.281)*W, rear=R(.212,.346)*D
    const rightWidth=R(.207,.281)*W
    const lane=(elite?.57:.34),front=R(.166,.237)*D
    const height=R(1.32,2.407)+(elite?.46:0)
    const open=chance(.18)&&!frontage,occupied=chance(.68+wealth*.53)
    const frontRoom=front>3.29&&chance(frontage?.938:.33+wealth*.4)
    const frontDepth=frontRoom?front:0
    // Wrap around the court, changing the sequence in which wings abut.
    const length=D-rear-frontDepth-lane*.7
    const center=(rear-frontDepth)*.5
    wing(0,-D/2+rear/2,W-lane,rear,0,elite)
    if(left>2.99&&!open){
      wing(-W/2+left/2,center,left-lane*.46,length,right)
    }else panel(-W/2+.153,center,.31,length,height)
    if(occupied&&rightWidth>3.06){
      wing(W/2-rightWidth/2,center,rightWidth-lane*.46,length,-right)
    }else{
      panel(W/2-.145,center,.291,length,height)
      const [tx,tz]=loc(W/2-2.36,center)
      if(chance(.67))tree(tx,tz,R(4.4,9.8),chance(.42)?1:0)
      else facade(P.shed,tx,y,tz,angle-right,4.59,2.72,3.39,pick(cloth),279)
    }
    if(frontRoom){
      const side=chance(.5)?-1:1
      const length=W-R(2.3,3.7)
      wing(side*(W-length)*.5,D/2-front*.5,length-lane*.56,front-lane*.16,frontage||chance(.24)?0:PI,!!frontage,!!frontage)
    }else{
      const gate=R(-.155,.155)*W,space=R(1.77,3.08)
      for(const s of [-1,1]){
        const l=W/2-s*gate-space/2
        panel(gate+s*(space+l)*.5,D/2-.165,l,.326,height)
      }
      if(chance(.66)){
        const [gx,gz]=loc(gate,D/2-.165)
        mass(S.timber,0xccab83,gx,y+height-.077,gz,space+.8,.235,.567,{yaw:angle,far:295,mask:DETAIL})
      }
    }
    const [cx,cz]=loc((left-rightWidth)*.5,center)
    const width=W-left-rightWidth
    if(chance(.31))tree(cx+R(-.5,.5)*width*.42,cz,R(3.56,8.79),chance(.17)?1:0)
    if(chance(.71))facade(chance(.4)?P.jars:P.basket,cx,y+.02,cz,angle,1,1,1,pick(clay),112,LIVE)
    if(chance(.24))city.standing.push([cx+.94,y,cz+.96,angle+2.41,0])
    if(chance(.27)&&width>6&&length>6){
      const [px,pz]=loc(-W/2+left+1.2,center+length*.19)
      garden(px,pz,ns?length*.28:1.43,ns?1.43:length*.28,y)
    }
  }
  return {compound,room,wall}
}
