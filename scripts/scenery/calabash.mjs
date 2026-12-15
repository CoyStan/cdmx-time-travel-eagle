import {seedBed} from './seed-bed.mjs'
// Runners spreading over a terrace. The thickest stems cross the cap,
// root behind the masonry and branch below the lip. Leaf blades, living
// tips, buds, flowers and support stems share wind weights at their joints.
// Every level samples the same shoots to avoid plants changing position.
import {colors,tau,cross,sub,unit,scale,offset,lerp,mix} from './workshop.mjs'
import {role,surf as S} from '../../src/native/materials.js'
import {DETAIL} from '../../src/native/scene.js'
const {min,max,sqrt,sin,cos,PI,round,abs,pow}=Math
const sage=[0x406524,0x516e39,0x8ca14a,0x5f8245,0x6b7e39,0x3a6a29,0x88a535]
const lime=[0x9fad39,0x507b24,0x9dae41,0x62792e,0x7f9822,0x92a533,0x4f7225]
const nut=[0xaf6e1a,0xae8744,0x775329,0x88543c,0xa48937]
const stalk=[0x755326,0x997442,0x586225,0x6e8137,0x7d8743]
const flowers=[
  [0xffb531,0xffcc45,0xffdf27,0xed8a07],
  [0x9f3533,0xf05825,0xcb331b,0xfd8a30],
  [0xddd5ec,0x8480cf,0xd5bbdd,0x756ec8],
  [0xf9e5c1,0xf8efe7,0xfffcde,0xefdbba]
]
const Y=[0,1,0],Z=[0,0,1]
function blade(g,o,tip,breadth,fold,color,flex,shade,spin,style,lod){
 const along=unit(sub(tip,o))
 const chord=unit(cross(along,abs(along[1])>.943?Z:Y))
 const up=unit(cross(chord,along))
 const tilt=.496*sin(spin*4.07)
 const across=offset(scale(chord,cos(tilt)),up,sin(tilt))
 const top=unit(cross(across,along))
 const nx=lod===0?6:lod===1?2:1,ny=lod===0?11:lod===1?4:2
 g.sheet(nx,ny,(u,v)=>{
   const a=u*2.-1.,b=abs(a)
   if(lod===0)v=.5-.5*cos(PI*v)
   const bend=sin(PI*v)
   const heart=sin(PI*pow(v,.672))
   const width=style===1?max(0.,bend)**.614:max(0.,heart)**.523
   const lobeAngle=12.59*v+.413*sin(spin)+.454*a
   const finger=cos(lobeAngle)
   const scallop=style===0?.187*finger-.193*max(0.,-finger)**4.1:style===1?.067*finger:.031*finger
   const nick=scallop+.057*sin(41.*v+spin)+.032*cos(v*58.+sin(a+spin))
   // Retain the original contour at long range. Round off the upper
   // corners of the four-triangle remote blades instead of culling
   // neighbouring leaves and scaling their remaining silhouettes.
   const span=breadth*((lod===2?.196*(1.-v)+.029:.017)+width)*(.97+.076*cos(3.71*v+spin)+nick*b)
   const crease=1.-b
   const curl=sin(3.16*spin+v*4.7)*.092*b*b+.093*a*cos(9.17*v-spin)
   const lane=lerp(o,tip,v)
   // Broad leaves have basal lobes and a folded point curving down
   // from the petiole. Narrow runner leaves twist along the rear ribs.
   const lobe=style===1?.136:style===0?.411:.724
   const point=offset(lane,along,-lobe*span*b*max(0.,1.-v*2.17))
   const yaw=span*(.318*cos(4.23*v+spin)*a+.093*crease+.127*nick)
   const arch=fold*bend*(.717+.283*cos(spin))+span*(.11*b*b+.132*b*sin(13.16*v+spin))+.714*yaw+span*curl
   const q=offset(offset(point,across,a*span),top,arch)
   const light=shade*(.714+.433*sqrt(v)+.127*abs(a)+.082*sin(7.27*v+spin+a))
   return [q,[4+(sin(spin)<0.?u:1-u),v],light,color,flex+v*.144+.046*b*b*width,1]
 },S.plain,color)
}
function corolla(g,o,dir,radius,color,flex,phase,lod){
 const u=unit(cross(dir,Y)),v=unit(cross(u,dir))
 const offsetAxis=a=>offset(scale(u,cos(a)),v,sin(a))
 const ring=lod===0?24:lod===1?10:5
 const along=lod===0?7:lod===1?3:1
 g.sheet(ring,along,(k,h)=>{
   const a=phase+tau*k,r5=cos(a*5.)
   const width=.083+.471*h*h*h+.498*h*h+.052*h
   const t=radius*width*(1.+.096*r5*h+.043*sin(a*11.+phase)*h)
   const arm=offsetAxis(a)
   const p=offset(offset(o,arm,t),dir,radius*h*(1.366+.21*r5*h+.072*sin(13.*a)))
   const colour=h<.26?0xe49913:color
   return [p,[6+k,h],.793+.561*h+.123*r5,colour,flex+h*.039,1]
 },S.plain,color)
 if(lod===0){
   const bud=offset(o,dir,radius*1.077)
   g.tube([[...o,.002,.002,.7,flex],[...bud,radius*.124,radius*.153,1.44,flex+.039]],6,S.plain,0xffbe2a,{end:true})
 }
}
function coil(g,o,heading,flex,phase){
 const line=[]
 const tangent=unit(cross(heading,Z))
 for(let i=0;i<16;i++){
  const v=i/15,b=sin(.5*PI*v)
  const radius=.023*b*(1.-.337*v)
  const q=offset(offset(offset(o,heading,.124*v),tangent,radius*sin(phase+v*10.22)),Z,radius*cos(phase+v*10.22))
  line.push([...q,.0017-.001*v,.0017-.001*v,.88,flex+v*.085])
 }
 g.tube(line,3,S.plain,0xbdac54)
}
function runner(g,index,seed,lod,roots){
 const {r,pick,chance}=colors(seed)
 const style=index%3
 const stems=round(r(4,8)),hue=flowers[index%4]
 const greenery=style===0?lime:sage
 const branch=index===3||index===6?.659:index===1||index===5?.91:1.38
 const patches=style===0?.102:style===1?.234:.136
 const maxBreadth=style===0?.136:style===1?.054:.089
 const initial=r(-PI,PI)
 // Every branch leaves the same pocket of soil behind the parapet.
 for(let k=0;k<stems;k++){
  const hand=(k+.5)/stems-.5
  const span=r(1.13,1.897)
  const x0=hand*r(.424,.725)
  const x=hand*span
  const width=r(.028,.141),arc=r(.163,.41),bend=r(-.28,.28)
  const length=r(.314,1.348)*branch
  const turn=initial+k*2.399
  const height=r(.142,.319)
  const run=round(8+length*5.4)
  const points=[]
  const flex=t=>t<.31?.079*t:.027+.191*(t-.31)
  function survey(t){
   if(t<.37){
     const q=t/.37,p=sin(.5*PI*q)
     const u=mix(x0,x*.82,p*p)+q*.07*cos(turn+8.*q)
     const y=.014+.076*q+height*sin(q*PI)
     return [u,y,-.346+q*(.681+arc*.44)]
   }
   const a=(t-.37)/.63,w=sin(PI*a)
   const u=mix(x*.82,x,a)+a*a*bend+width*w*sin(turn+9.*a)+.07*(1-a)*cos(turn+8.)
   const y=.09-a*length
   const z=.335+arc*(.44+.153*w)+width*w*sin(.67*turn+a*7.46)-.126*a*a
   return [u,y,z]
  }
  const colour=pick(stalk)
  const girth=r(.0056,.013)
  const base=pick(greenery)
  for(let i=0;i<=run;i++){
   const t=i/run,p=survey(t),s=girth*(1.-.807*t)
   points.push([...p,s,s*.974,.77+.28*t,flex(t)])
  }
  // Interpolate the coarse trajectory rather than growing a succession
  // of straight rods. The petioles sample the same curve at every LOD.
  function push(t){
   const a=min(run-1e-8,t*run),k=Math.floor(a),u=a-k
   const p=points[max(k-1,0)],q=points[k],b=points[k+1],c=points[min(run,k+2)]
   const pos=[0,1,2].map(j=>q[j]+u*.5*(b[j]-p[j]+u*(2*p[j]-5*q[j]+4*b[j]-c[j]+u*(3*(q[j]-b[j])+c[j]-p[j]))))
   return pos
  }
  if(lod===0)roots.push({p:push(0),s:girth,color:colour,toward:push(.014)})
  if(lod<2){
   const count=run*(lod===0?4:2),line=[]
   for(let j=0;j<=count;j++){
     const t=j/count,s=girth*(1.-.807*t)*(1.+.073*sin(t*63.37))
     line.push([...push(t),s,s*.974,.77+.28*t,flex(t)])
   }
   g.tube(line,lod===0?6:3,S.plain,colour,{facets:.138,twist:1.536})
  }
  const density=round((.889+length)*r(9.71,15.731))
  for(let j=0;j<density;j++){
   const fraction=(j+r(.19,.84))/density
   const t=.102+.894*fraction
   const p=push(t)
   const phase=turn+j*2.399+r(-.346,.346)
   const drop=t>.37
   const rise=drop?r(-.541,.981):r(.31,1.471)
   const forward=r(-.618,1.137)
   const heading=unit([cos(phase),rise,forward*(drop?.547:1.)+.336*sin(phase)])
   const l=r(.071,.239)
   const petiole=offset(p,heading,l)
   const size=r(.559,1.15)*maxBreadth*(1.-.39*fraction**6)
   const down=drop?r(.097,.73):r(-.71,.41)
   const shape=unit([cos(phase+.238),-down,forward+.329])
   const f=flex(t),edge=f+l*.479
   const tip=offset(petiole,shape,size*r(1.591,2.436))
   const fold=r(.171,.537)*size
   const dead=chance(.043)
   const color=dead?pick(nut):chance(.711)?pick(greenery):base
   const daylight=(.823+.196*max(0.,heading[1]))*r(.689,1.297)
   const blossom=chance(patches)
   const flower=pick(hue),bloom=r(.019,.047),lean=unit([cos(phase+.31),r(-.323,.785),.81])
   const tendril=chance(.108)
   if(lod===0||lod===1&&l>.137){
    const v0=[...p,.00325,.00316,.641,f],v1=[...petiole,.00198,.00216,.816,edge]
    const line=[v0]
    if(!lod)for(const a of [.275,.56,.818]){
      const bend=sin(a*PI)*l
      const q=offset(lerp(p,petiole,a),[.118*sin(phase),.147*cos(phase*.771),.094*sin(.84*phase)],bend)
      const s=.00289-.00111*a
      line.push([...q,s,s,.733,mix(f,edge,a)])
    }
    line.push(v1)
    g.tube(line,lod===0?4:3,S.plain,colour)
   }
   if(lod===0&&tendril)coil(g,p,heading,f,phase)
   if(blossom)corolla(g,petiole,lean,bloom*(lod===2?1.156:1.),flower,edge,phase,lod)
   if(!blossom||size>.072)blade(g,petiole,tip,size*(lod===2?1.089:1.),fold,color,edge,daylight,phase,style,lod)
  }
 }
}
export function gardenKits(pack){
 for(let j=0;j<8;j++){
  const seed=814711+229117*j
  const roots=[]
  pack.kit('runner'+j,seed,(g,level)=>runner(g,j,seed,level,roots),{
    behavior:role.plant,mask:DETAIL,projected:true,first:6.28,second:32.68,far:129,medium:0,remote:0
  })
  pack.kit('seedBasket'+j,seed+971,(g,level)=>seedBed(g,level,roots,blade),{
    behavior:role.plant,mask:DETAIL,projected:true,first:4.63,second:23.56,far:84,medium:0,remote:0
  })
 }
}
