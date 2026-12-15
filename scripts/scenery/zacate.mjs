// Grass roofs, in metres. Four slopes are fitted to each other at the hips.
// The load-bearing roof and the near courses have matching profiles. Keep
// the loose ends in a separate mesh so they can thin out during a climb.
import {workshop,tau,offset,sub,lerp,mix,unit,cross,scale,colors} from './workshop.mjs'
import {surf as S,role} from '../../src/native/materials.js'
const {min,max,abs,sin,cos,PI,round,floor,ceil,hypot}=Math
const white=0xffffff
const dry=[0xfff6dd,0xe8ebdc,0xf8fbef,0xffeddb,0xfffdee,0xefedd7]
const poles=[0xc9b28e,0xa88861,0x87715e,0xa78e73]
const cord=[0xab8763,0xd1b583,0x9d7049,0x916740]
const directions=[[1,0],[0,1],[-1,0],[0,-1]]
const wave=(a,phase)=>sin(a*.951+phase)*.52+cos(a*1.95-phase*.618)*.33+sin(a*5.91+.24*phase)*.15

// A curved, tapered spray. The upper, buried end is wide and fixed. The
// free tips of a whole handful move a little together in the breeze.
function whisk(g,a,b,width,n,tx,w,shade,flex,phase,bendAt){
  const mid=bendAt?lerp(bendAt,lerp(a,b,.54),.384):offset(lerp(a,b,.568),n,.002+.034*hypot(...sub(a,b)))
  const bend=offset(n,tx,.268*sin(phase))
  const d=unit(bend)
  const u=floor(phase*7.13)
  // Each bunch has its own growth axis. The packed UV rectangle holds
  // a stable ID and fibre coordinates, for both the light and eye.
  const ribbon=(p,width,v,gain,flex,face)=>{
    const left=offset(p,tx,-width),right=offset(p,tx,width)
    const k=g.point(left,face,[u+.001,1-v],S.fringe,w,shade*gain,flex)
    g.point(right,face,[u+.999,1-v],S.fringe,w,shade*gain*.983,flex)
    return k
  }
  const k=ribbon(a,width*.732,0,.592,0,d)
  ribbon(mid,width,.549,1.,flex*.31,d)
  ribbon(b,width*1.044,1.,.872,flex,unit(offset(d,tx,.31*cos(u))))
  g.index.push(k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4,k+4,k+3,k+5)
}

