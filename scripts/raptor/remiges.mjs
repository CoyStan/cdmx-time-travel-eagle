// Golden eagle. Four ages of each tract, dark distal flight feathers,
// sun-bleached upper coverts and the tawny nape. The feather atlas is
// generated, including the branching fibres, splits and their relief.
// Geometry supplies emargination, a changing chord and the larger bends.
import {random,smooth} from '../../src/native/math.js'
import {surf} from '../../src/native/materials.js'
import {createCanvas} from '@napi-rs/canvas'
const {sin,cos,abs,pow,max,min,floor,sqrt,exp,PI}=Math
const mix=(x,y,t)=>x+(y-x)*t
const bell=x=>exp(-x*x)
const rgb=x=>[x>>16,x>>8&255,x&255]
export function field(r){
  const table=Float32Array.from({length:65536},()=>r()*2.-1.)
  return (x,y)=>{
    const X=floor(x),Y=floor(y)
    let a=x-X,b=y-Y
    a*=a*(3-2*a);b*=b*(3-2*b)
    const l=X&255,h=(X+1)&255,c=(Y&255)*256,d=((Y+1)&255)*256
    return mix(mix(table[c+l],table[c+h],a),mix(table[d+l],table[d+h],a),b)
  }
}
// Proximal down, exposed trailing vane, exposed leading vane, dark
// terminal field, bleached edge. The flight tracts are cool in skylight.
// The ferruginous nape has a different pigment from the flight coverts.
const ranges=[
  [0xaba193,0x5c5147,0x3e3731,0x2b2522,0x706356],
  [0x998d7d,0x62564a,0x50463f,0x342e29,0x897865],
  [0xab9e8b,0x877a6b,0x645849,0x342d29,0x94806b],
  [0x574d42,0x372e27,0x302824,0x352c28,0x8d735b],
  [0x392e28,0x674e37,0x514336,0x503e30,0xb39066],
  [0x2c2621,0x41332b,0x352c25,0x372a22,0x775f48],
  [0x49372a,0xa66d3e,0x84502f,0x804d2b,0xe8bb79]
].map(q=>q.map(rgb))
const size=1536,w=size/8,h=size/4
export function remiges(paint){
  const img=createCanvas(size,size),relief=createCanvas(size,size)
  const sheet=img.getContext('2d'),traces=relief.getContext('2d')
  const col=sheet.createImageData(size,size),aux=traces.createImageData(size,size)
  const c=col.data,b=aux.data
  const rng=random(86285637),noise=field(rng),R=(a,z)=>mix(a,z,rng())
  for(let y=0;y<4;y++)for(let tile=0;tile<8;tile++){
    const seed=y*19+tile+15
    const flight=tile<=2,primary=tile===0,tail=tile===2,window=tile===4
    const [root,inner,leading,end,fringe]=ranges[tile]??ranges[0]
    const traces=tail?[.277,.49,.356,.432][y]:flight?[.329,.294,.473,.196][y]:window?.117:.062
    const frequency=tail?[6.89,7.197,6.84,6.61][y]:primary?R(5.6,7.6):R(5.11,7.4)
    const tone=(flight&&!tail?[.972,1.03,1.078,.947]:[.914,1.019,1.174,.972])[y]
    const width=tail?.169:primary?.218:flight?.181:R(.208,.338)
    const terminal=tail?[.687,.739,.612,.69][y]:flight?R(.603,.732):R(.58,.754)
    const soften=tail?.179:flight?R(.16,.247):.29
    const abrasion=primary?.139:flight?R(.24,.54):window?R(.369,.762):R(.127,.372)
    const erosion=flight?R(.006,.018):R(.012,.041)
    const down=R(.211,.349)
    const bias=R(-.043,.04)
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const k=4*((j+y*h)*size+i+tile*w)
      if(tile===7){
        c.fill(255,k,k+4)
        b[k]=b[k+1]=128;b[k+2]=204;b[k+3]=255
        continue
      }
      // The broad markings travel across the entire feather, laid down
      // over successive periods of growth. The fine barbs grow outwards
      // from separate sockets on either side. Do not correlate the two.
      const v=(j+.5)/h,u=(i+.5)/w*2-1,a=abs(u)
      const sign=u<0?-1:1,germ=seed+sign*53.61
      const tip=sqrt(max(.001,1-v**(primary?6.7:flight?13:6.6)))
      const tapered=primary?1-.413*smooth(.49,.696,v):1
      const wSide=tail?1:sign<0?1.147:.773
      const x=a*(.037+.963*tip)*wSide*tapered
      const arc=(.834+.184*x+.054*sin(7*v+germ))*(.866+.18*v)
      const station=v-width*x*arc
      const fork=station+.0112*x*noise(8.78*station+germ,1.51*x)
      const barbLine=fork+.0029*x*noise(32.74*fork+germ,x*2.41)
      const barb=noise(barbLine*321.32+germ,x*.729)
      const ridge=noise(barbLine*321.32+germ+.895,x*.729)
      const split=noise(barbLine*167.7+germ,x*1.497)
      const clump=noise(barbLine*86.37+germ,x*2.14)
      const lift=noise(35.*fork+germ,x*1.727)
      const stalk=noise(germ+11.*x,8.81*v+u)
      const salt=noise(v*242.7+seed,u*56.)
      const fleck=noise(v*47.8+seed,u*13.52)
      const cloud=noise(v*15.41+seed,4.62*u)
      const stain=noise(v*4.21+.18*cloud,seed+1.72*u)
      const pigment=.286*cloud+.194*fleck+.121*stalk+.193*stain+.078*salt+.128*clump
      const eroded=.38*lift+.26*clump+.19*split+.17*barb
      const age=smooth(.31,.94,v+.147*a)
      const exposed=v+.084*pigment+.064*stain+.041*cloud+.021*eroded
      const onset=smooth(down*.51,down+.093,exposed)
      const wash=flight&&!tail
      const across=wash?smooth(.447+.321*(terminal-.643),.938+.264*(terminal-.643),exposed+.029*a):
        smooth(terminal,terminal+soften,exposed+.049*a)
      const lead=smooth(-.161,.423,u+.23*stain+.114*eroded)
      // Dark growth bands continue across the shaft. The angle of
      // each margin follows the oblique barbs where pigment enters
      // their cortex. Adjacent seasons differ in width and wear.
      const pigmentBarb=noise(23.11*fork+germ,2.73*x)
      const season=noise(5.217*v+seed*1.67,u*2.117+stain*.611)
      const breath=noise(v*11.77+seed,17.26*u+station*3.21)
      const fieldMark=smooth(.0,.72,.461*season+.233*cloud+.482*pigmentBarb+.224*lift)
      const wave=frequency*(v+.056*pigment+.031*stain+.013*eroded)+bias*u+.091*a
      const mark=smooth(-.344,.734,sin(PI*2*wave))*(1.-(tail?.73:.688)*across)
      const dark=mark*traces*(wash?.864:1.)*smooth(-.686,.47,.357+stain+.45*cloud+.174*eroded)
      const pearl=tail?smooth(.197,.78,pigment+.431*stain+.286*eroded)*smooth(.331,.663,v)*(1.-.77*across):0
      // Wear is irregular, often confined to the more exposed outer web.
      // The longest vanes have a thin rim, a few coverts have broader
      // blond centres which show when the feathers lift apart.
      const tipWear=v+.019*eroded+.018*pigment
      const last=smooth(.988-erosion,1.-.17*erosion,tipWear)
      const wornSide=smooth(.841,1.,a+.098*eroded+.102*pigment)*age
      const narrow=bell((.932+.028*cloud-tipWear)/.042)
      const bleach=smooth(-.419,.427,.131+stain+.3*eroded+.291*cloud+sign*.241)
      const buff=window||tile===6?smooth(.19,.54,pigment+.117*lift+.19*bleach)*age:.0
      const raw=.343*wornSide+.782*last+.167*narrow*(y===1?1:.3)
      const fray=min(1,abrasion*raw*(.38+bleach)+.21*buff+(tail?.105*last*(1.+eroded):0))
      const apex=bell((u+.13*stain)/.256)
      const centre=apex*smooth(.291,.966,v+.086*eroded)
      const sheen=1.+((flight?.065:.132)*centre-.067*lead)
      const cortex=(flight?.025:.047)*(.078+.922*(1.-v**1.421))/max(.279,tip)
      const q=(u+.0011*barb)/cortex
      const shaft=bell(q),hollow=bell((q-1.23)*1.377)
      const seam=1.-smooth(.927,.976,a+.237*clump-.08*lift)
      const open=smooth(.712,.934,-split+.171*clump)*smooth(.214,.74,a)
      // Ambering of the web follows the shaft and the free ends of
      // the barbs. Keep a narrow tip line rather than a pale outline.
      const keelStreak=bell((u+.091*season)/(.083+.19*(1-v)+.037*lift))
      const silver=keelStreak*age*(.419+.73*fieldMark)
      const mantle=tile===3||tile===5
      const broken=age*smooth(.21,.87,v+.12*season)*(.24*season+.33*pigmentBarb+.196*lift+.191*cloud+.063*breath)
      const soot=mantle?bell((station-.554-.112*stain)/.121)*age:0
      const paleNeck=smooth(.63,.97,v)*(.169+.786*fieldMark)*bell((u-.07*cloud)/.72)
      const light=1.+broken*(flight?.273:.437)+(flight?.163:.413)*silver-.149*soot
      const gain=tone*sheen*(1.-.071*(1-seam))*(1.-.372*open)*light
      const lines=.143*barb+.079*split+.073*clump+.053*lift
      const dyes=1.+(.21*cloud+.284*fleck+.109*stain+.079*salt+.21*stalk)*(flight?.169:.233)
      const hue=.041*stain+.023*eroded+.027*stalk
      for(let n=0;n<3;n++){
        let x=mix(root[n],mix(inner[n],leading[n],lead),onset)
        x=mix(x,end[n],across)*(1.-dark)
        x=mix(x,[162,152,131][n],.424*pearl)
        x=mix(x,fringe[n],min(1,fray+(flight?.031:window?.211:.119)*paleNeck))
        x*=gain*(1.+lines)*dyes*(n===0?1.+hue:n===2?1.-hue:1.)
        const pale=smooth(1.,.397,v)
        const spool=(flight?[151,138,112]:[181,157,126])[n]*(.592+.408*pale)
        c[k+n]=mix(x,spool,shaft*(.283+.329*pale))*(1.-.116*hollow)
      }
      const side=1.-smooth(.953,1.036,a-.062*eroded-.046*barb-.038*split)
      const edge=1.-smooth(.985,1.031,v-.009*eroded-.009*barb-.012*clump)
      const gap=smooth(.786,.943,-split+.274*clump-.131*lift)*smooth(.521,.911,a)
      const tear=smooth(.708,.964,-clump+.211*split)*smooth(.729,.937,a)
      const fringeZone=smooth(.319,.943,a)*smooth(.168,.67,v)
      const forked=smooth(.497,.81,-.634*clump-.437*split-.27*lift+.23*barb)*fringeZone
      const dryTips=smooth(.873,.987,v+.139*a*a-.093*eroded)
      const ragged=smooth(.129,.451,.29*clump+.49*barb+.23*lift-.18*split+.24*pigmentBarb)
      const notch=(1.-smooth(.001,.023,abs(station-.788-.041*sin(seed))))*fringeZone
      const trim=flight?.293:1.
      const fringeAlpha=max(max(gap,tear),min(.994,trim*(.819*forked+dryTips*.833*ragged+.819*notch)))
      c[k+3]=255*side*edge*(1.-fringeAlpha)
      const channel=barb-ridge
      const keel=.561*(bell((q-.531)*1.336)-bell((q+.531)*1.336))
      const slope=.257*channel+.164*split+.117*clump+.091*lift+.082*pigmentBarb
      b[k]=128+127*(keel+.861*slope*sign+.052*stalk+.047*fleck)
      b[k+1]=128+127*(-.523*slope+.04*cloud-.069*salt)
      b[k+2]=255*((flight?.479:.556)+.103*lift+.061*fleck-.098*shaft+.137*fray+.081*stain-.074*fieldMark)
      b[k+3]=255*min(1,(flight?.931:.829)-.42*fray-.162*wornSide-.146*last+.213*dark+.039*clump+.046*barb+shaft*.57)
    }
  }
  sheet.putImageData(col,0,0);traces.putImageData(aux,0,0)
  paint(surf.plumage,{image:img,relief},98)
}
