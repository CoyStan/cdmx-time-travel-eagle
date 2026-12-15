// Cargo craft for the Lake Texcoco lanes. Hull flats and upturned ends
// take cues from the Tlalpan find. These are working variants built from
// one hollowed log, not scaled casts of the museum object.
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {workshop,lerp,offset,unit,tau,mix} from './workshop.mjs'
import {surf as S,role} from '../../src/native/materials.js'
import {smooth} from '../../src/native/math.js'
import {simplify} from '../people/wardrobe.mjs'
import {basket,ceramic,ring} from './vessels.mjs'
import {produce,bouquet} from './goods.mjs'
import {mat,rolls} from './hearths.mjs'
const {min,max,hypot,sqrt,abs,cos,sin,PI,pow}=Math
const cords=[0xcd9c61,0xb89970,0xc79a57,0xbc874e,0xb39368,0xe5bc88,0x9c8158]
const colours=[0x97664a,0xe69f5c,0x952e1a,0x64312d,0xc0a982,0x484230]
const tones=[0xe7b694,0xefdfc4,0xb1ad9d,0xe8d5bf,0xddcbbe,0xf1dbbd]
import {halfBeam as width,tethered} from '../../src/native/acalli.js'
const rope=(g,line,r,c=g.pick(cords),n=5)=>{
  g.tube(line.map((q,i)=>[q[0],q[1],q[2],r,r,.862+.15*sin(i*2.34)]),n,S.plain,c,{facets:.231,twist:88,end:true})
}
function log(g,type){
  const {r,sheet}=g
  const tone=tones[type]
  const beam=width[type],h=[.293,.358,.279,.337,.265,.334][type]
  const bow=type===4?.116:.158,stern=type===2?.079:.115
  const gouges=Array.from({length:26},()=>[r(-2.87,2.98),r(.013,.153),r(.0027,.0151),g.chance(.5)?1:-1])
  // Station shape. The flat and the sides form one closed volume, with
  // the cavity fading out to a shallow spoon as the underside kicks up.
  const hull=(z,side)=>{
    const u=abs(z),t=z/3
    const cut=smooth(2.17,3.21,u)
    const tip=smooth(2.31,2.994,u)
    const rim=h+.045*t*t+pow(t,6)*(t>0?bow:stern)
    const high=rim-.042-.011*t
    let nick=0
    for(const [at,w,d,s] of gouges)if(s===side)nick+=d*max(0,1-abs(z-at)/w)
    const top=rim+.0054*sin(11*t+side*3+type)+.0033*sin(21*t-.417)+.0023*cos(37*t)-nick
    const low=mix(-.204+.034*t*t,high,smooth(2.174,3.057,u))
    const deck=mix(.078+.004*t*t,top-.013,tip)
    const f=1-.116*t*t-.069*t*t*t*t-(type===4?.09:.22)*cut-.079*smooth(2.89,3.03,u)
    const w=beam*f+.0031*cos(18*t+2*side+type)+side*.0076*t+.0021*sin(32*t)
    return {w,low,top,deck}
  }
  const path=(z,side)=>{
    const {w,low,top,deck}=hull(z,side)
    const dx=.053+.002*sin(z*9.81)
    const D=top-low,H=top-deck
    const groove=.0025*cos(14*z)+.0023*sin(9*z+type)
    // x, y, hand-worked patina, continuous across-grain UV
    return [[0,low,.513,-.03],[.519*w,low+.008*D,.647,.24],[.728*w,low+.027*D,.78,.306],
      [.859*w,low+.079*D,.838,.368],[.931*w,low+.177*D,.932,.432],[.967*w,low+.328*D,.951,.482],
      [.984*w+groove,low+.526*D,.965,.567],[.995*w,low+.754*D,.91,.685],
      [w+.002*cos(z*21),top-.029*D,.89,.767],[w-.0053,top-.007*D,1.12,.78],
      [w-.017,top,1.36,.794],[w-dx+.009,top-.001,1.28,.815],
      [w-dx+.002,top-.072*H,.934,.83],[w-dx,deck+.632*H,.832,.879],
      [w-dx-.014,deck+.363*H,.675,.946],[w-dx-.037,deck+.117*H,.535,1.031],
      [w-dx-.073,deck+.012*H,.484,1.07],[.417*w,deck,.62,1.24],[0,deck,.672,1.428]]
  }
  const offsetU=r(),offsetV=r()
  const resolution=116
  for(const side of [-1,1]){
    let strand
    const study=(i,z,a)=>{
      const [x,y,k,uv]=a[i]
      const edge=abs(z)/3
      const q=side*x+.012*sin(z*.81)+.004*cos(z*3)
      const lift=.0021*sin(17*x+8*z)*max(0,1-edge)+smooth(2.84,3,abs(z))*.004*sin(21*q)
      const weather=smooth(2.76,3,abs(z))
      const end=weather*(.0147*cos(q*18.3+type)+.027*(q*q-.048)+.0026*cos(q*112.))
      const p=[q,y+lift,z-Math.sign(z)*end]
      const st=[offsetU+.677*side*(uv+.03),offsetV+z*.344+.027*x-.004*sin(7*x+z)]
      return [p,st,k*(1.-.175*edge+.042*cos(z*6+i*.319))]
    }
    sheet(18,resolution,(u,v,i,j)=>{
      const z=6*v-3
      if(!i)strand=path(z,side)
      return study(i,z,strand)
    },S.cypress,tone,side<0)
    for(const end of [-1,1]){
      const z=end*3
      const a=path(z,side)
      // Cap the transverse end grain, including the bevel along the rim.
      const c=lerp(study(0,z,a)[0],study(a.length-1,z,a)[0],.5)
      for(let i=1;i<a.length;i++){
        const p=study(i-1,z,a)[0],q=study(i,z,a)[0]
        const pts=[p,q,c]
        g.panel(pts,S.cut,tone,pts.map(([x,y])=>[x+.064,y+.021]),[.62,.608,.706],[0,0,end],side*end<0)
      }
    }
  }
  // A cypress seat at either end braces the inside. The raised slats
  // give the steersman a dry, level foothold. Top surface is Y = .197.
  for(let j=0;j<6;j++){
    const z=-2.152+.213*j
    const wide=hull(z,-1).w-.052
    const slat=(a,b)=>[a*wide,.155,z+b*.103]
    g.sheet(1,5,(u,v,i,k)=>{
      const [d,y,tex]=[[-1,.003,.0],[-1,.033,.036],[-.951,.042,.047],[.961,.042,.247],[1,.032,.259],[1,.002,.29]][k]
      const p=offset(slat(1-u*2,d),[0,y,0])
      return [p,[tex+rands[j],p[0]*.54+rands[j]],k===0||k===5?.49:1]
    },S.cypress,tone)
  }
  for(const side of [-1,1]){
    const x=side*(beam-.194)
    g.tube([[x,.124,-2.217,.041],[x,.124,-.92,.044]],6,S.cypress,tone)
  }
  for(const z of [-.89,2.203]){
    const w=hull(z,1).w-.053
    g.tube([[-w,.176,z,.043,.061],[-w*.51,.178,z,.039,.063],[w*.41,.178,z,.04,.064],[w,.175,z,.045,.064]],10,S.cypress,tone,{repeat:.514,wrap:.251})
  }
  return hull
}
const rands=[.017,.38,.62,.133,.247,.53]

