// Original flight mesh, authored at millimetre scale. Sections and
// attachment stations are in the rest pose. X runs to the bird's right,
// Z downstream. The gameplay rig, collision supports and wake probes all
// derive their positions from this same two-influence mesh.
import * as T from 'three'
import {cervical,collar,upturn} from './neck.mjs'
import {random,linear,smooth as ramp} from '../../src/native/math.js'
import {surf} from '../../src/native/materials.js'
const {sin,cos,sqrt,hypot,pow,floor,PI,abs,max,min,exp}=Math
const clamp=(q,l=0,h=1)=>max(l,min(h,q))
const mix=(a,b,t)=>a+(b-a)*t
const bell=x=>exp(-x*x)
const dye=(x,s=1)=>linear(x).map(c=>s*c)
function section(profile,x){
  let i=1
  while(i<profile.length-1&&x>profile[i][0])i++
  const a=profile[i-1],b=profile[i],c=profile[max(0,i-2)],d=profile[min(i+1,profile.length-1)]
  const delta=b[0]-a[0],t=clamp((x-a[0])/delta)
  return a.slice(1).map((v,k)=>{
    const j=k+1
    return mix(v,b[j],t*t*(3-2*t))+t*(1-t)*delta*((1-t)*(b[j]-c[j])/(b[0]-c[0])-t*(d[j]-v)/(d[0]-a[0]))
  })
}
function clothTone(x){
  return typeof x==='number'?[x,x,x]:x
}
// A sheet has one material, one texture island and, optionally, one
// compliant fibre cluster. The +U axis goes across the shaft and +V to
// the tip. Keep the nonlinear parameter at every vertex for deformation.
class Feathers{
  shafts=[];grids=[];xyz=[];tint=[];uv=[];tri=[];joints=[];weights=[];layer=[];patch=[];influence=[]
  webs=[];clefts={}
  constructor(seed,springs,structural=false){
    this.r=random(seed);this.springs=springs;this.structural=structural
    this.R=(a,b)=>mix(a,b,this.r())
  }
  grid(nx,ny,tile,fn,{invert=false,variant=floor(this.r()*4),spring=0,signed=0,soft=false,skinUV,
    growth=0,splay=0,cleft}={}){
    if(cleft)this.clefts[this.grids.length/2]=[cleft.row,cleft.side*cleft.start]
    this.grids.push(invert?-nx:nx,ny)
    const row=nx+1
    const id=spring?this.springs.length+1:0
    const sample=this.xyz.length
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const u=i/nx,v=j/ny
      const [x,y,z,c,joint=[0,0,0],s=v,flex=s,spine]=fn(u*2-1,v,i,j)
      if(!(s>=0&&s<=1))throw Error('Feather chord exceeded the web at '+s)
      const n=this.xyz.length/3
      const skin=typeof joint==='number'?[joint,joint,0]:joint
      this.xyz.push(.001*x,.001*y,.001*z)
      this.tint.push(...clothTone(c))
      this.joints.push(skin[0],skin[1],0,0);this.weights.push(1-skin[2],skin[2],0,0)
      this.layer.push(spine?surf.rachis:skinUV?surf.covert:soft?surf.down:surf.plumage)
      // The axis of a hollow tube is common to its entire ring. Once
      // the tube is subpixel, the mipped web carries its highlight.
      if(spine)this.uv.push(.001*spine[0],1.-.001*spine[1])
      else if(skinUV){
        const [s,t]=skinUV(u,v)
        this.uv.push(s,1.-t)
      }
      else if(soft)this.uv.push((tile+.018+.964*u)/6,1-(variant%3+.011+.978*s)/3)
      else if(tile===7)this.uv.push(.938,.876)
      else{
        // Growth marks follow each shaft. Neighbours from different
        // seasons have slightly different band intervals and skew.
        const age=s+(growth+splay*(u-.5))*4*s*(1.-s)
        this.uv.push((tile+.016+.968*u)/8,1-(variant+.009+.982*age)/4)
      }
      if(spine){
        const z=1+Math.round((spine[2]+320)*29)
        if(z<1||z>32767||spine[3]>3.5)throw Error('Shaft exceeds its bind range')
        this.patch.push(-z)
        this.influence.push(spine[3]/3.5)
      }else{
        this.patch.push(id)
        this.influence.push(id?clamp(flex):0)
      }
      if(i&&j){
        if(cleft&&j===cleft.row+1&&(cleft.side>0?i>nx/2+cleft.start:i<=nx/2-cleft.start))continue
        const a=n-1-row,b=n-row,d=n-1
        if(invert)this.tri.push(a,n,b,a,d,n)
        else this.tri.push(a,b,n,a,n,d)
      }
    }
    if(id){
      const at=(j,i)=>this.xyz.slice(sample+3*(j*row+i),sample+3*(j*row+i)+3)
      const root=at(0,nx>>1),tip=at(ny,nx>>1)
      const axis=new T.Vector3(...tip).sub(new T.Vector3(...root))
      const j=ny>>1
      const up=new T.Vector3(...at(j,nx)).sub(new T.Vector3(...at(j,0))).cross(axis).normalize()
      if(invert)up.negate()
      const size=axis.length()
      this.springs.push([...root,size,...axis.normalize().toArray(),signed,...up.toArray(),spring].map(y=>Math.round(y*1e5)/1e5))
    }
  }
  web(section,flexibility,anchored=false){
    // The centre line, tip and shaft share the same gameplay socket as
    // before. The narrow leading web and broader trailing web give by
    // different amounts. Measure across the *actual* cambered surface
    // so the bend vanishes as the two edges converge on the centre.
    const m=abs(this.grids.at(-2)),n=this.grids.at(-1)
    const at=this.xyz.length/3-(m+1)*(n+1)
    if(m%2||n<12)throw Error('A web requires a central shaft')
    this.webs.push({at,m,n,section,flexibility,anchored,barbs:[]})
  }
  bindEdges({at,m,n,section,flexibility,anchored,barbs}){
    const point=(x,y)=>new T.Vector3().fromArray(this.xyz,3*(at+(m+1)*y+x))
    const centre=m/2
    const station=Math.round(n*.521)
    const root=point(centre,station)
    const axis=point(centre,station+2).sub(point(centre,station-2)).normalize()
    const corner=4*(at+(m+1)*station+centre)
    const sensor=this.joints[corner+Number(this.weights[corner+1]>.5)]+(section===7?1:58)
    for(const side of [-1,1]){
      const edge=point(centre+side*centre,station).sub(root)
      const span=edge.length()
      const normal=new T.Vector3().crossVectors(axis,edge).normalize()
      if(normal.y<0)normal.negate()
      const id=this.springs.length+1
      const spring=flexibility*(section===7?(side>0?.619:.987):.84)
      this.springs.push([...root.toArray(),span,...edge.normalize().toArray(),side*section,
        ...normal.toArray(),spring,sensor].map(x=>Math.round(x*1e5)/1e5))
      for(let j=0;j<=n;j++){
        const t=distribution(j/n)
        const free=ramp(.29,.737,t)*(anchored?1.-ramp(.864,.911,t):1.)
        if(free<.001)continue
        const origin=point(centre,j)
        for(let d=1;d<=centre;d++){
          const i=centre+d*side
          const index=at+j*(m+1)+i
          const w=point(i,j).distanceTo(origin)/span
          this.patch[index]=id
          this.influence[index]=clamp(w*sqrt(free))
        }
      }
      // An unlocked group of barbs still bends with the adjoining
      // portion of this web. Interpolate the two parent weights.
      for(const [index,face,row,d] of barbs){
        if(side!==face)continue
        const x=centre+side*centre*clamp(d)
        const k=at+row*(m+1)+floor(x)
        const w=mix(this.influence[k],this.influence[k+1],x-floor(x))
        if(w>0){this.patch[index]=id;this.influence[index]=w}
      }
    }
  }
  bake(){
    // Append these nodes after the smaller feathers. Their identifiers
    // seed pressure variations and should not change with web detail.
    for(const edge of this.webs)this.bindEdges(edge)
    const g=new T.BufferGeometry()
    const attr=(name,f,n)=>g.setAttribute(name,new T.Float32BufferAttribute(f,n))
    attr('position',this.xyz,3);attr('uv',this.uv,2)
    attr('color',this.tint,3);attr('layer',this.layer,1)
    attr('skinIndex',this.joints,4);attr('skinWeight',this.weights,4)
    attr('dye',this.influence,1);attr('cluster',this.patch,1)
    g.setIndex(this.tri)
    g.computeVertexNormals()
    g.userData.grids=this.grids
    if(Object.keys(this.clefts).length)g.userData.clefts=this.clefts
    g.userData.shafts=this.shafts
    return g
  }
}
// Lateral station, leading edge, trailing edge, thickness above spar,
// and depth below. The hand comes forward at the wrist, the arm
// camber peaks nearer the leading edge and the elbow trails the body.
const cross=[
  [0,-191,203,72,66],[97,-174,271,68,56],[203,-144,326,63,48],
  [348,-134,347,56,41],[482,-171,331,48,36],[625,-243,282,41,34],
  [703,-258,268,38,31],[764,-253,275,34,27],[851,-225,307,25,17],
  [931,-207,334,17,11],[1076,-159,349,12,8],[1300,-156,192,4,4]
]
function airfoil(x,z,ventral=false){
  const [front,rear,upper,lower]=section(cross,x)
  const t=clamp((z-front)/(rear-front))
  const arch=sin(PI*pow(t,.618))
  const y=ventral?-lower*arch*(.974-.498*t):upper*arch
  return y-22*t*t+(1-t)*(4+7*bell((x-701)/165))
}
function bind(x,side){
  const base=side===1?25:0
  const along=clamp((x-58)/77,0,16.999)
  const j=floor(along)
  return [base+j,base+j+1,along-j]
}
// Ten hand feathers. The long outer six form separate slots. Widths are
// asymmetric about the shaft. Narrow the leading web and then the inner
// web out near the end, leaving a long, flexible finger. The first
// feather (outermost, P10) is shorter and canted forward.
const hand=[
  //  base X/Z, distal X/Z, width, upturn, arc, slot depth, root roll
  [814,-202,1112,-178, 68,56,19,.292,.178],
  [810,-177,1241,-106, 96,58,27,.393,.146],
  [792,-158,1315,  -2,111,51,36,.457,.119],
  [771,-133,1327, 110,117,42,38,.492,.087],
  [741,-108,1289, 222,119,29,35,.534,.076],
  [719, -89,1206, 309,123,15,31,.574,.069],
  [699, -71,1106, 353,131, 8,29,.717,.057],
  [685, -50,1006, 348,136, 3,24,.992,.048],
  [671, -33, 922, 315,133, 1,21,1.13,.043],
  [652, -12, 838, 290,123, 0,17,1.16,.044]
]
function elliptic(v,power){
  return sqrt(max(.000069,1-v**power))
}
function distribution(v){
  // Concentrate edges at the end cap. At the tip, one uninterrupted
  // radius replaces the polygonal facets of the usual rectangular grid.
  return 1-(1-v)**1.617
}