function slope(style,face,roof,loose,near,A,B,sheaves){
  const [c,s]=directions[face]
  const X=face%2?2.7:5,Z=face%2?5:2.7
  const a=face%2?B:A,b=face%2?A:B
  const {r:random,pick}=colors(5221+style*9787+face*581)
  const tx=[c,0,-s]
  const out=[s,0,c]
  const normal=unit([s*2.3,Z-b,c*2.3])
  const len=hypot(2.3,Z-b)
  const seed=random(0,15)
  const at=(q,t,h=0,deep=0)=>{
    const x=q*mix(X,a,t),z=mix(Z,b,t)+deep
    const sag=sin(t*PI)
    const crown=(1-q*q)*sag
    // A loaded rafter takes a permanent set. Keep the hip endpoints
    // closed by applying the deflection in a common roof frame.
    const rx=c*x+s*z,rz=c*z-s*x
    const load=.067*wave(rx*1.174+rz*.417,style+.74)*(.731+.269*sag)
    const skirt=.049*(1-q*q)*wave(x*2.89,seed)*(1.-t)**3
    const y=2.3*t-(.131+.029*style)*sag-.061*crown+.026*wave(3.52*x+4.*t,seed)*crown
    return [rx,y+h+load+skirt,rz]
  }
  // A dim underside behind the rafter heels. Edge heights on adjacent
  // slopes share the same curve so the shadows can close at the corners.
  roof.sheet(near?11:3,3,(u,v)=>[at(2*u-1,v,-.129+.097*v),[u*X,v*len*.67],.47],S.timber,0xe1c599,true)
  roof.beam(at(-.987,.019,-.148),at(.987,.019,-.148),.077,S.timber,pick(poles),near?8:5)
  if(near){
    const {r}=roof
    const count=ceil(2*X/r(.362,.584))
    for(let j=0;j<count;j++){
      const q=(j+.5)*2/count-1
      const shift=r(.016,.063)
      roof.beam(at(q,-.022+shift*.25,-.138),at(q,.294,-.169),r(.034,.056),S.timber,pick(poles),6)
    }
    for(const t of [.055,.128]){
      roof.beam(at(-1,t,-.119),at(1,t,-.127),.036,S.cypress,0xc4a989,5)
    }
  }

  // The binding rods follow the edge of each course. The spaces between
  // ties deflect a little independently. Retain those larger undulations
  // on the coarser mesh but drop the individual sheaves.
  const layers=[[-.004,.314,.726,1.],[-.002,.461,1.],[-.005,.237,.547,.734,1.]][style]
  for(let j=0;j<layers.length-1;j++){
    const {r}=colors(11927+style*779+face*43+j*8111)
    const lo=layers[j],hi=layers[j+1]
    const span=mix(X,a,lo)
    const bundles=max(3,round(2*span/r(.177,.312)))
    const seed0=seed+5.318*j
    const u0=r(1,4),v0=r(2,4)
    const shift=r(.078,.264)*.37
    const wet=r(.818,1.017)
    const run=lo+hi
    const curve=(q,t)=>.024*wave(q*X*2.31+.83*t,seed)+.016*wave(q*X*4.146+4.82*t,seed0)+
      .047*(1.-q*q)*wave(q*X*.69+3.17*t,seed0)
    const station=(u,v)=>{
      const q=2*u-1
      const phase=u*bundles+shift+.148*wave(q*span*4.7+v*1.9,seed0)+.297*sin(v*2.7+q*6.17)+.163*wave(q*span*1.72,seed)
      const scallop=.5+.5*sin(phase*tau)
      const drift=wave(11.3*q*span+v,seed0)
      const L=lo+(j===0?.433:.816)*curve(q,lo)
      const H=hi+(j===layers.length-2?.164:.87)*curve(q,hi)
      const t=mix(L,H+(j===layers.length-2?.022:.053),v)+(.0193*(.44-scallop)+drift*.0117)*(1-v)**2
      const melt=1-v
      const rise=.059+.041*melt**1.47+.013*j+.022*drift+.024*wave(1.87*q*span,seed)
      const crown=(.004+.009*melt)*scallop
      const depth=melt*(.031*scallop+.051+.028*drift)
      const point=at(q,t,rise+crown,depth)
      const band=wave(7.36*q*span,seed0)+.43*wave(21.28*q*span,seed0)
      const age=wave(q*span*1.17+2.77*v,seed0+5)
      const colour=wet*(1.031+band*.123+.036*scallop-.133*v**4+.127*age)
      return {point,t,q,colour}
    }
    const nx=near?bundles*4:max(2,round(.521*bundles))
    const ny=near?6:2
    function fiberUV(u,v){
      // The scan runs down the slope. Match the width of the straw
      // between courses instead of stretching it toward the apex.
      return [u0+(2*u-1)*mix(span,mix(X,a,hi),v*.22)*.567,v0+v*len*(hi-lo+.026)*.804]
    }
    roof.sheet(nx,ny,(u,v)=>{
      const {point,colour}=station(u,v)
      return [point,fiberUV(u,v),colour*1.086]
    },S.reed,white)
    roof.sheet(nx,near?3:1,(u,v)=>{
      const {point,t,q,colour}=station(u,0)
      const inner=at(q,t,j?-.068:-.113,j?-.086:-.034)
      const edge=offset(lerp(inner,point,v),out,-.029*sin(v*PI))
      const [x,y]=fiberUV(u,0)
      return [edge,[x,y-(1-v)*(j?.208:.31)],(.263+.667*v*v)*colour]
    },S.reed,0xffecd7)
    if(!near)continue

    // Whole handfuls carry the irregular silhouette after the individual
    // splinters have dropped out. Tie them partway up each course. Some
    // long tongues of thatch spill over its edge onto the next slope.
    {
      const {r,pick}=colors(77911+face*1549+style*1517+41*j)
      const count=ceil(2*span*(j?9.23:12.51))
      const blond=[0xfff2cf,0xfae9b8,0xffefbf,0xffebd3,0xffffed,0xe3ca9f]
      for(let i=0;i<count;i++){
        const u=(i+r(.151,.946))/count
        const gain=r(.923,1.547)
        const t=wave(span*u*16.,seed0+2.)
        const long=r()<.167+max(0,.172*t)
        const alpha=r(.23,.78)
        const spread=r(.039,.079)*(1.+.32*t)
        const q=station(u,0)
        const tail=r(.046,.116)+(long?r(.089,.187):0)
        const along=(u*2.-1.)*(X-a)*tail/(Z-b)
        const drift=(t*.063+r(-.029,.043))
        const middle=offset(offset(q.point,normal,r(.032,.076)),tx,-.493*drift)
        const tip=offset(offset(q.point,out,tail),tx,along+drift)
        tip[1]-=tail*2.3/(Z-b)+r(.02,.083)
        const bed=station(u,r(.241,.777)).point
        bed[1]-=r(.014,.059)
        whisk(sheaves,bed,tip,spread,normal,tx,pick(blond),q.colour*gain,alpha,r(1,53),middle)
        if(!j||long||i%4===0){
          const low=offset(offset(tip,tx,r(-.047,.078)),out,-r(.013,.066))
          low[1]-=r(.013,.149)
          const start=offset(q.point,normal,-.041)
          whisk(sheaves,start,low,spread*1.343,unit(offset(out,normal,.36)),tx,pick(blond),gain*.731,alpha,r(2,31))
        }
        // Loose grass crossing a course, at its natural rake, well away
        // from the lower edge. Vary the blade lengths and lateral drift.
        const rise=r(.017,.594)
        const upper=station(u,min(.984,rise+r(.197,.473))).point
        const toe=offset(station(u,rise).point,normal,r(.007,.064))
        const elbow=offset(station(u,rise+.137).point,normal,r(.021,.053))
        upper[1]-=.018
        whisk(sheaves,upper,offset(toe,tx,drift*.627),spread*.67,normal,tx,pick(blond),gain*.953,.127,r(3,71),elbow)
      }
    }

    // Exposed stalks lean the same way as their bundle. A comb of bent
    // fragments hangs below the cut edge. A few longer stems thread back
    // into the surface, catching light well above the darker cut section.
    const f=loose
    const num=ceil(2*span*(j?31.1:51.6))
    for(let k=0;k<num;k++){
      const u=(k+r(.008,.999))/num
      const line=station(u,0),w=f.pick(dry)
      const phase=r(1,27),drift=wave(6.*u*span,seed0)
      const unbound=r()<.078
      const flair=r(.049,.112)+(j?.019:.047)+(unbound?r(.034,.139):0)
      const along=(u*2-1)*(X-a)*flair/(Z-b)
      const lean=along+.024*drift+r(-.022,.026)*(unbound?3.67:1)
      const delta=r(.007,.032),length=r(.68,1.073)
      const brush=offset(offset(line.point,out,flair),tx,lean)
      const fall=flair*length*2.3/(Z-b)+r(.023,.091)+.023*drift
      brush[1]-=fall
      const root=station(u,r(.146,.297)).point
      root[1]-=r(.012,.029)
      const knuckle=offset(offset(line.point,normal,delta+.013),tx,r(-.005,.005))
      const width=r(.013,.032)
      whisk(f,root,brush,width,normal,tx,w,line.colour*r(.799,1.256),r(.168,.557),phase,knuckle)
      // Protect the undersides. A second, darker, broken fan hangs over
      // the cuts in the stems and the shadows below the supporting rod.
      if(!j||k%2===0){
        const p=offset(offset(brush,tx,r(-.025,.019)),out,-r(.02,.053))
        p[1]-=r(.029,.11)
        const base=offset(line.point,out,-.041)
        base[1]-=r(.061,.093)
        whisk(f,base,p,width*1.09,unit(offset(out,normal,.71)),tx,pick(dry),line.colour*r(.672,1.14),r(.317,1.),r(1,36))
      }
      if(k%4===1){
        const v=r(.085,.56)
        const high=station(u,v+r(.156,.37)).point
        high[1]-=.01
        const tip=offset(station(u,v).point,tx,.012*drift)
        tip[1]+=r(-.002,.011)
        whisk(f,high,tip,width*.47,normal,tx,w,line.colour*r(.836,1.34),r(.217,.468),r(1,35))
      }
      if(k%2===0){
        const p=offset(brush,tx,r(-.035,.035))
        p[1]-=r(.014,.096)
        const b=offset(line.point,out,r(-.017,.024))
        whisk(f,b,p,width*.312,normal,tx,pick(dry),line.colour*r(1.,1.58),.573,r(2,32))
      }
    }
  }
  // Split battens pegged through the weather side. Follow the bend in
  // the sheaves, and let some poles run past their final knot.
  if(style!==2&&(style===1||face===3)){
    const {r,pick}=colors(1152583+face*228+style*781)
    for(const t of (style===1?[.163,.622]:[.389])){
      const end=.952-r()*.046
      const len=2*mix(X,a,t)
      const n=near?max(7,ceil(len*3.14)):max(3,ceil(len*.71))
      const phase=r(1,5)
      const tie=u=>at(mix(-end,end,u),t+.008*wave(u*10,phase),.122+.022*wave(u*13,phase),.047)
      const line=[]
      for(let i=0;i<=n;i++)line.push([...tie(i/n),.026+.004*wave(i,phase)])
      roof.tube(line,near?6:3,S.timber,pick(poles),{end:true,repeat:.73,wrap:.181})
      if(near)for(let i=0;i<len*.957;i++){
        const p=tie((i+.482)/(len*.957+.243))
        for(let j=0;j<3;j++){
          const b=offset(offset(p,tx,.009*(j-1)),normal,.032)
          const u=unit(cross(normal,tx))
          const start=offset(offset(b,u,-.081),normal,-.133)
          const stop=offset(offset(b,u,.082),normal,-.156)
          roof.tube([[...start,.007],[...offset(b,u,-.019),.007],[...offset(b,u,.022),.007],[...stop,.007]],4,S.timber,pick(cord),{wrap:.132})
        }
      }
    }
  }
  // The final sheaves are doubled over the hip. Bind them in short
  // intervals and allow the lower exposed fibre to fray.
  const ridge=t=>{
    const p=at(-1,t,.147+.019*t+.016*wave(t*9.3,seed))
    const radius=.182+.014*wave(t*29.,seed)+.009*cos(t*31.25+seed)-.034*t
    return [...p,radius,radius*1.132,.908+.097*wave(t*7.,seed)]
  }
  const n=near?37:7
  const line=Array.from({length:n+1},(_,j)=>ridge(mix(-.004,1.003,j/n)))
  roof.tube(line,near?11:6,S.reed,0xf9eee0,{wrap:1.26,repeat:1.12,end:true,facets:.134,twist:.068})
  if(!near)return
  const {r}=loose
  const dir=unit(sub(line[n],line[0]))
  const x=unit(cross(dir,[0,1,0])),y=unit(cross(x,dir))
  function ring(t,phi,delta=0){
    const p=ridge(t)
    const up=scale(y,cos(phi)),across=scale(x,sin(phi))
    return offset(offset(p,up,p[3]+delta),across,p[4]+delta)
  }
  for(let j=0;j<8;j++){
    const t=(j+r(.19,.67))/8
    const d=r(-.012,.012)
    const l=Array.from({length:16},(_,k)=>{
      const theta=tau*k/15
      return [...ring(t+cos(theta)*d,theta,.004),.0083]
    })
    roof.tube(l,4,S.plait,pick(cord),{wrap:.06,repeat:.88})
  }
  for(let j=0;j<201;j++){
    const a=r(-1.85,1.85),t=r(-.005,.917)
    const e=ring(t,a,r(.018,.046))
    const root=ring(t+r(.024,.093),a+r(-.084,.082),-.019)
    const side=unit(offset(scale(x,cos(a)),y,-sin(a)))
    const n=unit(cross(dir,side))
    whisk(loose,root,e,r(.009,.024),n,side,pick(dry),r(.64,1.296),.52,r(1,33))
  }
}
// Bend grass across the apex. Its cross section has two hanging lips.
// The tying cords compress the sheaves and sit in the same grooves as
// the fibres. The two projecting ends tuck back around the end rafter.
function comb(style,A,B,roof,loose,near){
  const {r,pick}=colors(10913+style*2793)
  const span=A+.181
  const n=ceil(2*span/.531)
  const seed=r(0,7)
  function apex(u,v,delta=0){
    const phase=u*n+.056*wave(u*11.3,seed)
    const bulge=.041*(.5-.5*cos(phase*tau))
    const end=abs(2*u-1)
    const curve=(v-.5)*2.21
    const x=(2*u-1)*span+.041*sin(curve*3.2+phase*.36)
    const sag=.057*(1-end*end)-.067*wave(x*1.174,style+.74)*.731
    const fold=abs(sin(curve))**2.5
    const fringe=.027*wave(x*10.+v*5,seed)
    const depth=.187+B+bulge+delta+.115*fold+.032*wave(3.*x,seed)
    const foldY=.244+bulge+delta-.038*end**6
    const z=sin(curve)*depth
    const y=2.318-sag+foldY*cos(curve)-fold*(.374-fringe)+.023*wave(3.*x,seed)
    return [x,y,z]
  }
  const nx=near?n*12:n*2
  const ny=near?16:6
  roof.sheet(nx,ny,(u,v)=>{
    const p=apex(u,v)
    const w=wave(u*51.,seed)+.5*wave(u*161.,seed)
    return [p,[u*span*2.32,1.-v*1.241],1.019+w*.139]
  },S.reed,0xfff9e8,true)
  for(const side of [0,1]){
    roof.sheet(nx,1,(u,v)=>{
      const p=apex(u,side)
      const end=offset(p,[0,-.06,side?-.184:.184])
      return [lerp(end,p,v),[u*span*2.32,v*.224],mix(.379,.843,v)]
    },S.reed,0xfff1d3,!!side)
    roof.sheet(ny,1,(u,v)=>{
      const p=apex(side,u)
      const anchor=[(2*side-1)*(span-.039),2.29,(u-.5)*.216]
      return [lerp(anchor,p,v),[u*.63,v*.28],.728+.141*v]
    },S.reed,0xe2cdb6,!side)
  }
  if(!near)return

  for(let i=1;i<n;i++){
    const u=i/n+(.5-r())*.009
    const tilt=r(-.006,.006)
    const pigment=pick(cord)
    for(let k=0;k<(i%3?1:2);k++){
      const line=Array.from({length:23},(_,j)=>{
        const v=j/22
        const p=apex(u+tilt*cos(v*4.)+k*.022/(2.*span),v,.006)
        return [...p,.0087+.0014*r()]
      })
      roof.tube(line,5,S.plait,pigment,{wrap:.063,repeat:1.32})
      for(const i of [0,22]){
        const p=line[i],e=offset(p,[0,-.007,i?.156:-.156])
        roof.beam(p.slice(0,3),e,.008,S.plait,pigment,4)
      }
    }
    if(i%2===1){
      const peg=apex(u,.429)
      roof.beam(offset(peg,[.04,-.198,-.066]),offset(peg,[-.038,.044,.031]),.0167,S.timber,pick(poles),6)
    }
  }
  for(let i=0;i<round(2*span*117);i++){
    const u=r(.004,.996),side=r()<.5?1:-1
    const v=r(.756,1.091),elbow=side>0?v:1-v
    const x=apex(u,elbow,r(.012,.039))
    const h=apex(u+r(-.004,.004),elbow-side*r(.047,.178),-.009)
    whisk(loose,h,x,r(.009,.019),unit([.11,.338,side]),[1,0,0],pick(dry),r(.716,1.194),.38,r(0,37))
  }
}

export function reeds(mesh,style){
  const A=[2.8,3.6,1.][style],B=[.097,.141,.097][style]
  for(const near of [false,true]){
    const roof=workshop(20428+style*862)
    const loose=workshop(4689+style*593)
    const sheaves=workshop(29151+style*4061)
    for(let i=0;i<4;i++)slope(style,i,roof,loose,near,A,B,sheaves)
    comb(style,A,B,roof,loose,near)
    mesh('eave'+style+(near?'':'L'),roof.finish(),S.reed,role.thatch)
    if(near)mesh('ends'+style,loose.finish(),S.reed,role.thatch)
    if(near)mesh('yard_bundles'+style,sheaves.finish(),S.reed,role.thatch)
  }
}
