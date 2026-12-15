// All dimensions in millimetres. +s points towards the bill. Sections
// distinguish the lower cheek and the supraorbital ridge from the cranium.
import * as T from 'three'
import {cervical,collar} from './neck.mjs'
import {smooth,random} from '../../src/native/math.js'
import {surf} from '../../src/native/materials.js'
const {min,max,sqrt,cos,sin,PI,exp,abs,pow,acos}=Math
const TAU=PI*2
const lerp=(a,b,u)=>a+(b-a)*u
const vec=(x,y,z)=>new T.Vector3(x,y,z)
const col=hex=>new T.Color(hex)
const bell=x=>exp(-x*x)
const mix=(a,b,t)=>a.clone().lerp(b,t)
const clamp=(x,l=0,h=1)=>max(l,min(h,x))
const rgb=(x,y)=>col(x).multiplyScalar(y)
const purple=0x251f21
function sample(rows,z){
  let k=1
  while(k<rows.length-1&&rows[k][0]<z)k++
  const a=rows[k-1],b=rows[k],d=rows[max(0,k-2)],e=rows[min(k+1,rows.length-1)]
  const span=b[0]-a[0],t=clamp((z-a[0])/span)
  return a.slice(1).map((x,j)=>{
    const i=j+1
    return lerp(x,b[i],t*t*(3-2*t))+span*t*(1-t)*((1-t)*(b[i]-d[i])/(b[0]-d[0])-t*(e[i]-x)/(e[0]-a[0]))
  })
}
class Contour {
  grids=[];position=[];tint=[];layer=[];st=[];tri=[];normal=[];bones=[];weights=[]
  grid(across,along,id,fn){
    this.grids.push(across,along)
    const row=across+1
    for(let y=0;y<=along;y++)for(let x=0;x<=across;x++){
      const u=x/across,v=y/along
      const {p,c,uv=[u,v],n,attach=collar(p.z)}=fn(u,v,x,y)
      const i=this.position.length/3
      const {lift,reach,slope,stretch}=cervical(p.z)
      this.position.push(p.x*.001,(p.y+lift)*.001,-reach*.001)
      this.tint.push(c.r,c.g,c.b);this.layer.push(id);this.st.push(uv[0],1-uv[1])
      this.normal.push(n?vec(n.x,n.y,(n.z-slope*n.y)/stretch).normalize():null)
      this.bones.push(0,-57,0,0);this.weights.push(attach,1-attach,0,0)
      if(x&&y)this.tri.push(i-row-1,i-row,i,i-row-1,i,i-1)
    }
  }
  bake(){
    const g=new T.BufferGeometry()
    for(const [key,list,stride] of [['position',this.position,3],['color',this.tint,3],['layer',this.layer,1],
      ['uv',this.st,2],['skinIndex',this.bones,4],['skinWeight',this.weights,4]]){
      g.setAttribute(key,new T.Float32BufferAttribute(list,stride))
    }
    g.userData.grids=this.grids
    g.setIndex(this.tri)
    g.computeVertexNormals()
    for(const [i,n] of this.normal.entries())if(n)g.attributes.normal.setXYZ(i,n.x,n.y,-n.z)
    return g
  }
}
// Crown, widest latitude, cheek half-width, throat. The shallow depression
// around the orbit lets the eyelids turn in towards the cornea.
const sections=[
  [70,93,2,99,-87],[114,87,5,96,-77],[151,82,10,83,-62],
  [190,79,15,68,-54],[221,79,22,57.5,-43],[244,79,25,55,-32],
  [277,79,30,52,-21],[297,76,30,49,-15],[318,69,29,43,-10],[334,61,28,36,-7],
  [346,51,24,28,-5],[354,41,18,20,-3],[361,30,15,12,2],[366,14,12,2,10]
]
const eyeY=34,eyeS=318,eyeX=42.4
function orbital(s,y){return Math.hypot((s-eyeS)/13.7,(y-eyeY+(s-eyeS)*.118)/11.7)}
function section(s,a,raise=0){
  const [top,mid,r,base]=sample(sections,s)
  const h=cos(a)
  const y=mid+h*((h>0?top:base)*Math.sign(h)-mid*Math.sign(h))
  const d=orbital(s,y)
  const relief=-4.6*bell(d)+1.89*bell((d-1.3)/.47)
  const hollow=5.53*bell((s-360)/8.7)*bell((y-23)/8.16)
  const x=(r+relief+raise-hollow)*sin(a)
  return vec(x,y+raise*h,s)
}
function flank(sign,s,y,raise=0){
  const [top,mid,r,bot]=sample(sections,s)
  const a=sign*acos(clamp((y-mid)/(y>mid?top-mid:mid-bot),-1,1))
  return section(s,a,raise)
}
function skinNormal(s,a){
  const u=section(s,a+.012).sub(section(s,a-.012))
  const v=section(s+.87,a).sub(section(s-.87,a))
  return vec(0,0,0).crossVectors(v,u).normalize()
}
const gold=col(0x99673a),chestnut=col(0x503b2e),charcoal=col(0x272322)
function hue(s,y,a,warmth=0){
  const crown=smooth(.17,.87,cos(a)+warmth)
  const neck=smooth(331,236,s)
  const jaw=bell((s-326)/47)*bell((y+1)/21)
  const forehead=smooth(304,347,s)*smooth(36,59,y)
  const cheek=smooth(313,355,s)*bell((y-23)/17)
  const tips=neck*crown*smooth(85,238,s)
  let c=charcoal.clone().lerp(chestnut,clamp(.113+.51*neck+.21*crown))
  c.lerp(gold,clamp(.884*tips+.218*neck*warmth)).lerp(col(0x3d3532),forehead)
  c.lerp(col(0x211f1d),clamp(.59*jaw+.51*bell((orbital(s,y)-1.06)/.53)))
  c.lerp(col(0x81725f),clamp(1.04*cheek))
  return c.lerp(col(0x342420),.714*smooth(199,96,s))
}
function feather(out,nx,ny,tile,fn){
  const x=tile%6,y=Math.floor(tile/6)
  out.grid(nx,ny,surf.down,(u,v)=>{
    const w=fn(u*2-1,v)
    w.uv=[(x+.016+.968*u)/6,(y+.01+.977*v)/3]
    return w
  })
}
function groom(out,r,structural){
  const R=(a,b)=>lerp(a,b,r())
  const rand=random(863713)
  const G=(a,b)=>lerp(a,b,rand())
  out.grid(56,73,surf.covert,(u,v)=>{
    const s=lerp(112,365,v),angle=u*TAU
    const p=section(s,angle)
    return {p,c:hue(s,p.y,angle).multiplyScalar(.56),n:skinNormal(s,angle),uv:[s*.04,angle*2.46]}
  })
  // Overlapping down on the cranium, slender windswept nape, and very
  // short plumes at the lores and jaw. Bias the flow around the socket.
  for(let row=0;row<24;row++){
    const s0=359-row*(row<8?6.41:11.16)+(row<8?0:38)
    const count=row<5?56:row<11?74:row<16?57:47
    for(let j=0;j<count;j++){
      const angle=(j+.5*(row%2)+R(-.41,.38))*TAU/count
      const s=s0+R(-3.6,3.6)
      const h=cos(angle)
      const nape=smooth(337,279,s)
      const length=R(.71,1.25)*(19+27*nape+38*max(0,h)*nape)
      const w=R(.071,.129)*(1.18+.26*nape)
      const d=orbital(s,section(s,angle).y)
      if(d<.774)continue
      const yaw=R(-.23,.23)
      const tone=R(.679,1.42),honey=R(-.28,.19)
      const tile=Math.floor(6*r())+(s>320?0:h>.26?12:6)
      const fluid=R(.6,1.09)
      // The socket and compressed coat define the gameplay hull. The
      // lighter distal portion of each tuft lies over its neighbours.
      if(structural){
        feather(out,2,5,tile,(x,t)=>{
          const z=max(74,s-t*length)
          const a=angle+yaw*t*t+x*w*(1-.79*t**2.6)
          const q=orbital(z,section(z,a).y)
          const lift=fluid*(1.54+1.236*t+nape*(1.08+9.77*t))*(1-.32*x*x)
          return {p:section(z,a,lerp(-6,lift,smooth(.913,1.31,q))),c:charcoal}
        })
        continue
      }
      // Flow over the superciliary ridge and below the orbital ring.
      // At the throat the barbs lie flatter, in the nape they rise
      // into pointed hackles. Keep angles continuous across each tuft.
      const drift=.093*nape*sin(angle*2.1+1.073)+.056*sin(2*angle+.021*s)
      const flow=.47*yaw+drift*(1.11+.137*h)
      const curl=G(-.137,.137)
      const wave=G(-PI,PI)
      const rake=G(-.184,.137)
      const glare=smooth(.491,.98,h)*nape
      const shoulder=1.-smooth(112,194,s-length)
      const size=length*lerp(.997-.037*glare,1.,shoulder)
      const tilt=G(-1.24,1.24)
      const arch=G(.47,.993)
      function point(x,t,up=0){
        const z=max(74,s-t*size)
        const width=w*(1.-(.297+.172*glare)*t*t)*(.893+.148*sin(PI*t)+rake*x)
        // The collar settles onto the upper back, keeping contact with
        // the mantle as the neck turns. Preserve its outer envelope.
        const a=angle+lerp(flow,yaw,shoulder)*t*t+x*width+curl*t*(1.-t)
        const q=orbital(z,section(z,a).y)
        const clearance=smooth(.867,1.39,q)
        const roll=(1.-.18*x*x)*(.376+.624*smooth(.048,.741,t))
        const flare=tilt*x*t+.86*sin(PI*t)*(1.-x*x)+.67*sin(wave+6.61*t)*t
        const drape=fluid*(1.54+1.236*t+nape*(1.08+9.77*t))*(1.-.32*x*x)
        const lift=lerp(fluid*(2.48+nape*(2.11+7.799*arch*t))*roll+flare,drape,shoulder*t**2)
        const p=section(z,a,lerp(-4.74,lift+up,clearance))
        const normal=crossFlow(a,x,t)
        const n=skinNormal(z,a).add(normal).normalize()
        return {p,n,a,z}
      }
      function crossFlow(a,x,t){
        const swing=.099*x+.054*tilt+.039*sin(7.1*t+wave)
        return vec(swing*cos(a),-swing*sin(a),.013+.061*t)
      }
      function colour(z,y,a,x,t){
        const level=(.557+.432*tone)*(.597+.411*t)*(.992-.167*x*x)
        const warmth=glare*(.541+.459*t)
        const c=hue(z,y,a,honey*.39)
        const glint=smooth(.581,.934,t)*(.104+.24*glare)
        const shaft=bell((x+.28*sin(5*t+wave))/.268)
        c.lerp(gold,clamp(.071*warmth+.113*shaft*glint))
        c.lerp(chestnut,.263*glare*(1.-.64*t))
        const straw=glare*bell((x+.131*cos(t*3.71+wave))/.407)*smooth(.356,.893,t)
        const ash=glare*(.5+.5*sin(wave))*(1.-smooth(.419,.978,t))
        c.lerp(col(0xb29157),.169*straw).lerp(chestnut,.368*ash)
        return c.multiplyScalar(level*(1.+.321*shaft+.122*glint)*(.936-.176*glare))
      }
      feather(out,4,7,tile,(x,t)=>{
        const {p,n,a,z}=point(x,t)
        return {p,n,c:colour(z,p.y,a,x,t)}
      })
      // Loose filaments emerge from the web at different distances.
      // Physical ribbons pick up the grazing sun even edge-on. Share
      // their flow with the parent and narrow to a real free tip.
      const strands=Math.floor(G(1.65,4.06)+1.44*glare)
      for(let l=0;l<strands;l++){
        const start=G(.187,.687),end=G(.898,1.178)
        const root=G(-.38,.43),edge=G(.493,1.314)*(rand()<.5?-1:1)
        const width=G(.019,.074)
        const height=G(.533,1.943)*(1.+.713*nape)
        const fine=G(.79,1.247)
        const glitter=G(.31,1.711)
        out.grid(1,4,surf.covert,(u,t)=>{
          const length=lerp(start,end,t)
          const x=lerp(root,edge,t**fine)+width*(u-.5)*(1.-.967*t**1.81)
          const {p,n,a,z}=point(x,length,height*(t+.341*sin(t*PI))-.417*(1.-t))
          const c=colour(z,p.y,a,x,length).multiplyScalar(glitter*(.861+.127*t))
          return {p,n,c}
        })
      }
    }
  }
}