// A few losses of interlock extend deep enough to separate a fan of
// barbs. Lay two rows on the same barb line up to the fork. The outer
// web divides there and opens into two curled, independently lit lips.
// The short central strip remains intact around the shaft.
function slit(rows,where,side,skew,gap,depth=4,lock=false){
  const row=Math.floor(rows*(1.-(1.-where)**(1/1.617)))
  const a=distribution(row/rows),b=distribution((row+1)/rows)
  const middle=.5*(a+b),delta=.5*(b-a)
  return {row,side,start:depth,profile(u,t){
    const s=u*side
    const d=t-middle
    if(s<=0||abs(d)>.267)return [t,0,1]
    const join=ramp(0,depth/8,s)
    const open=ramp(depth/8,1.,s)
    const lip=clamp(d/delta,-1.,1.)
    const notch=1.-ramp(delta+.00001,.063,abs(d))
    // Ease back to the undamaged curve by the water probe or tip.
    // Bounding the shift against the remaining length prevents the
    // final couple of rows curling back across one another.
    const stop=lock?.906:1.
    const pressure=ramp(a-.223,a,t)*(1.-ramp(b,stop,t))
    const slant=min(skew,.528*(stop-b))*s
    const position=t+pressure*(slant-delta*lip*join*notch*(1.-gap*open))
    const displacement=lip*open*notch*pressure
    return [position,displacement*1.771,1.+displacement*.178]
  }}
}

function looseBarbs(out,panel,cut,seed){
  const {barbs,n}=out.webs.at(-1)
  const rand=random(seed)
  const S=(a,b)=>mix(a,b,rand())
  const side=cut.side
  for(let i=0;i<19;i++){
    const top=i%2
    const row=cut.row+top
    const root=S(cut.start/8,.924)
    const reach=min(S(.156,.48),1.104-root)
    const width=S(.112,.517)
    const height=S(-1.57,1.46)
    const drag=S(.07,.317)
    const bend=S(-.281,.437)
    const hue=dye(i%7?0x423a30:0x817366,S(.517,1.284))
    const phase=S(-PI,PI)
    out.grid(1,5,7,(u,t)=>{
      const d=root+t*reach
      const source=panel(side*d,row/n)
      const dest=panel(side*d,(cut.row+1-top)/n)
      const a=source.slice(0,3),b=dest.slice(0,3)
      const span=hypot(...a.map((v,j)=>v-b[j]))
      const across=.031+drag*t**1.41+.061*sin(t*PI+phase)*t
      const thickness=u*width*(1.-.98*t*t)
      const weight=across+thickness/max(1.,span)
      const pos=a.map((v,j)=>mix(v,b[j],weight))
      pos[1]+=height*t*t+bend*sin(t*PI)
      barbs.push([out.xyz.length/3,side,row,d])
      return [...pos,hue,source[4],t]
    },{variant:0,skinUV:(u,v)=>[u,v]})
  }
}