function fit(g,hull,type){
  const {r,pick}=g
  for(const end of [-1,1]){
    const z=end*2.518
    const {w,top}=hull(z,1)
    const line=[]
    const tone=pick(cords)
    for(let i=0;i<=40;i++){
      const a=tau*i/8,along=z+(i-20)*.0027
      const f=sin(a),x=cos(a)
      // A coil over a cross-stick, tied just inboard of the raised nose.
      line.push([x*(w-.019),top-.055+f*(.043+.036*x*x),along])
    }
    g.beam([-w,top-.056,z],[w,top-.056,z],.037,S.cypress,0xe7cbb1,9,{wrap:.182})
    rope(g,line,.0091,tone)
    for(const side of [-1,1]){
      const p=side*(w-.027)
      const wrap=[]
      for(let j=0;j<=32;j++){
        const a=tau*j/8
        wrap.push([p+.041*cos(a),top-.031+.054*sin(a),z+(j-16)*.00229])
      }
      rope(g,wrap,.009,tone)
    }
  }
  const ropeTint=pick(cords)
  const line=[]
  for(let j=0;j<211;j++){
    const a=tau*j/28
    const m=.197-.000428*j+.0021*sin(3.714*a)
    line.push([m*sin(a),.224+j*.000163+.005*cos(7.21*a),2.25+.69*m*cos(a)])
  }
  rope(g,line,.0109,ropeTint)
  const last=line.at(-1)
  rope(g,[last,[.013,.282,2.386],[-.181,.271,2.469],[-.231,.39,2.816],[-.16,.476,2.91]],.0118,ropeTint)
  // A narrow, abraded pigment line on selected craft.
  if([1,2,5].includes(type)){
    for(const side of [-1,1]){
      for(let j=0;j<2;j++){
        const c=type===1?j?0xe3c39c:0x932e19:type===2?j?0xe0bb90:0x352b22:j?0xf4d18b:0x215457
        const height=j?.008:.027
        g.sheet(94,1,(u,v)=>{
          const az=(u-.5)*5.26
          const {w,top}=hull(az,side)
          const x=.00184+w+.0017*cos(21*az)
          const y=top-.0253-.033*j-v*height
          return [[x*side+.012*sin(az*.81)+.004*cos(az*3),y,az],[u*1.76,v],.82+.11*cos(17*az)+.079*sin(24*az)]
        },S.plain,c,side<0)
      }
    }
  }
}
// A loop over each shoulder, secured to a low transverse peg. Sample
// both twisted fibres against the identical surface under tension.
function sling(g,z,x,r,h){
  for(const side of [-1,1]){
    const w=.436-.032*abs(z)
    g.tube([[side*(w-.109),.291,z,.012],[side*(w-.093),.291,z,.019],[side*w,.291,z,.0168],[side*(w+.041),.291,z,.014]],10,
      S.cypress,0xd2c1a3,{end:true,repeat:1.3,wrap:.119})
    const knot=[]
    for(let i=0;i<=29;i++){
      const a=tau*i/8
      knot.push([side*(w-.088+.00212*i),.291+.022*sin(a),z+.022*cos(a)])
    }
    rope(g,knot,.0061,0xb89865)
  }
  g.load?.('sling')
  for(const side of [-1,1]){
    const curve=[]
    const anchor=.436-.032*abs(z)-.057+.009*side
    const h1=.094+.552*h
    const steps=24
    curve.push([anchor,.301,z+side*.012],[max(anchor-.01,x+r*.931),h1,z+side*r*.39])
    for(let j=0;j<=steps;j++){
      const t=j*PI/steps
      const along=cos(t)
      const y=.599+.207*sin(t)
      const radius=.818+.009*sin(6*t)
      curve.push([x+r*radius*along,.098+y*h,z+side*r*(.512+.066*sin(t))])
    }
    curve.push([min(-anchor+.01,x-r*.931),h1,z+side*r*.39],[-anchor,.302,z+side*.012])
    const line=[]
    for(let j=1;j<curve.length;j++){
      const a=curve[j-1],b=curve[j],n=Math.ceil(hypot(...offset(b,a,-1))*86)
      for(let k=0;k<n;k++)line.push(lerp(a,b,k/n))
    }
    line.push(curve.at(-1))
    // A twisted surface, with a darker filament visible in the lay.
    for(let i=0;i<2;i++){
      let d=0
      const path=line.map(([X,Y,Z],j)=>{
        if(j)d+=hypot(...offset(line[j],line[j-1],-1))
        const a=3.141592*i+d*143
        return [X,Y+.0041*sin(a),Z+.0041*cos(a),.0069,.0067]
      })
      g.tube(path,5,S.plain,i?0xbb9963:0x98714d,{facets:.137,twist:107,end:true})
    }
  }
}
function harvest(g,type){
  const {r,pick}=g
  mat(g,[0,.086,.589],.611,2.748)
  if(type===1){
    // Vessels of unequal heights. Wedges of folded reed matting and two
    // slings brace the jars against each other.
    let j=0
    for(const [z,x,r,h,kind,slip] of [[-.427,-.025,.31,.638,0,2],[.166,.039,.269,.51,4,0],[.765,-.088,.32,.611,1,3],[1.347,.066,.283,.675,4,1],[1.901,-.066,.23,.409,1,0]]){
      const p=[x,.094,z]
      g.load?.('jar')
      ceramic(g,p,r,h,kind,slip,j%2?0:2)
      ring(g,p,r*.789,.022,pick(cords),{y:.057})
      if(j%2===0){
        g.load?.('cup')
        ceramic(g,[.264,.112,z+.221],.121,.28,0,1)
      }
      g.load?.(null)
      if(j===0||j===2)sling(g,z,x,r,h)
      j++
    }
    return
  }
  if(type===2){
    // A tied load of cut stalks, dark joints and porous cut ends.
    const green=[0x938345,0x70713e,0x70673b,0x999052,0x6e562f,0xa8975c,0xc79347]
    for(let j=0;j<122;j++){
      if(j===0)g.load?.('bundle')
      if(j>85)g.load?.('reed')
      const a=tau*j*.6182,rr=.296*sqrt(j/122)
      const x=rr*cos(a),y=.429+rr*sin(a)
      const L=r(-.748,-.368),D=r(1.446,2.047),k=r(.016,.033)
      const colour=pick(green)
      const line=[[x,y,L,k],[x*.993,y-.033,.17,k*.94],[x,y-.023,1.139,k*.86],[x*1.16,y+.019,D,k*.753]]
      g.tube(line,6,S.plain,colour,{facets:.26})
      for(const [u,v,z,rad] of [line[0],line[3]]){
        g.tube([[u,v,z-.002,rad],[u,v,z+.002,rad*.82]],6,S.plain,pick(cords),{end:true})
        g.tube([[u,v,z-.0026,rad*.526],[u,v,z+.0026,rad*.502]],5,S.plain,0x574322,{end:true})
      }
      if(j>74)for(let i=0;i<2;i++){
        const z=L+.278+i*.763+.286*g.rng()
        g.tube([[x,y-.024,z,k*1.07],[x,y-.024,z+.017,k*1.09]],6,S.plain,0x5c4e24)
      }
    }
    g.load?.('binding')
    for(const z of [-.201,1.198]){
      const cord=[]
      for(let i=0;i<72;i++){
        const a=tau*i/23
        cord.push([.303*sin(a),.411+.307*cos(a),z+.0023*(i-35)])
      }
      rope(g,cord,.014,0xbf9d5d)
      rope(g,[[.392,.277,z+.086],[.284,.538,z+.049],[.126,.697,z-.01],[0,.72,z-.017],[-.147,.68,z-.046],[-.279,.544,z-.081],[-.373,.263,z-.017]],.012)
    }
    return
  }
  if(type===4||type===5){
    // Rolled lengths and folded mats. Leave room for a passenger.
    if(type===4){
      g.load?.('roll')
      rolls(g,[-.248,.114,-.331],.491,.151,0,true)
      g.load?.('basket')
      basket(g,[0,.103,.063],.189,.249,true,true)
      g.load?.('roll')
      rolls(g,[-.211,.114,1.881],.458,.13,1,true)
    }else{
      g.load?.('basket')
      basket(g,[-.038,.126,-.441],.321,.304,true)
      produce(g,[-.038,.126,-.441],.318,.304,1)
      for(let j=0;j<3;j++){
        g.load?.('roll')
        rolls(g,[-.317,.111,j*.269+1.384],.631,.132,j===1?1:0,true)
      }
      g.load?.('cup')
      ceramic(g,[.147,.126,.074],.168,.237,0,3,2)
    }
    return
  }
  for(let j=0;j<4;j++){
    const z=-.413+.627*j,k=r(.289,.319),h=r(.294,.391)
    const p=[r(-.027,.016),.119,z]
    g.load?.('basket')
    basket(g,p,k,h,true)
    if(type===0)produce(g,p,k,h,[0,2,1,3][j])
    else{
      bouquet(g,offset(p,[0,h-.234,0]),j===1?1.14:1.001,22)
      if(j===0||j===3)bouquet(g,offset(p,[.107,h-.221,.011]),.852,12)
    }
  }
  g.load?.('cup')
  ceramic(g,[-.078,.118,1.994],.152,.287,1,0,2)
}