function eye(out,side,r){
  const R=(a,b)=>lerp(a,b,r())
  // Corneal pole, tangent towards the beak, vertical through iris.
  const normal=vec(.893*side,.032,.448).normalize()
  const tangent=vec(-.448*side,0,.893).normalize()
  const up=vec(-.0286*side,.99949,-.01433)
  const center=vec((eyeX-.49)*side,eyeY+.22,eyeS)
  const globe=(u,v,h)=>center.clone().addScaledVector(tangent,u).addScaledVector(up,v).addScaledVector(normal,h)
  const opening=(t,k)=>{
    const top=sin(t)>0,h=clamp(sin(t),0,1)
    const u=cos(t)*(10.29+4.97*k)
    const shelf=top?5.21+.58*h+.87*max(0,-cos(t)):9.44
    const v=sin(t)*(shelf+5.48*k)-u*(.334-.098*k)
    return [u,v,h]
  }
  // Fit the projecting cornea to the tilted palpebral fissure. Extending
  // the entire globe under the eyelid can break through the cheek when
  // the nictitating membrane closes.
  out.grid(64,18,surf.cornea,(u,v)=>{
    const [a,b]=opening(u*TAU,.158)
    const x=a*v,y=b*v
    const sag=1.06+sqrt(15.1**2-x*x-y*y)-10.34
    const n=normal.clone().multiplyScalar(sag+9.28).addScaledVector(tangent,x).addScaledVector(up,y).normalize()
    return {p:globe(x,y,sag),c:col(0xffffff),n,uv:[x/9.54,y/9.54]}
  })
  const eyelid=(t,k)=>{
    const [u,v,h]=opening(t,k)
    const sag=1.06+sqrt(max(0,15.1**2-u*u-v*v))-10.34
    const skin=flank(side,eyeS+u*.899,eyeY+v,-1.171)
    const fold=bell((k-.104)/.09)*.248-.33*bell((k-.246)/.081)
    const speck=.064*sin(t*47+k*2.41)+.087*sin(32*t+.92*sin(t*1.6)+k*.72)
    const p=globe(u,v,sag+.326+1.627*sin(k*PI)+1.04*h+fold+speck)
    return mix(p,skin,smooth(.316,.984,k))
  }
  out.grid(106,22,surf.horn,(u,v)=>{
    const a=u*TAU
    const p=eyelid(a,v)
    const pale=col(0x6b5946).lerp(col(0x4b3a2a),smooth(-.3,.84,sin(a)))
    const color=col(0x1a1111).lerp(pale,smooth(.104,.539,v)).lerp(col(0x291f17),smooth(.47,.89,v))
    const crease=1.-.55*bell((v-.227)/.064)
    return {p,c:color.multiplyScalar(R(.78,1.139)*crease),uv:[280+u*63.4,v*4.5]}
  })
  // The upper orbit projects over the eye as a shaded shelf. Blend the
  // ridge back into the cranium behind the ear coverts.
  const ridge=(u,v)=>{
    const a=lerp(0,PI,u)
    const lip=eyelid(a,.34)
    const s=eyeS+cos(a)*(10.86+14.64*v)
    const y=eyeY-.146*(s-eyeS)+sin(a)*(7.36+8.26*v)+2.1*v
    const end=flank(side,s,y,-2.3)
    const weight=sin(a)**.89
    const offset=(4.315*weight-.863)*(1-.271*v)*sin(.53+v*PI*.826)
    return mix(lip,end,smooth(0,1,v)).add(vec(side*offset,1.59*weight*sin(v*PI),0))
  }
  out.grid(44,12,surf.covert,(u,v)=>{
    const p=ridge(u,v)
    const c=col(0x211a14).lerp(col(0x7d5f41),v).multiplyScalar(R(.68,1.37))
    return {p,c,uv:[u*4,v]}
  })
  for(let i=0;i<143;i++){
    const root=R(.052,.91),a=R(.16,.94),span=R(.031,.192)
    const tone=R(.73,1.81)
    const length=R(.11,.49)
    const tile=Math.floor(r()*6)
    feather(out,2,3,tile,(x,t)=>{
      const p=ridge(clamp(root+t*span),clamp(a+length*t+x*.115))
      p.x+=side*(.392+.78*t)
      const n=vec(side*.87,.39+a*.719,cos(root*PI)*.449).normalize()
      return {p,c:rgb(0x523d2d,tone*(.719+.216*t)),n}
    })
  }
  // A single curved line of very sparse, tapering bristles on the
  // orbital rim, with shorter fibres over the nasal corner.
  for(let j=0;j<79;j++){
    const angle=(j+R(.019,.948))*PI/79
    const reach=R(1.04,2.98)*(.619+.381*sin(angle))
    const spin=R(-.07,.03),drift=R(-1.8,.47)
    const width=R(.071,.179)
    const c=rgb(0x372d22,R(.33,1.34))
    const start=eyelid(angle,R(.16,.271))
    out.grid(1,4,surf.covert,(x,v)=>{
      const o=angle+spin*v*.83
      const p=start.clone().addScaledVector(normal,v*reach)
        .addScaledVector(up,sin(o)*(.89*v*v-.71*v))
        .addScaledVector(tangent,drift*v+(x-.5)*width*(1.-.96*v))
      const n=vec(side*.569,.619+.26*v,cos(o)*.4).normalize()
      return {p,c,n}
    })
  }
  // Short facial filaments around the lower lid and in the lores.
  for(let k=0;k<439;k++){
    const a=R(-3.18,.18)
    const v=R(.389,.795)
    const root=eyelid(a,v)
    const front=smooth(.29,.844,cos(a))
    const shift=R(-7.69,-3.5)+front*R(9.03,14.7),drop=R(-3.81,.79)+sin(a)*2.4
    const thickness=R(.079,.246)
    const pale=smooth(-.73,.137,cos(a))
    const tone=col(0x372a20).lerp(col(0x837765),pale*.73).multiplyScalar(R(.49,1.04))
    const n=vec(side*.936,-.146,.323).normalize()
    const dest=flank(side,root.z+shift,root.y+drop,R(3.21,4.86))
    out.grid(1,3,surf.covert,(x,t)=>{
      const p=mix(root,dest,t)
      p.x+=side*(.267+.891*sin(t*PI))
      const w=thickness*(x-.5)*(1-.995*t)
      p.y+=w*cos(a);p.z-=w*sin(a)
      return {p,c:tone,n}
    })
  }
  // Small hooked feathers break up the rim along the ear and lores.
  for(let j=0;j<174;j++){
    const angle=R(-3.62,.36),medial=cos(angle)>.47
    const radius=R(.46,.91)
    const hue=medial?0x766049:0x3e3027
    const c=rgb(hue,R(.41,1.217))
    const shift=(medial?1:-1)*R(4.89,9.16),drop=sin(angle)*R(3.,7.32)
    const width=R(.042,.137),bulge=R(2.19,4.52)
    const n=vec(side*.94,sin(angle)*.217,.318+cos(angle)*.22).normalize()
    feather(out,2,4,Math.floor(r()*6),(x,v)=>{
      const root=eyelid(angle+width*x,radius)
      const dest=flank(side,root.z+shift,root.y+drop,bulge)
      const p=mix(root,dest,v)
      p.x+=side*(.734*sin(v*PI)-.152*x*x+.381)
      return {p,n,c}
    })
  }
}