function flightFeathers(out,side){
  const {R,r}=out
  const invert=side>0
  const dress=!out.structural
  const wear=random(side>0?11813433:78255813)
  const W=(a,b)=>mix(a,b,wear())
  function quill(i,rootX,rootZ,tipX,tipZ,width,curl,sag,slot,pitch){
    const primary=i>=0,index=primary?i:-i-1
    const len=hypot(tipX-rootX,tipZ-rootZ)
    const dx=(tipX-rootX)/len,dz=(tipZ-rootZ)/len
    const phase=R(-PI,PI),kink=R(-3.79,3.14),mature=R(.73,1.1)
    const fade=primary?ramp(5.,8.94,i):1.-ramp(10,16,index)
    const edge=primary?R(.948,1.07):R(.841,1.085)
    const tone=primary?mix(.481,.84,fade)*R(.74,1.238):mix(.58,1.129,r())*(index===4?1.25:1)
    const under=R(.7,1.)
    const inverse=(i===2||index===4)?1.:0.
    const roll=pitch+R(-.011,.009)
    // Four spar stations beyond all coverts are free once the primaries
    // have their own sockets. Use them for P3, P2, P1 and the first
    // secondary. Keep the gameplay probe order P10..P4 at joints 18..24.
    const digit=i>=-1
    const base=side===1?25:0
    const index0=Math.round((rootX-58)/77)+base
    const index1=(i<0?14:i<7?18+i:24-i)+base
    // The load-bearing shaft stays in its socket. Full-length vanes
    // ride higher on the exposed web. The softer inner ones can be
    // shortened by wear, lose a piece or curl away from their neighbour.
    const shortened=digit?0:W(-4.6,7.1)+3.39*sin(1.324*i+1.851*side)
    const curlTip=W(-4.96,5.19)
    const ridge=W(1.91,4.48)
    const torn=wear()<.32
    const cheek=wear()<.67?1:-1
    const scar=W(.733,.973),gap=W(.0113,.0321)
    const angle=W(.067,.181)
    const exposed=wear()
    const strip=W(-.168,.139)
    const grade=W(-.116,.096)
    const tilt=W(-8.1,8.7)
    const dyeScale=primary?mix(.616,tone,.751):mix(.853,tone,.56)
    const caste=.837+.224*bell((rootX-311)/243)+.047*cos(.041*rootX+side)
    const amber=.5+.5*sin(.018*rootX+2.74*phase)
    const rows=primary?54:46
    const split=dress&&(side>0?[2,4,8,-2,-6,-9,-13]:[1,5,7,-4,-5,-11,-16]).includes(i)
    const protectedTip=primary&&i<7
    const cleft=split?slit(rows,(protectedTip?.761:.818)+.067*sin(4.16*i+phase),cheek,
      (protectedTip?.061:.089)+.015*cos(phase),.533+.209*sin(phase),i%2?4:2,protectedTip):null
    const panel=(u,v)=>{
      // Keep an inner web under the adjacent primary. The stiff leading
      // edge rises into a small ridge before the shaft gives way.
      const axis=distribution(v)
      const [t,slip,fray]=cleft?cleft.profile(u,axis):[axis,0,1]
      const outside=u>0
      const emarginated=primary?ramp(slot+(outside?-.094:.054),slot+(outside?.019:.188),t):0
      const depth=primary?mix(.514,.061,ramp(3.41,7.348,i)):.0
      const narrow=1-emarginated*depth
      const vane=mix(primary?.36:.471,1.,ramp(.0,.397,t))
      const asymmetric=outside?(primary?.673:.804):(primary?1.316:1.176)
      const ragged=1.+.019*sin(72.17*t+phase+u)+.026*bell((t-.863)/.021)*sin(8*phase)
      // A tapered distal web with a visibly round end. The
      // outer three digits narrow earlier than the little inner ones.
      const end=primary?mix(3.14,10.36,ramp(1.8,6.91,i)):12.
      const cap=elliptic(t,end+2.1*mature)
      const span=u*width*.5*asymmetric*narrow*cap*vane*ragged
      const a=abs(u)
      // P10 to P4 have a water probe on their furthest lateral point.
      // For the two innermost probes that point lies in front of the tip.
      const free=primary&&i<7?1.-ramp(.91,.983,t):1.
      const edgeLife=free*ramp(.49,.881,t)
      const chord=t-angle*a*cap*narrow
      const fracture=bell((chord-scar)/gap)*ramp(.341,.946,u*cheek)
      const ridgeLine=sin(chord*62.1+phase)+.671*sin(chord*29.3-1.369*phase)
      const frill=ridgeLine*.019+.027*sin(9.97*u+63.21*chord+phase)
      const loss=fracture*(torn?.196:.061)
      const crushed=dress?edgeLife*(frill*a*a-loss):0
      const station=span*(1.+crushed)
      const arch=sin(PI*t)*(sag+2.27*sin(t*PI*1.43+phase))+kink*t*t
      const offset=arch+station
      const stagger=dress?(shortened*t**3.861+tilt*u*cap*edgeLife):0
      const x=mix(rootX,tipX,t)+dz*offset-dx*stagger
      const z=mix(rootZ,tipZ,t)-dx*offset-dz*stagger
      // Distribute the unloaded bend along the unsupported shaft.
      // The spring in the wrist still contributes the load response.
      const deflection=primary?t*t*(1.068-.068*t):t**2.91
      const shaft=airfoil(x,z)-1.38-2.7*sin(PI*t)+curl*deflection
      const archHeight=width*(primary?.047:.041)*(1-u*u)*cap*vane
      const cant=roll*station*(1-.14*sin(t*PI))+.74*u*sin(t*9.21+phase)
      const camber=sin(chord*PI*3.1+phase)*ridge*a**1.71
      const rollOff=(curlTip*u+camber+ridgeLine*.814*u*u+loss*18.14)*cap
      const flex=dress?(digit?0:curlTip*t*t)+edgeLife*rollOff:0.
      let y=shaft+archHeight+cant+.91*sin(t*13.5+phase)*t+flex+slip
      if(dress&&!digit){
        // Order the soft, overlapping inner webs along the camber
        // surface. An outer edge bears on its neighbour's inner edge
        // at the same chord station. Allow independent twist and
        // attrition at the rounded, unsupported end of the feather.
        const overlap=ramp(.249,.572,t)*(1.-.74*ramp(.901,.991,t))
        const cantilever=station*(.153+.023*sin(.0142*x+.019*z))
        const lap=airfoil(x,z)-.754-2.27*sin(PI*t)+.459*archHeight
        const fall=.176*(curl*deflection+flex)+.397*u*sin(t*7.87+phase)
        y=mix(y,lap+cantilever+fall+slip,.942*overlap)
      }
      const wash=.489+.511*ramp(.233,.759,t)
      const tuft=1.-.227*ramp(.62,1.,abs(u))-.095*ramp(.21,.81,-u)
      const root=mix(1.263,.863,ramp(.46,.909,t))
      // Group the transverse mottling into broken grey-brown bands.
      // Their broad sweep is shared across neighbours, their smaller
      // ripples follow the growth of this feather and its own wear.
      const exposedSide=bell((t-.807-.051*u)/.129)
      const broad=t+.047*sin(.012*x+.016*z)+.017*sin(.029*x+2.7*side)
      const wave=broad+.018*sin(8.21*u+.791*phase+16.31*t)+.023*(exposed-.4)
      const band=.64*sin(29.13*wave+.52*side)+.36*sin(43.1*wave-.27*x*.01)
      // Worn webs along the elbow carry longer streaks, while
      // recently replaced, dark outer digits have graphite edges.
      // A broader muted panel runs over the inner secondaries.
      const cloud=bell((rootX-437)/247)
      const dark=primary?.927-.139*(1.-fade):.871+.101*cloud
      const frost=bell((t-.733)/.259)*(.671+.329*amber)*cloud
      const pattern=dark*(1.+band*bell((t-.668)/.283)*(primary?.147:.241))
        *(1.+.197*frost-.121*ramp(.817,.984,t))
      const paint=1.+exposed*exposedSide*.287+strip*u+edgeLife*(.131*ridgeLine*a-loss*1.54)
      const scale=dyeScale*wash*tuft*root*edge*paint*fray*pattern*(primary?1.073:caste)
      const pigment=primary?[scale*(.883+.223*under),scale*(.853+.193*under),scale*(.934+.128*inverse)]:
        [scale*(1.098+.086*amber),scale*(1.035-.078*inverse),scale*(1.039-.137*amber)]
      // The socket moves with the hand, the outer shaft swings with
      // the finger. Keep the same weight for a whole cross section.
      const skin=digit?[index0,index1,1.-.279*(1.-t)**2]:bind(x,side)
      return [side*x,y,z,pigment,skin,t]
    }
    if(digit){
      const local=t=>panel(0,t).slice(0,3).map(a=>Math.round(a*100)/1e5)
      const draw=local(1)
      const [lo,hi,f]=bind(Math.abs(draw[0])*1000,side)
      out.shafts.push([index0+1,...local(0),...draw,lo+1,hi+1,f])
    }
    out.grid(dress?16:10,dress?rows:27,primary?0:1,panel,{invert,cleft,variant:primary&&i<3?floor(r()*2):floor(r()*4),
      growth:dress?grade:0,splay:dress?W(-.079,.101):0})
    if(dress)out.web(7,(primary?.91:.494)*(.871+.309*exposed),primary&&i<7)
    if(cleft)looseBarbs(out,panel,cleft,693210+1383*i+side)
    // A proud, tapering rachis. It reads as a harder highlight when
    // viewed edge on. Give the ventral side the paler, heavier keel.
    const twist=R(-.33,.41)
    out.grid(7,18,7,(u,b)=>{
      const v=b*.719,t=distribution(v)
      const [x,y,z,,skin]=panel(0,v)
      const a=(u+1)*PI+twist
      const radius=(primary?2.36:1.93)*(.96-.872*t**.611)
      const k=radius*cos(a)
      const shaft=mix(.94,.68,ramp(.172,.776,t))
      const hue=sin(a)<0?0x9c8267:0x70635b
      return [x+side*dz*k,y+radius*(.981*sin(a)-.336),z-dx*k,dye(hue,shaft),skin,t,0,[x,y,z,radius]]
    },{invert})
  }
  for(let i=0;i<hand.length;i++){
    const [x,z,u,v,w,l,s,h,p]=hand[i]
    const shed=i===6&&side<0?27.2:0
    quill(i,x,z,u+R(-5.,6.)-shed,v+R(-3,7)-shed*.43,w,l+upturn(i)+R(-1.76,3.67),s,h,p)
  }
  const steps=17
  for(let j=0;j<steps;j++){
    const k=j/(steps-1)
    const x=777-681*k+.97*sin(k*33.)
    const [front,edge]=section(cross,x)
    const attrition=(side<0?j===9:j===4)?29.:0.
    const y=edge+R(-4.35,11.052)-attrition-11*bell((j-13)/1.01)
    const q=638-566*k+R(-1.3,2.14)
    const middle=section(cross,q)[0]
    const angle=R(.018,.047)
    quill(-j-1,q,mix(front,middle,.75)+98,x,y,103+R(-5.7,2.41),R(-3.,3.),12+13*sin(k*PI),1.,angle)
  }
}
// Taut skin under the lesser coverts. Keep the radius of the propatagium
// continuous around the arm and into the wrist. Fine feathers growing
// across the stagnation line are scattered in *arc length*, not ranks.
function patagium(out,side){
  const flow=random(side>0?552511:991122)
  const S=(lo,hi)=>mix(lo,hi,flow())
  const drift=S(-.7,.7)
  const ripple=(x,a)=>.376*sin(.054*x+3.22*a+drift)+.439*sin(.127*x-2.16*a)+.18*sin(.21*x+2.17*a)
  const arc=(x,a,lift=0)=>{
    const [front,back,upper,lower]=section(cross,x)
    const s=sin(a),c=cos(a)
    const close=ramp(22,66,x)*(1.-ramp(754,868,x))
    const taper=1.-.933*ramp(736,915,x)
    const q=lift+.861*ripple(x,a)
    const z=front+(back-front)*.181*(1.-c)-close*c*(7.133+q)
    const radius=(s>0?upper*.647:lower*.659)+close*(7.171+q)
    const y=5.+7*bell((x-701)/165)+taper*s*radius+.36*ripple(x,0.)
    return [x*side,y,z]
  }
  const wing=(x,a)=>{
    const hand=ramp(521,823,x)
    const ochre=ramp(-.79,.915,a)*(.876-.38*hand)
    const patch=.827+.172*sin(.042*x-1.46*a+drift)+.096*sin(.133*x+6.*a)
    return dye(0x48372d,patch*(1.-.38*hand)*(.719+.461*ochre))
  }
  out.grid(116,34,7,(u,v)=>{
    const x=22+(u+1)*423,a=(v-.5)*3.068
    return [...arc(x,a),wing(x,a),bind(x,side)]
  },{invert:side>0,variant:0,skinUV:(u,v)=>[126+846*u,144*(v-.5)]})
  // Stagger follicles irregularly over both lips. Vary direction
  // slowly with span, from the deep fold at the shoulder to alula.
  for(let k=0;k<871;k++){
    const base=S(32,823)
    const wrist=ramp(574,835,base)
    const a=k<732?S(-1.03,1.131):S(-.46,.47)
    const turn=.241*sin(.023*base+drift)+.094*sin(.079*base-.72)
    const sideFlow=a+turn+S(-.51,.449)
    const lower=sideFlow<0
    const sign=lower?-1:1
    const swing=sign*S(.196,.854)*(.78+.372*abs(sideFlow))
    const reach=S(13.6,28.3)+wrist*14.+5.6*sin(.014*base)
    const bend=S(-.103,.091)
    const width=S(6.34,15.03)
    const scale=S(.793,1.362)*(lower?.839:1.)
    const bulge=S(.941,2.777)+.514*min(1,abs(a))
    const skim=S(-.137,.086)
    const weave=flow()
    const twist=S(-.62,.67)
    const length=hypot(reach,46*swing)
    const ratio=reach/length
    const spread=-46*swing/length
    const tone=wing(base,a)
    out.grid(4,6,floor(6*flow()),(u,t)=>{
      const w=u*width*(.731+.269*sin(PI*t))*(1.+skim*u)*elliptic(t,5.64)
      const x=base+reach*t+spread*w
      const theta=clamp(a+swing*t+bend*sin(t*PI)+ratio*w/46,-1.613,1.619)
      const level=t*t*(2.-t)
      const loft=-.819+(.844+bulge)*ramp(.016,.61,t)+twist*t*u-.591*u*u
      const p=arc(x,theta,loft+.369*sin(PI*t))
      const tint=scale*(.699+.286*level+.169*weave)*(1.-.074*u*u)
      return [...p,tone.map(c=>c*tint),bind(x,side),t]
    },{invert:side<0,soft:true,variant:floor(flow()*3)})
  }
}
function spar(out,side){
  const {R,r}=out
  // Leading edge lives inside a closed airfoil. Coverts wrap around
  // it and float outside both the upper and lower envelopes.
  function sectionAt(x,a,u=0,h=0,radius=1){
    const [front,back,upper,lower]=section(cross,x)
    const chord=back-front
    const s=sin(a),c=cos(a)
    const taper=1-.933*ramp(736,915,x)
    const y=5.+7*bell((x-701)/165)+(s*(s>0?upper*.647:lower*.659)+h)*taper*radius
    const z=front+chord*(.181-.181*c)+u
    return [x*side,y,z]
  }
  out.grid(20,37,7,(u,v)=>{
    const x=34+v*879,a=u*PI
    return [...sectionAt(x,a),dye(0x2a1d19),bind(x,side)]
  },{invert:side<0})
  // Preserve the compressed load-bearing samples. The smaller feathers
  // above have their own random stream and settle against this profile.
  const variation=random(side>0?7728681:7220931)
  const vary=(lo,hi)=>mix(lo,hi,variation())
  const count=61
  for(let j=0;j<count;j++){
    const x0=36+j*13.423+R(-2.33,3.76)
    const shade=R(.461,.984)*(1.-.337*ramp(470,824,x0))
    const w=R(10.3,17.6),sweep=15+24*ramp(521,726,x0)
    const bristle=R(-2.,1.31)
    const start=vary(-1.81,-1.219),finish=vary(1.324,2.01)
    const twist=vary(-.196,.181),tile=floor(r()*6)
    const variant=floor(r()*4)
    if(!out.structural)continue
    out.grid(4,9,tile,(u,v)=>{
      const x=x0+u*w*elliptic(v,5)+v*sweep
      const a=mix(start,finish,v)+twist*u*sin(PI*v)
      const p=sectionAt(x,a,-3.131-3.483*sin(v*PI)+bristle*u,-.611*u+1.02,1.092-.137*u*u)
      return [...p,dye(0x483329,shade*(1.36-.377*abs(u))*(1.+.21*v)),bind(x,side)]
    },{invert:side<0,soft:true,variant})
  }
  if(!out.structural)return patagium(out,side)
  for(let row=0;row<3;row++){
    const sign=row===1?-1:1
    const n=row===2?124:94
    for(let k=0;k<n;k++){
      const base=43+(k+vary(-.38,.37))*790/n
      const hand=ramp(466,840,base)
      const a0=sign*(row===2?vary(.21,.69):vary(-.29,.083))
      const a1=sign*(row===2?vary(1.16,1.697):vary(.591,1.182))
      const breadth=vary(6.4,12.8),sweep=vary(7.,21.)+12*hand
      const twist=vary(-.214,.186),ruffle=vary(.533,2.836)
      const colour=variation()<.38?0x614638:0x493528
      const strength=vary(.777,1.534)*(1.-.316*hand)
      const variant=floor(variation()*3)
      out.grid(2,5,floor(6*variation()),(u,t)=>{
        const w=u*breadth*elliptic(t,4.4)
        const x=base+w+sweep*t
        const a=mix(a0,a1,t)+twist*u*sin(PI*t)
        const lift=2.725*sin(PI*t)+ruffle*t
        const p=sectionAt(x,a,-5.929-lift+1.168*u*u,sign*(1.16+lift),1.09-.094*u*u)
        const shade=strength*(.614+.44*t)*(1.-.126*u*u)
        return [...p,dye(colour,shade),bind(x,side)]
      },{invert:side*sign<0,soft:true,variant})
    }
  }
}

