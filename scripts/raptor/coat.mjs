// Eighteen small vanes for the contours, throat, head and golden nape.
// A shaft branches into bundles of rising filaments with independently
// curling tips. These are neutral, multiplied by the local plumage dye.
import {createCanvas} from '@napi-rs/canvas'
import {random,smooth} from '../../src/native/math.js'
import {surf} from '../../src/native/materials.js'
import {field} from './remiges.mjs'
const {floor,abs,exp,sin,max,min,sqrt,PI}=Math
const bell=q=>exp(-q*q)
export function down(paint){
  const r=random(8012717),R=(x,y)=>x+(y-x)*r()
  const noise=field(r)
  const width=256,height=512,size=1536
  const atlas=createCanvas(size,size),pile=createCanvas(size,size)
  const pigment=atlas.getContext('2d'),relief=pile.getContext('2d')
  const image=pigment.createImageData(size,size),fibres=relief.createImageData(size,size)
  const col=image.data,b=fibres.data
  for(let i=0;i<18;i++){
    const x0=i%6*width,y0=floor(i/6)*height
    const long=i>=12,short=i<6
    const bend=R(-.136,.136)
    const heightBias=R(-.159,.167)
    const barbs=R(.87,1.13)*(short?.283:long?.614:.462)
    const pitch=R(.77,1.15),willow=R(-.079,.073)
    const curve=R(.069,.144),spine=R(.022,.047)
    const sign=r()<.5?-1:1,seed=R(21.7,917.)
    for(let iy=0;iy<height;iy++)for(let ix=0;ix<width;ix++){
      const at=4*(x0+ix+(y0+iy)*size)
      const v=(iy+.5)/height,t=(ix+.5)/width*2-1
      const u=t-bend*sin(v*PI)-.034*sin(7.81*v+seed)
      const x=abs(u),side=u<0?-1:1,tag=seed+47.7*side
      const run=1.+.103*side*sign
      const s=v-x*barbs*run*(.94+.23*x+.056*sin(5.*v+tag))
      // Adjacent groups break away at different inclinations. Compute
      // the barbs along the whole vane so a split follows their curve.
      const train=s+x*curve*noise(5.91*s+tag,1.67*x)
      const fork=train+.027*x*noise(17.42*train+tag,1.14*x)
      const station=fork+.007*x*noise(47.*fork+tag,2.61*x)
      const low=noise(12.31*train+tag,1.17*x)
      const lock=noise(28.34*fork+tag,1.497*x)
      const tuft=noise(pitch*76.41*station+tag,1.746*x)
      const needle=noise(pitch*191.*station+tag,1.023*x)
      const fibre=noise(441.17*station+tag,1.876*x)
      const next=noise(441.17*station+.924+tag,1.876*x)
      const sift=noise(261.*v+tag,38.4*x)
      const grain=noise(31.7*v+seed,3.1*t)
      const shade=noise(8.71*v+seed,6.21*t)
      const life=smooth(.017,.464,v+.184*shade)
      const aged=smooth(.391,.919,v+.123*tuft+.101*side)
      const localWidth=(short?.786:long?.771:.864)+willow+.161*side*heightBias
      // An individual hackle splits into several fine points before
      // it meets the broken edge. A long pale streak runs beside each
      // dark radial line, close to the rachis in the oldest tufts.
      const finger=noise(9.07*t+seed+v*1.33,5.136*v)
      const comb=noise(29.21*t+seed+v*3.111,8.17*v)
      const strandTip=.52*finger+.266*comb+.149*low+.065*tuft
      const taper=1.-v*(long?.386:.187)-(.191+.193*v)*v*v
      const groups=.11*low+.18*lock+.164*tuft+.117*needle+.137*fibre
      const fuzz=.857+.321*aged
      const margin=taper*localWidth+groups*fuzz*.928+.114*aged*strandTip
      const outline=1.-smooth(-.092,.073,x-margin)
      const worn=smooth(.477,.99,v+.483*x)
      const cleft=smooth(.397,.89,-.763*tuft-.24*needle-.29*lock-.207*fibre)*worn
      const part=smooth(.466,.841,-.761*lock-.432*low+.114*needle)*smooth(.218,.777,x)
      const finish=1.-smooth(.91,1.003,v+(long?.319:.251)*x-.176*groups-.063*low+.081*lock*x-.113*strandTip)
      const shaft=bell(u/(spine*(1.-.714*v)))
      const coverage=max(shaft*(1.-smooth(.931,.993,v)),outline*finish*(1.-max(part,cleft)))
      // Reduced albedo at the buried roots and paler, separated barb tips.
      const back=.071*grain+.084*shade+.063*low+.029*sift
      const hair=.149*fibre+.097*needle+.067*tuft+.074*lock
      const streak=bell((u-.059*low)/(.139+.083*life))
      const surface=(.531+.288*life+.071*aged+.043*streak)*(1.+hair+back)
      const burn=(.118*low+.132*lock+.104*needle+.16*tuft)*life
      const light=bell((u+.043*finger)/(.103+.121*(1.-v)))
      const core=(.071+.091*light)*aged
      const strength=surface*(.951+burn-.279*cleft-.262*part+core)+.153*shaft
      col[at]=255*strength*(1.+.027*lock)
      col[at+1]=255*strength*(.991+.011*low)
      col[at+2]=255*strength*(.966-.027*lock+.024*low)
      col[at+3]=255*coverage
      const channel=fibre-next
      const groove=.314*channel+.246*needle+.186*tuft+.119*lock
      b[at]=128+127*(side*(groove+.331*shaft)+.027*shade+.126*u)
      b[at+1]=128+127*(-.447*groove+.092*low+.041*grain-.117*aged)
      b[at+2]=255*(.627+.073*low+.057*needle-.137*shaft-.057*streak)
      b[at+3]=255*min(1,.237+.579*coverage+.197*shaft-.156*aged+.116*tuft)
    }
  }
  pigment.putImageData(image,0,0)
  relief.putImageData(fibres,0,0)
  paint(surf.down,{image:atlas,relief:pile},98)
}