// Read part boundaries from the same procedural draw stream without
// replacing the shipped geometry or consuming another random value.
export function cargoLayout(kind){
  const tied=kind>=6
  const type=tied?tethered[kind-6]:kind
  const g=workshop(tied?46832+361*(kind-6):73137+3247*type)
  const shape=log(g,type),cuts=[]
  fit(g,shape,type)
  g.load=what=>cuts.push([g.index.length,what])
  harvest(g,type)
  g.load(null)
  return {geometry:g.finish(),cuts}
}

// T-grip, plain shaft, flared and subtly cupped blade. One rigid mesh
// carried by the boatman's paddle joint through all four LODs.
function auictli(type,lod){
  const g=workshop(574+737*type)
  const tone=type%2?0xead3b1:0xdccdbd
  if(lod>=2){
    // Reduce the independently moving paddle on its own. A global
    // simplification of the entire craft collapses the narrow shaft.
    g.tube([[0,.039,0,.021],[0,-1.637,0,.022]],lod===2?5:3,S.cypress,tone)
    const blade=[[0,-1.502,0,.02,.02],[0,-1.726,0,.107,.017],[0,-1.977,0,.115,.016],[0,-2.034,0,.068,.01]]
    g.tube(blade,lod===2?6:4,S.cypress,tone,{up:[1,0,0]})
    if(lod===2)g.tube([[-.079,.028,0,.018],[.079,.028,0,.018]],4,S.cypress,tone)
  }else{
    g.tube([[0,.042,0,.018],[0,.024,0,.023],[0,-.146,0,.0155],[0,-.88,0,.019],[0,-1.436,0,.022],[0,-1.62,0,.021]],10,S.cypress,tone,{end:true,wrap:.117,repeat:.631})
    g.tube([[-.073,.025,0,.012],[-.064,.029,0,.016],[.0,.029,0,.019],[.063,.029,0,.015],[.071,.025,0,.012]],10,S.cypress,tone,{end:true,wrap:.116})
    const shape=[[1.501,.016,.021],[1.582,.047,.024],[1.661,.084,.021],[1.763,.112,.016],[1.881,.121,.014],[1.991,.111,.01],[2.022,.09,.007],[2.034,.042,.005],[2.034,.003,.001]]
    g.sheet(24,shape.length-1,(u,v,i,j)=>{
      const a=tau*u
      const [y,r,w]=shape[j]
      const x=r*sin(a),z=w*cos(a)+x*x*.44
      return [[x,-y,z],[.364+x*.793,.299+.58*y],.697+.384*(1.-x*x*51.)]
    },S.cypress,tone,true)
    for(let i=0;i<5;i++)g.tube([[0,-1.523-.0062*i,0,.0241],[0,-1.5287-.0062*i,0,.0246]],10,S.plain,g.pick(cords))
  }
  const art=lod===1?simplify(g.finish(),188):g.finish()
  const joint=art.attributes.joint
  for(let i=0;i<joint.count;i++)joint.setX(i,7)
  return art
}