// Five tracts of coverts. The separate ranks at the wrist run out
// obliquely above the primaries. Pencil in worn upper median coverts
// along the forearm rather than carrying a light band to both tips.
function coverts(out,side){
  const {r,R}=out
  function sheet(x0,z0,x1,z1,height,width,sag,tile,tint,volar=false,kind=1,silky=false){
    const d=hypot(x1-x0,z1-z0)
    const dx=(x1-x0)/d,dz=(z1-z0)/d
    const tilt=R(-.053,.091)
    const deflection=R(.018,.077)
    const widthBias=R(-.169,.147),radius=R(3.04,8.96)
    const phase=R(-PI,PI),bent=R(.51,1.13)
    const sign=volar?-1:1
    const lift=abs(kind)===2
    const large=d>119
    const c=clothTone(tint)
    const wear=clamp(.495+.283*sin(phase*1.617)+.223*sin(.0168*x1+.031*z1-1.357*side))
    const freckle=.073*sin(.033*x1+.0167*z1+phase*1.91)
    const lengthwise=(volar?.086:.044)+.213*wear
    const point=(u,v)=>{
      const t=1.-(1.-v)**1.447
      const roll=1.+widthBias*u+.028*sin(phase+23.8*t+u)
      const end=elliptic(t,radius)
      const vane=width*.5*end*ramp(-.32,.298,t)*roll
      const shift=u*vane+sag*sin(t*PI)
      const x=mix(x0,x1,t)+dz*shift
      const z=mix(z0,z1,t)-dx*shift
      const substrate=airfoil(x,z,volar)
      const cup=(deflection*(1.-u*u)+u*tilt)*width*end
      const root=mix(-4.,height*1.026,ramp(-.09,.717,t))
      const plume=mix(-1.7,.83,v)*bent+sin(t*PI)*2.31+.91*t*cos(3.8*t+phase)
      const h=substrate+sign*(root+cup+plume)
      const panel=.59+.44*ramp(.159,.78,t)
      // Vary the exposed lip with the season, not one fixed band
      // under the entire arm. Pigment variation turns with the web.
      const lip=bell((t-.878-.053*u-.052*wear)/.162)
      const station=t-.24*abs(u)+freckle*u
      const streak=bell((station-.71-freckle)/.273)
      const wax=1.+lengthwise*lip+.257*wear*streak+.071*sin(27.3*station+phase)
      const white=volar?(1.366+.473*wear):.947
      const shade=panel*white*(1.-.197*abs(u)**2.8)*wax
      return [side*x,h,z,c.map(a=>a*shade),bind(x,side),t,t*(1.+u*.067)]
    }
    const nx=silky?2:large?6:4,ny=silky?4:large?11:7
    out.grid(nx,ny,tile,point,{invert:side*sign>0,soft:silky,
      spring:lift?R(.78,1.):R(.58,1.),signed:kind*sign})
  }
  // Long greater coverts follow each secondary. The paler band is
  // mainly on the smaller, forward rank, darkest near the wrist.
  const arm=[
    // count, length fraction, radial range X, root gain, lift, sag, width
    [17,.589,132,794,.122, 6,15,84],
    [21,.467,104,767,.117, 9,13,69],
    [25,.364, 89,741,.086,11,11,54],
    [34,.256, 79,729,.043,13,10,42],
    [39,.178, 68,706,.026,14, 6,38],
    [50,.116, 41,686,.012,13, 5,31]
  ]
  for(const ventral of [false,true]){
    for(let row=0;row<arm.length;row++){
      const [count,reach,from,to,root,layer,arc,width]=arm[row]
      if(ventral&&(row===2||row===4))continue
      for(let j=0;j<count;j++){
        const k=(j+R(.199,.63))/count
        const x=mix(from,to,k)
        const [lead,back]=section(cross,x)
        const phase=row*.936+10.843*k
        const fraction=reach+.034*sin(phase)+R(-.041,.037)+(ventral?.039:0)
        const z=mix(lead,back,fraction)
        const x0=x-(.99-.145*row)*(71+55*k+18*sin(PI*1.664*k))+R(-17,17)
        const z0=mix(section(cross,x0)[0],z,root)
        const worn=bell((k-.582)/.37)
        const offset=row===1?.189:row===2?.283:row===3?.116:0
        const window=ventral?.024:offset+worn*[.054,.347,.38,.311,.093,.034][row]
        const tile=r()<window?4:row<2&&r()<.81?3:5
        const bleaching=tile===4?r()<.16?.77:R(.46,.774):1
        const gain=ventral?R(.47,.87):(.79+.228*worn)*bleaching
        const shade=gain*R(.534,1.39)*(row===0?.797:row===1?1.22:.967)
        const color=tile===4?[shade,shade*R(.947,1.108),shade*R(1.044,1.314)]:[shade,shade*R(.91,1.097),shade*R(.924,1.127)]
        sheet(x0,z0,x,z,layer+R(-1.91,2.431),width*R(.889,1.166),arc*R(.39,1.47),tile,color,ventral)
      }
    }
    for(let row=0;row<(ventral?2:4);row++){
      const count=[10,12,14,18][row]
      for(let j=0;j<count;j++){
        // On the hand, contours curl distally around the folded thumb.
        const k=j/(count-1),t=k*9
        const i=min(8,floor(t))
        const [x,z,tx,tz]=hand[i].map((v,l)=>mix(v,hand[i+1][l],t-i))
        const progress=[.392,.284,.204,.142][row]+R(-.047,.036)
        const x1=mix(x,tx,progress)+R(-6.,6.)
        const z1=mix(z,tz,progress)+R(-7.,7.)+5
        const start=667-143*k+R(-14,17)
        const from=mix(-227.,-107.,k)-row*6.
        const dark=R(.314,.923)*(.743+.497*k)
        const shade=ventral?dark*.69:dark
        const lift=6+row*2.672+R(-2.,1.63)
        sheet(start,from,x1,z1,lift,R(56,91)-row*8,8+11*k,
          r()<.91?3:5,[shade,shade*1.08,shade*1.21],ventral)
      }
    }
  }
  // Shoulder fans trail toward the inner secondaries. Longer, worn
  // scapulars leave a few cinnamon crescents on a dark mantle.
  for(let row=0;row<5;row++){
    const count=8+row*2
    for(let j=0;j<count;j++){
      const k=(j+.25)/count
      const x0=36+k*98+R(-7,7),z0=-113+R(-19,29)
      const x1=93+k*(147+23*row)+R(-13,13)
      const [lead,back]=section(cross,x1)
      const z1=mix(lead,back,.89-.117*row-.21*k)+R(-21,23)
      const shade=R(.536,1.081)
      const tile=r()<.077&&row<=2?4:r()<.39?5:3
      sheet(x0,z0,x1,z1,17+2.1*row+R(-2,2),R(46,72)-row*2.31,16+14*k,tile,shade,false,3)
    }
  }
  // Four feathers of the bastard wing, each rooted on the thumb.
  for(let j=0;j<4;j++){
    const x0=622+R(-4,4),z0=-186+j*9
    const x=909-j*12+R(-3,5),z=-214+j*15
    sheet(x0,z0,x,z,14.56+j*.76,43+4*j,19.-j*2.,3,[.39,.402,.513],false,2)
  }
  // Split the soft contours and raised tufts into separate clusters.
  // These are short enough to tremble independently of the primary.
  for(let j=0;j<298;j++){
    const x=R(87,762)
    const [front,back]=section(cross,x)
    const k=R(.095,.522)
    const z=mix(front,back,k)
    const height=16.6-(k-.11)*15.68+R(-2.5,2.97)
    const tint=r()<.188&&k>.24&&x>290?0x77513a:r()<.615?0x3f2e24:0x50372a
    const root=x-R(12,33)
    sheet(root,max(section(cross,root)[0]+10,z-R(28,77)),x,z,height,R(6,28),R(-1,6),floor(r()*6),
      dye(tint,R(.81,1.27)),false,4,true)
  }
}