// Upper and lower tomia meet on the dark curve of the gape. The hook
// doubles back behind the leading edge. Sections use an arc parameter
// rather than horizontal position to retain the thin cutting tip.
const bill=[
  // arc, centre S, half width, lower Y, crown Y, offset of crown towards front
  [0,327,24,6.8,33,4],[14,340,27,6,45,4],[21,347,24.8,5.4,47,2],
  [32,357,21.37,4.76,43.68,2.8],[40,365,19.53,4.5,40.55,3.23],
  [48,373,17.45,5.19,36.61,4.38],[53,378,16.48,4.95,33.85,5.76],
  [61,384,14.36,2.47,29.77,8.9],[69,391,11.41,.57,24.61,11.24],
  [76,397,8.27,-.89,18,12.82],[82,401,6.34,-3.21,10.44,13.14],
  [89,403.6,4.57,-9.48,1.32,11.78],[94,403.44,3.01,-14.77,-8,9.32],
  [101,400.8,.119,-25.51,-25.36,.174]
]
const lower=[
  [0,330,21.5,-12.1,5.6],[14,342,22.8,-9.33,4.94],[22,351,21.41,-8,4.14],
  [35,362,17.26,-8.01,3.26],[49,374,14.67,-10.79,3.73],[62,385,12.3,-11.19,1.19],
  [71,392,9.42,-10.04,-.77],[76,397,6.89,-7.43,-2.38],[82,401,.72,-5.36,-4.96]
]
function culmen(arc,u,dent=true){
  const [s,w,base,crown,hook]=sample(bill,arc)
  const h=cos(u),k=Math.max(0,h)**1.41
  const width=w*sin(u)*(1-.048*k+.066*sin(u*2)**2)*(1-.127*bell((arc-32)/8)*bell((h-.42)/.35))
  const p=vec(width,lerp(base,crown,k),s+hook*k)
  if(dent){
    const v=nares(p)
    // Displace along the normal and turn the aperture forward. Concentrate
    // the mesh here so the narrow shelf can fold under the swollen cere.
    const q=3.81*(1.-smooth(.42,1.04,v))-.78*bell((v-1.17)*3.3)
    const lift=bell((arc-39.+.08*(p.y-16))/1.67)*bell((p.y-23)/19)*.493
    p.x-=Math.sign(width)*(q-lift)*smooth(0,7,abs(width))
    p.y-=q*.339-.63*lift
    p.z-=q*.293
  }
  return p
}
function nares(p){
  const z=p.z-362.02,y=p.y-23.77
  return Math.hypot((z+.427*y)/6.39,(y-.473*z+.043*z*z)/2.56)
}
function paintHorn(p,upper=true,hole=10){
  const light=smooth(-6,39,p.y)
  const edge=p.z+.339*p.y-7.762*bell((p.y-8)/11)+3.04*sin(.098*p.y-.74)+.937*sin(.34*p.y+.137*p.z)
  const cere=upper?smooth(382.1,372.14,edge):smooth(385.1,361.96,p.z+1.44*p.y)
  const dark=smooth(378,408,p.z-.253*p.y)
  let c=col(upper?0x424958:0x333641)
  c.lerp(col(0x8190a1),light*.46)
    .lerp(col(0x0e1018),.849*dark).lerp(col(0x0b0d13),.681*smooth(-1,-21,p.y))
  const olive=col(upper?0xa46616:0x7e5b34).lerp(col(0xe7aa32),smooth(359,374,p.z)*(.51+.43*light))
  olive.lerp(col(0x967038),.42*smooth(18,6,p.y))
  c.lerp(olive,cere).lerp(col(0x61411c),.397*bell((edge-379.)/1.79)*+upper)
  if(upper){
    c.lerp(col(0xe5b54e),.481*bell((hole-1.126)*3)*smooth(3,13,abs(p.x)))
    c.lerp(col(0x130a06),smooth(1.031,.68,hole))
  }
  return c
}
function beak(out,r){
  out.grid(120,146,surf.horn,(u,v)=>{
    let s=v*101+3.27*sin(v*TAU+.88)*sin(v*PI),a=(u-.5)*PI
    s-=.72*(s-35.26)*bell((s-35.26)/12.62)*smooth(0,5,s)
    a-=.72*(a-.912*Math.sign(a))*bell((abs(a)-.912)/.311)*smooth(.0,.18,abs(a))*smooth(PI/2,1.42,abs(a))
    const hole=nares(culmen(s,a,false))
    const p=culmen(s,a)
    const c=paintHorn(p,true,hole).multiplyScalar(lerp(.51,1,smooth(.002,.054,min(u,1-u))))
    c.lerp(col(0x4d351b),.779*smooth(365,341,p.z)*smooth(16,25,p.y))
    return {p,c,uv:[s+24,a*21.4]}
  })
  cuttingEdge(out)
  lowerJaw(out,r)
}
function cuttingEdge(out){
  // Cupped underside of the hook.
  out.grid(16,67,surf.horn,(u,v)=>{
    const [s,w,y]=sample(bill,101*v)
    const p=vec((2*u-1)*w,y-.31*sin(u*PI),s)
    return {p,c:rgb(0x261f1b,lerp(.28,1,v))}
  })
}
function lowerJaw(out,r){
  out.grid(32,58,surf.horn,(u,v)=>{
    const [s,w,y,hi]=sample(lower,v*82),a=(u-.5)*PI
    const p=vec(w*sin(a)*lerp(1.089,1,smooth(345,371,s)),lerp(hi+.627,y,cos(a)**.774),s)
    return {p,c:paintHorn(p,false),uv:[v*82+160,a*17.]}
  })
  out.grid(14,59,surf.horn,(u,v)=>{
    const [s,w,y,hi]=sample(lower,v*82)
    return {p:vec(w*(u*2-1),hi+sin(PI*u)*4.75,s),c:col(0x140e10)}
  })
  for(const side of [-1,1]){
    // Fleshy corners of the gape.
    out.grid(18,49,surf.horn,(u,t)=>{
      const s=lerp(314,359,t)
      const fade=smooth(0,.17,t)*(1-.673*smooth(.66,1,t))
      const mid=lerp(8.71,4.71,t)-.575*sin(t*PI)
      const v=(2*u-1)
      const y=mid+v*(.26+2.14*fade)
      const p=flank(side,s,y,(2.1+2.74*fade-2.16*v*v)*smooth(.02,.112,t))
      const width=22.61+2.14*bell((s-349)/6)-3.1*smooth(351,359,s)
      p.x=lerp(p.x,width*side,smooth(.557,1,t))
      const c=col(0xc38728).lerp(col(0x5d3d24),smooth(.4,.93,abs(v))).multiplyScalar((v<0?.671:1.06)*(.81+r()*.281))
      c.lerp(col(0x1e120b),1-smooth(.019,.239,abs(v)))
      return {p,c,uv:[380+t*45,v*2.8]}
    })
    // Short pale rictal bristles soften the contour at the cere.
    for(let i=0;i<523;i++){
      const s=325+r()*28.6,y=r()<.186?6.7-r()*11:9.8+28.94*r()
      if(orbital(s,y)<1.27)continue
      const x=r()*2.13+1.82,z=2.84+r()*9.34,dy=-r()*5.74+2.61
      const tone=rgb(r()<.164?0xa1927f:y>17?0x4a4137:0x524132,.413+r()*.643)
      const width=.082+.24*r(),bow=r()*1.64-.819
      const n=vec(side*.79,.07,.61)
      out.grid(1,4,surf.covert,(u,t)=>{
        const p=flank(side,s+t*z,y+t*dy+(u-.5)*width*(1-.99*t)+bow*sin(t*PI),x+t*1.76+.49*sin(t*PI))
        return {p,c:tone,n}
      })
    }
  }
}
export function portrait(structural=false){
  const face=new Contour(),r=random(8182)
  groom(face,r,structural)
  if(structural){
    // Keep the same sampling of the outer hook and nape. The eyelids,
    // cere and lower jaw lie entirely inside these support planes.
    face.grid(98,124,surf.horn,(u,v)=>{
      const s=v*101+3.27*sin(v*TAU+.88)*sin(v*PI)
      return {p:culmen(s,(u-.5)*PI,false),c:charcoal}
    })
    cuttingEdge(face)
    return face.bake()
  }
  eye(face,-1,r);eye(face,1,r)
  beak(face,r)
  return face.bake()
}