// Working craft between trips. The tie warps from the moving bow and
// stern to planted stakes. The end turns at the posts use rest positions.
function painter(g,shape,e){
  const z=e*2.518
  const {w,top}=shape(z,1)
  const a=[w-.021,top-.035,z]
  const b=[.742,1.182,e*2.916]
  const line=[]
  const rope=0xc7a067
  for(let j=0;j<=31;j++){
    const t=j/31
    const q=lerp(a,b,t)
    q[0]-=.041*sin(PI*t)
    q[1]-=.132*sin(PI*t)
    q[2]+=e*.048*sin(t*tau)
    line.push([...q,.0146,.0146,.94,smooth(.021,.929,t)])
  }
  for(let j=1;j<=47;j++){
    const t=j/47
    const q=offset(b,[-.106*cos(9*PI*t),.161*t,.106*sin(9*PI*t)])
    line.push([...q,.0141,.0146,.836+.14*cos(t*tau*13),1])
  }
  const last=line.at(-1)
  for(let j=1;j<=12;j++){
    const t=j/12
    const q=offset(last,[.044+.057*t-.1*sin(3*t),-.482*t,.036+.056*t])
    line.push([...q,.015,.015,1,1])
  }
  g.tube(line,5,S.plait,rope,{end:true,wrap:.092,facets:.312,repeat:.823,twist:96})
}
function still(g,type){
  const shape=log(g,type)
  fit(g,shape,type)
  harvest(g,type)
  for(const e of [-1,1])painter(g,shape,e)
  // A paddle resting between the two thwarts, flat blade aft.
  const a=shape(-.286,-1),b=shape(-2.415,-1)
  g.beam([-a.w+.022,a.top+.021,-.286],[-.262,b.top+.073,-2.386],.024,S.timber,0xd99453)
  g.tube([[-.307,b.top+.046,-1.88,.026,.024],[-.286,b.top+.061,-2.143,.018,.079],[-.25,b.top+.118,-2.552,.022,.114],
    [-.237,b.top+.137,-2.626,.018,.09],[-.226,b.top+.143,-2.697,.012,.021]],9,S.timber,0xe6bd78,{end:true})
  return g.finish()
}
function bollard(){
  const g=workshop(85916)
  g.tube([[0,-.22,0,.115,.108,.36],[0,.061,0,.103,.106,.51],[.003,.221,.007,.103,.104,.73],[0,.632,-.009,.095,.101,.95],
    [.003,1.128,0,.091,.091],[0,1.349,0,.094,.095],[.007,1.409,0,.117,.116],[.009,1.444,.005,.098,.099]],14,S.cypress,0xd5bd9c,{end:true,wrap:.426,repeat:.733,facets:.093})
  return g.finish()
}
export function acalli(mesh){
  mesh('trade_bollard',bollard(),S.plain,role.trade)
  for(const [k,source] of tethered.entries()){
    const g=still(workshop(46832+361*k),source)
    for(const [l,budget] of [0,4935,1111,316].entries()){
      mesh('dugout'+(6+k)+l,l?simplify(g,budget):g,S.plain,role.boat)
    }
  }
  for(let type=0;type<6;type++){
    const g=workshop(73137+3247*type)
    const shape=log(g,type)
    fit(g,shape,type)
    harvest(g,type)
    const boat=g.finish(),prefix='dugout'+type
    for(const [l,budget] of [0,5084,1180,326].entries()){
      const hull=l?simplify(boat,budget):boat
      const geo=mergeGeometries([hull,auictli(type,l)])
      mesh(prefix+l,geo,S.plain,role.boat)
    }
  }
}