// Oblique, overlapping feather tracts over the humerus and forearm.
// The longest inner pairs trail into the secondaries. Short worn plumes
// lie along the high point of the moving airfoil. The darker corner of
// the wrist conceals the follicles of the outer primaries.
function upperArm(out,side){
  const next=random(side<0?285517:705149)
  const S=(a,b)=>mix(a,b,next())
  const phase=S(-.866,.834)
  const field=(x,j)=>.38*sin(.01576*x+.71*j+phase)+.25*sin(.033*x+.17*j-.271*phase)
  function feather(station,j){
    const xEnd=mix(109,792-j*22,station)
    const [lead,rear]=section(cross,xEnd)
    const wrist=ramp(578,757,xEnd),shoulder=bell((xEnd-116)/138)
    const rise=field(xEnd,j)
    const slip=.074*rise+.032*sin(.0581*xEnd+j*1.64)
    const run=.681-.086*j+slip*.821+S(-.053,.047)+.056*shoulder-.083*wrist
    const zEnd=mix(lead,rear,run)
    const reach=S(.857,1.211)*(1.-.104*j)
    const xRoot=xEnd-reach*(71+87*station-29*shoulder)
    const zRoot=zEnd-reach*(228-76*station+27*rise)
    const len=hypot(xEnd-xRoot,zEnd-zRoot)
    const dx=(xEnd-xRoot)/len,dz=(zEnd-zRoot)/len
    const twist=S(-.119,.157),sweep=S(-1.41,12.7)
    const riseTip=S(-2.01,3.89)
    const height=4.71+j*3.308+7.34*shoulder+2.23*rise-2.38*wrist
    const crest=S(1.43,3.23)
    const width=S(44.8,72.1)*(1-.118*j)
    const radius=S(1.02,3.417)+(j===0?1.23:0)
    const narrow=S(.086,.291)
    const lip=S(-.117,.174)
    const skew=S(-.058,.081)
    const notch=S(.688,.914),torn=next()<.294
    const seed=S(0,2*PI)
    const faded=clamp(.931*bell((station-.481)/.33)+rise*.286+S(-.42,.114)-.274*shoulder)
    const exposed=clamp(S(.047,.397)+faded*.427-.162*wrist)
    const warm=next()<(j===0?.246:.579)*faded
    const tile=warm?4:next()<.639?3:5
    const scale=S(.683,1.157)*(warm?.361:.937)*(1.-.287*wrist)*(.884+.193*faded)
    const widthSide=S(-1.,1.)
    function sheet(u,t){
      const wear=ramp(.54,.976,t)
      const fault=bell((t-.034*u-notch)/.054)
      const nip=fault*(torn?.26:.074)*ramp(.16,.973,u*Math.sign(widthSide))
      const cap=elliptic(t,radius)*(1.-narrow*t)
      const chord=u*width*.526*cap*ramp(-.19,.189,t)*(1.+lip*u-nip)
      const w=chord+sweep*sin(t*PI)+wear*1.627*sin(11.*t+seed)
      const along=skew*chord-2.19*u*u*wear
      const x=mix(xRoot,xEnd,t)+w*dz+along*dx
      const z=mix(zRoot,zEnd,t)-w*dx+along*dz
      const loft=height*ramp(.07,.683,t)+riseTip*wear*.891
      const roll=chord*(.047+twist*(t-.432))+(1.-u*u)*crest*cap
      const arch=sin(PI*t)*(1.237+1.57*cos(5.7*t+seed))
      const by=bell((t-.837-.09*u)/.131)*u
      const curl=wear*(u*2.243*sin(5.41*t+seed)+1.491*abs(u)*cos(17.4*t+seed))
        +by*(1.17*sin(seed)+1.61*twist)
      const y=airfoil(x,z)+loft-2.41*(1.-t)+arch+roll+curl
      return [x,y,z]
    }
    const variant=floor(4*next())
    out.grid(6,12,tile,(u,v)=>{
      const t=distribution(v),[x,y,z]=sheet(u,t)
      const end=ramp(.811,.986,t+.097*abs(u)+.043*sin(seed+5.1*u))
      const streak=bell((u-widthSide+.193*sin(8.41*t))/.31)*ramp(.519,.707,t)
      const wearing=(.143+.779*exposed)*(end*.341+streak*.497)
      const shade=.846+.194*bell(u/.386)-.142*u*u
      const val=scale*shade*(.317+.677*ramp(.186,.827,t))
      const dye=[val*(1.162+wearing),val*(1.033+.827*wearing),val*(.951+.681*wearing)]
      return [side*x,y,z,dye,bind(x,side),t,t*(1.+u*.132)]
    },{invert:side>0,variant,signed:1,spring:S(.364,.816),growth:S(-.084,.11),splay:S(-.147,.119)})
    // Raised slips on a few weathered webs divide independently at the
    // trailing edge and flash a thin russet line against darker feathers.
    const wisps=floor(S(-.61,2.14)+exposed*2.04)
    for(let i=0;i<wisps;i++){
      const start=S(.371,.713),end=S(.751,1.)
      const root=S(-.43,.46),edge=root<0?S(-1.32,-.523):S(.528,1.43)
      const lift=S(.77,3.491)+.73*j
      const width=S(.066,.221)
      const pigment=dye(next()<exposed?(warm?0x836348:0x695143):0x443733,S(.418,1.069))
      out.grid(2,5,floor(6*next()),(u,t)=>{
        const across=mix(root,edge,t**1.32)+width*u*elliptic(t,2.637)
        const [x,y,z]=sheet(across,mix(start,end,t))
        const growth=(lift+.657*sin(PI*t))*t
        return [side*x,y+growth-1.681*(1.-t),z,pigment,bind(x,side)]
      },{soft:true,invert:side>0,variant:floor(3*next()),signed:4,spring:S(.543,1.162)})
    }
  }
  for(let j=0;j<4;j++){
    const count=[17,21,26,33][j]
    for(let i=0;i<count;i++)feather((i+S(.059,.897))/count,j)
  }
}

export function pinions(springs=[],structural=false){
  const out=new Feathers(6021607,springs,structural)
  for(const side of [-1,1]){
    flightFeathers(out,side)
    spar(out,side)
    coverts(out,side)
  }
  // Keep the physical support cloud on the load-bearing flight feathers
  // and leading edge. These flexible upper layers flatten on contact.
  const loadBearing=out.xyz.length/3
  if(!structural)for(const side of [-1,1])upperArm(out,side)
  const geometry=out.bake()
  geometry.userData.loadBearing=loadBearing
  return geometry
}
// The tail pivots at paired follicles inside the rump. The two
// central feathers ride higher than their neighbours. The dark end
// band is broadest on the inside. Each vane has independent wear.
export function rectrices(springs=[],structural=false){
  const out=new Feathers(177611,springs,structural)
  const {R}=out
  const dice=random(473055214)
  const S=(a,b)=>mix(a,b,dice())
  for(let i=0;i<12;i++){
    const side=i/5.5-1,v=abs(side),root=33*side
    const len=R(462.,473.)-17*v*v
    const reach=R(37.,41.31)
    const bias=R(.051,.16)
    const roll=.074*side+R(-.021,.021)
    const tone=R(.536,.874)*(1.-.379*v)
    const age=[1,0,3,0,1,0,2,1,3,1,0,3][i]
    const luck=R(.277,.748)
    // The outer pair often have the most worn margins. Allow small
    // differences in the season of growth within the twelve rectrices.
    const old=i===2||i===6||i===10
    const tip=S(-2.48,2.66)-(old?4.381:0)
    const curve=S(-2.16,2.46)
    const rollTip=S(-2.91,3.68)
    const phase=S(-PI,PI)
    const split=S(.821,.951)
    const fracture=S(.012,.031)
    const weather=dice()<.5?-1:1
    const pigment=S(.836,1.137)
    const growth=S(-.047,.053)
    const sweep=S(-.091,.104)
    const cleft=!structural&&[1,4,9].includes(i)?slit(52,.833+.051*sin(i*3.715),i===9?1:-1,.084,.54):null
    function panel(u,z){
      const axial=distribution(z)
      const [t,lift,fray]=cleft?cleft.profile(u,axial):[axial,0,1]
      const taper=(.45+.55*ramp(-.07,.369,t))*elliptic(t,12+3.47*side*u)
      const a=abs(u)
      const progress=structural?0:ramp(.487,.906,t)
      const chord=t-.134*a*taper
      const grooves=.52*sin(37.64*chord+phase)+.346*sin(68.45*chord+1.76*phase)+.117*sin(111.7*chord+phase)
      const tear=bell((chord-split)/fracture)*ramp(.397,.934,u*weather)
      const nick=progress*((old?.221:.137)*tear-.044*grooves*a)
      const w=reach*taper*u*(1-bias*u*side)*(1.-nick)
      const x=root+w+side*(8.27*t+3.471*sin(t*PI))+1.671*t*sin(7.*t+6*i)
      const soft=progress*(curve+taper*(.87*grooves+rollTip*u+2.679*tear)-.638*sin(13.7*t+phase))
      const y=-11.-11*v*t-25*t*t+roll*w-.149*u*w-1.26*sin(v*5.87+t*4.71)+soft
      const rake=progress*taper*(4.46*u*sin(phase)+1.69*a*grooves-2.37*tear)
      const z0=156+len*t+tip*t*progress+rake
      const vignetting=(1.-.326*abs(u)**2.13)*(.376+.643*ramp(.176,.629,t))
      const mottled=bell((t-.457)/.179)*(1-.71*a)
      const quiet=1.-luck*.513*mottled
      const streak=1.+progress*(.149*grooves-.092*tear+.074*sin(5.31*u+phase))
      const tint=tone*vignetting*quiet*streak*(.959+.257*v)
      const pale=bell((t-.642+.046*sin(side*PI+phase)-a*.04)/.127)
      const dye=[.994+.14*pigment+.13*pale,1.016+.071*pale,.971+.082*pale]
      return [x,y+lift,z0,dye.map(c=>tint*c*fray),i,t]
    }
    out.grid(structural?10:16,structural?28:52,2,panel,{invert:true,variant:age,growth,splay:sweep,cleft})
    if(!structural)out.web(8,.773+.421*v+.117*luck)
    if(cleft)looseBarbs(out,panel,cleft,890132+703*i)
    out.grid(6,17,7,(u,v)=>{
      const t=v*.751
      const [x,y,z]=panel(0,t)
      const a=PI*(u+1)
      const f=2.36*(1.-.937*distribution(t)**.682)
      const hue=sin(a)<0?0x9a7f62:0x6c6058
      return [x+f*cos(a),y+f*(1.232*sin(a)-.54),z,dye(hue,.97-v*.33),i,t,0,[x,y,z,f]]
    })
  }
  return out.bake()
}
// Breast, scapular bridge and rump. Run the vanes back into the tail
// fan. A simple tapered ellipsoid pinches into a point halfway down
// the back and opens holes when the tail is fanned.
const torso=[
  // downstream, half-width, spine, keel
  [-239, 44,63,-27],[-190, 64,76,-47],[-133, 85,84,-72],[-67, 99,89,-89],
  [14,107,86,-97],[85,103,72,-88],[153,88,56,-71],[211,77,37,-49],
  [251,58,19,-38],[286,33,2,-28],[311, 9,-6,-20],[329,1,-9,-16]
]
function contour(a,z,b=0){
  const [w,y,l]=section(torso,z)
  const {lift,reach}=cervical(-z)
  return [(w+b)*sin(a),.5*(y+l)+(.5*(y-l)+b)*cos(a)+lift,-reach]
}
// Continue the midline of the back down over the spreading tail.
// Each upper tail covert rides one of the central rectrices at its
// distal end. Outer pairs lie flatter against the sides of the rump.
function saddle(out){
  const dice=random(12479331),S=(a,b)=>mix(a,b,dice())
  const back=[
    // z, width, elevation, depth at side
    [-145,78,85,35],[-64,91,89,46],[33,107,84,49],[114,100,66,44],
    [171,85,54,31],[209,76,40,26],[256,65,29,23],[307,58,22,18],
    [349,59,14,16],[391,60,-.5,14],[438,59,-10,11],[490,58,-18,9]
  ]
  for(let j=0;j<6;j++){
    const count=9+2*j
    for(let i=0;i<count;i++){
      const side=(2*(i+S(.037,.961))/count-1)
      const edge=side*side
      const rootZ=151.-j*47.+S(-23.2,16.1)
      const tipZ=396-j*56-34*edge+S(-24.2,19.2)
      const anchor=clamp(Math.round(5.5+side*3.4),2,9)
      const arc=S(-.064,.063),yaw=S(-.197,.138)
      const height=S(3.8,8.76)+2.04*j
      const pitch=S(-.087,.09)
      const radius=S(2.73,7.19)
      const width=S(17.1,29.4)-j*.91
      const drift=S(-.181,.177)
      const seed=S(-PI,PI)
      const warm=dice()<.287*(1-edge)
      const shade=S(.649,1.146)*(warm?.491:1.)*(1.-.417*edge)
      const tile=warm?4:dice()<.67?3:5
      const pale=S(-.84,.861)
      function vane(u,t){
        const spread=elliptic(t,radius)
        const z=mix(rootZ,tipZ,t)-u*u*3.19*t+u*2.36*sin(PI*t)
        const [girth,h,drop]=section(back,z)
        const along=side+arc*sin(PI*t)+yaw*t+drift*sin(PI*t*.72)*edge
        const w=u*width*spread*(1.+.143*u)
        const x=along*girth+w
        const rise=height*ramp(.016,.763,t)+2.691*sin(PI*t)
        const curve=2.73*spread*(1-u*u)+pitch*w+1.161*sin(9.32*t+seed)*t
        const y=h-drop*(x/girth)**2+rise+curve
        return [x,y,z,[0,58+anchor,ramp(163,392,z)]]
      }
      out.grid(6,11,tile,(u,v)=>{
        const t=distribution(v),[x,y,z,joint]=vane(u,t)
        const tone=(1.-.217*u*u)*(.462+.573*ramp(.238,.816,t))*shade
        const gleam=bell((u-pale)/.227)*ramp(.38,.94,t)*.373
        return [x,y,z,[tone*(1+gleam),tone*(1.02+gleam),tone*(1.096+gleam)],joint,t]
      },{invert:true,spring:S(.45,.781),signed:5,variant:floor(4*dice()),growth:S(-.137,.129)})
      const tufts=floor(S(1.5,3.71))
      for(let k=0;k<tufts;k++){
        const length=S(.287,.553),tip=S(.86,.997),lean=S(-1.13,1.167)
        const lateral=S(-.679,.733),splay=S(.119,.257),lift=S(1.063,3.307)
        const tone=dye(dice()<.32?0x66513a:0x463834,S(.667,1.17))
        out.grid(2,5,floor(dice()*6),(u,t)=>{
          const a=mix(lateral,lean,t)+splay*u*elliptic(t,3.491)
          const [x,y,z,joint]=vane(a,tip-(1.-t)*length)
          return [x,y+lift*t-1.631*(1.-t),z,tone,joint]
        },{soft:true,invert:true,signed:5,spring:S(.567,1.12),variant:floor(3*dice())})
      }
    }
  }
}
export function mantle(springs=[]){
  const out=new Feathers(337472,springs)
  const {r,R}=out
  const neck=z=>[0,57,collar(-z)]
  out.grid(24,30,7,(u,v)=>{
    const z=mix(-239,326,v)
    return [...contour(u*PI,z),dye(0x271f1d),neck(z)]
  },{invert:true})
  for(let j=0;j<13;j++){
    const count=j<10?33:28
    for(let i=0;i<count;i++){
      const a0=(i+.5*(j%2)+R(-.418,.418))*2*PI/count
      const q=cos(a0)
      const z0=(j-4.6)*29.41-41+R(-13.16,13.84)
      const tail=ramp(79.,172.,z0)
      const dorsal=max(0,q)
      const long=(1.-.54*abs(sin(a0)))*(.32+.68*dorsal)
      const len=R(84.,139.)+tail*long*R(92.,138.)
      const stop=301+34*long
      const yaw=R(-.311,.267)
      const bend=R(.11,.36)
      const width=R(.186,.319),flick=R(5.82,13.79)
      const scale=R(.561,1.12)
      const tile=r()<.193&&q>.463&&tail>.68?4:r()<.537?3:5
      const lift=tail*(q>0?1:-1)
      const phase=R(0,2*PI)
      // Lighter basal streaks focus along the keel of the chest.
      // Their crown retreats as the mantle folds onto the shoulder.
      const breast=bell((z0+109)/154)*ramp(.346,-.713,q)
      const loin=bell((z0-147)/129)*(1.-dorsal)
      const warm=.109*cos(phase+q*11.17)
      const shade=(.941+.109*dorsal+.693*breast+.235*loin)*scale
      out.grid(4,8,tile,(u,v)=>{
        const t=distribution(v)
        const z=mix(z0,min(stop,z0+len),t)
        const w=width*u*elliptic(t,5.88)
        const angle=a0+yaw*t**1.76+w+bend*sin(PI*t)*sin(a0)
        const motion=flick*ramp(.027,.867,t)-u*u*2.74
        let [x,y,z1]=contour(angle,z,motion)
        const cover=ramp(173.,307.,z)
        const bridge=(.947-.126*tail)*(73.*sin(a0)+u*37*elliptic(t,6.1))
        x=mix(x,bridge,cover)
        const relative=q-.25*w*w+2.1*lift*.047
        const rump=-12.1+relative*(27.-.103*(z-311))+.37*flick-4*t-1.73*u*u
        y=mix(y,rump,cover)
        const flame=bell((u+.231*sin(4.39*t+phase))/.311)*ramp(.184,.891,t)
        const throat=bell((t-.766+warm*u)/.178)
        const spray=1.+flame*(.142+.571*breast)+throat*breast*.229
        const colour=shade*spray*(.54+.483*ramp(.263,.931,t))*(1.-.173*abs(u))*(tile===4?.523:1.)
        const anchor=Math.round(5.5+3.317*sin(a0))
        const joint=z>0?[0,58+anchor,.69*ramp(178,373,z)]:neck(z)
        return [x,y,z1,[colour,colour*(1.048+.04*cos(phase)),colour*(1.094+.12*sin(phase))],joint,t]
      },{invert:true,spring:R(.46,.98),signed:5})
    }
  }
  // Tawny hackles continue the head groom as individual long, pointed
  // plumes. Their roots follow the neck and their tips lie on the mantle.
  for(let row=0;row<4;row++){
    for(let i=0;i<33;i++){
      const f=(i-16+R(-.48,.48))/16
      const a=f*1.284
      const z0=R(-254,-173)
      const length=R(119,214)-row*9-27*f*f
      const arch=R(8.91,14.8)+row*.681
      const w=R(.061,.119)
      const k=R(-.097,.169)
      const tone=R(.469,.967)
      const warm=R(.723,1.173)-.054*row
      const groom=r()
      // A long, dark remex on the centreline reads as a bare hole
      // when the high collar is seen from behind. The plumage here
      // grows in narrow, tawny hackles and grades into a broader
      // pattern of umber lanceolates over the shoulders.
      const thread=groom>.087||abs(f)<.476
      const dyeSeed=r()
      const colour=thread?floor(dyeSeed*6):dyeSeed<.31?3:6
      out.grid(4,6,colour,(u,t)=>{
        const z=z0+length*t
        const angle=a*(1.-.11*t)+w*u*elliptic(t,3.44)+k*t+.029*sin(.087*z+k*16.)*t
        // A continuous slope over the junction of the raised skull
        // and the back. Let long ochre hackles lie over the scapulars
        // and fall apart into fine, chestnut ends, still fixed to the
        // same collar and leaning into the wind on their own springs.
        const root=(.176+.824*ramp(.029,.353,t))*ramp(64,207,-z)
        const collarRise=(4.17+12.*ramp(197,251,-z))*root
        const flare=2.29*ramp(.1,.68,t)*bell(f/.627)
        const lift=mix(.37,arch,ramp(.0,.73,t))+collarRise+flare-2.87*u*u+.976*sin(.073*z+7.6*a)*t
        const p=contour(angle,z,lift)
        const dark=.076+.83*ramp(.221,.937,abs(f))
        const edge=ramp(.19,.91,t)
        // Wear weakens the ochre as the long hackles fold back
        // across the shoulders. The fine barb tips are unpigmented.
        const rootGold=1.-ramp(57,193,z+206)
        const glint=clamp(warm*(1.-dark)*(.433+.361*rootGold)+.043,.0,1.)
        const fringe=bell((u-.213*sin(6.27*t+k*43.66))/.38)
        const light=tone*(1.-.217*u*u)*(.831+.319*fringe+.064*sin(k*13.4+t*8.6))
        const n=dye(0x996943),b=dye(0x412d24)
        const tint=thread?b.map((x,j)=>light*mix(x,n[j],glint*(.881+.21*edge))):
          [1.,1.143,1.37].map(c=>c*(.153+glint*.924)*light)
        return [...p,tint,neck(z),t]
      },{soft:thread,invert:true,spring:R(.57,1.),signed:6})
    }
  }
  // Short, soft fringes in the trough behind the cervical column
  // break the cut edge of the longer hackles. Each group trails its
  // own leader. The pigment grows out lighter along the hollow shaft.
  {
    const stream=random(867211)
    const between=(x,y)=>mix(x,y,stream())
    for(let j=0;j<88;j++){
      const a0=between(-.837,.837)
      const z0=between(-247,-158)
      const root=between(-3.41,.5)
      const reach=between(96,176)
      const height=between(11.1,18.9)-1.7*abs(a0)
      const width=between(.029,.091)
      const tip=between(-.123,.137)+.071*sin(9*a0-.017*z0)
      const wave=between(0,2*PI)
      const tone=between(.521,1.072)
      const gold=dye(stream()<.391?0xa57542:0x865e39)
      const dark=dye(0x4b3328)
      const end=between(.011,.427)
      out.grid(2,6,floor(stream()*6),(u,t)=>{
        const z=z0+reach*t
        const angle=a0*(1.-.154*t)+tip*t+u*width*elliptic(t,4.127)+.024*t*sin(.092*z+wave)
        const crown=15.9*ramp(173,246,-z)+4.17*ramp(69,171,-z)
        const depth=root+(crown+height)*ramp(.016,.626,t)-1.76*u*u+1.193*t*sin(5.3*t+wave)
        const p=contour(angle,z,depth)
        const honey=(1.-ramp(.417,.981,t)*(1.-end))*(1.-.611*abs(angle))
        const pigment=gold.map((v,k)=>mix(dark[k],v,honey)*tone*(1.-.189*u*u))
        return [...p,pigment,neck(z),t]
      },{soft:true,variant:floor(stream()*3),invert:true,spring:between(.549,.916),signed:6})
    }
  }
  // Staggered oblique scapulars from the withers down the back.
  // Sloping tips overlap dark covert roots on the two shoulders. The
  // rachis curves away from the dorsal midline as each tract opens.
  {
    const stream=random(6297193)
    const take=(x,y)=>mix(x,y,stream())
    for(const side of [-1,1])for(let j=0;j<6;j++)for(let i=0;i<12;i++){
      const f=(i+take(.021,.952))/12.
      const gap=.064+.681*f+.057*sin(.83*j+.47*i)
      const turn=.26*take(.38,1.1)*(.74+.36*f)
      const x0=gap*.71
      const width=take(.047,.113)
      const z0=-208+27.3*j+take(-11.3,12.7)+39*f
      const length=take(109,153)*(1.037-.279*f)
      const height=take(11.9,20.8)-f*1.34-.542*j
      const crown=take(.773,3.93)
      const tip=take(.0,.294)
      const phase=take(-3.14,3.14)
      const light=take(.361,1.051)
      const gold=dye(stream()<.39?0xa5774b:0x835638)
      const edge=dye(stream()<.61?0x503b30:0x3c3029)
      const emergence=(1.-j/6)*(1.-.64*f)
      out.grid(2,7,floor(6*stream()),(u,t)=>{
        const z=z0+t*length
        const angle=side*(x0+turn*ramp(.18,1.,t)+.021*t*sin(11.8*t+phase))+u*width*elliptic(t,2.29)
        const curve=.381+.619*ramp(.029,.559,t)
        const y=(height+4.47*bell((z+136)/47))*curve-1.41*u*u+crown*t*sin(t*4.7+phase)
        const p=contour(angle,z,y)
        const gleam=ramp(.471,.971,t)*.711*tip
        const shade=emergence*(.421+.36*curve)+gleam
        const ink=gold.map((v,k)=>mix(edge[k],v,shade)*light*(.893+.144*bell((u+tip)/.547)))
        return [...p,ink,neck(z),t]
      },{soft:true,invert:true,signed:6,spring:take(.293,.537),variant:floor(3*stream())})
    }
  }
  // Short loose pennaceous tufts flash into light on the upstroke.
  for(let row=0;row<389;row++){
    const a=R(-PI,PI),s=R(-93,191),span=R(43.,102.)
    const lift=R(9.53,16.717),yaw=R(-.185,.185)
    const tint=dye(r()<.557?0x443026:0x593d2d,R(.58,1.117))
    const width=R(.057,.185)
    out.grid(2,4,floor(6*r()),(u,t)=>{
      const z=min(s+t*span,278)
      const p=contour(a+width*u*elliptic(t,4)+yaw*t,z,t*lift-1.17*u*u)
      return [...p,tint,neck(z),t]
    },{soft:true,invert:true,spring:R(.53,.97),signed:5})
  }
  saddle(out)
  return out.bake()
}
