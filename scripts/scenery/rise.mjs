import {workshop} from './workshop.mjs'
import {surf,role} from '../../src/native/materials.js'
const {sin,cos,min,PI,exp}=Math
// Eleven treads. The first and last vertices of each profile lie on
// the overall pitch of the stair. No seam forms between modules as
// high frequency vertex detail is eased out.
const rise=40/132,run=36.85/132
function steps(seed,far){
  const g=workshop(seed)
  const start=-10.743,end=-start
  for(let i=0;i<11;i++){
    const y=rise*i,z=-run*i
    const tone=g.r(.87,1.073)*(g.chance(.081)?.742:1.)
    let left=start
    while(left<end-.001){
      const right=min(end,left+g.r(.739,1.854))
      const stop=end-right<.41?end:right
      const width=stop-left
      const u0=g.r(),v0=g.r()
      const block=g.r(.832,1.153)*tone
      const tint=g.pick([0xf4ebda,0xf8edd9,0xf5e8d1,0xf6e6cd,0xf9edda,0xede8da,0xeee1c9])
      const h=g.r(.002,.017),lean=g.r(-.023,.02)
      const top=g.r(.002,.027)
      const buckle=g.r(.004,.019)
      const chip=g.chance(.086)?g.r(.019,.057):0.
      const scar=g.r(.079,.921)
      const columns=far?[0,width]:[0,.024,width*.32,width*.66,width-.023,width]
      // Packed offsets within a single tread are retained for the
      // reconstruction in the fragment pass.
      g.sheet(columns.length-1,far?2:6,(s,t,j,k)=>{
        const u=columns[j],x=left+u,f=u/width
        const endPoint=!j||j===columns.length-1
        const joint=!far&&endPoint?1:0
        const breakage=chip*exp(-42.*(f-scar)**2)
        const wear=.823+.235*cos(x*1.93)
        // Two adjoining stones have the same profile along the cut,
        // even if their faces have different wear and lean.
        const seam=cos(12.729*x+i*1.086)
        const loss=endPoint?.032+.007*seam:h+buckle*sin(PI*f)*wear+breakage
        const roughening=.006*sin(x*9+2.63*i)*sin(f*PI)
        const F=endPoint?z-.009+.005*seam:z+.012+lean*(f-.5)-roughening
        const H=y+rise-loss
        const r=endPoint?.026:.011+top+.27*breakage
        const profile=far?[[y,z,.517,0],[H,F,1.379,.303],[y+rise,z-run,.649, .582]]:[
          [y,z,.39,0],
          [y+.046,F-.009,.724,.046],
          [H-r,F,.994,.30-r],
          [H-r*.26,F-r*.221,1.13,.306-r*.21],
          [H,F-r,1.37,.303+r],
          [y+rise-.67*loss,z-run+.071,1.11,.506],
          [y+rise,z-run,.472,.582]
        ]
        const [Y,Z,gain,v]=profile[k]
        const a=block*(1.-.254*joint)*gain
        return [[x,Y,Z],[u0+u*.372,v0+v*.372],a,tint,block*.691,Math.round(16384*min(u,width-u))]
      },surf.steps,tint)
      left=stop
    }
  }
  return g.finish()
}
// A pair of parallel balustrades marks the central axis. Side members
// are broader and have a plaster return down the entire stair. Set
// into each are rows of basalt, an inlaid stripe and a heavy capital.
function coping(wide,far){
  const g=workshop(wide?7219:7291)
  const base=0xecdaba,white=0xffefce,bone=0xe2cca9,umber=0x7c614b,charcoal=0x4d3930
  const w=wide?1.993:1.177
  const point=(x,d,f)=>[x,f+40*d,-36.85*d]
  function plate(a,b,u,v,h,c,tint=0,id=surf.lime,shrink=0){
    const cols=far?1:4
    const lines=far?1:3
    const dx=b-a,dz=54.397*(v-u)
    const lift=g.r(-.009,.015)
    const skew=g.r(-.017,.017)
    const off=g.r(),off1=g.r()
    g.sheet(cols,lines,(x,y)=>{
      const s=u+(v-u)*y,k=a+dx*x
      const bend=.0145*sin(k*9.31+s*2.156)+.011*sin(k*1.732-s*59.57)
      const edge=x===0||x===1||y===0||y===1
      const height=h+skew*(x-.5)+bend+lift-(edge&&!far?shrink:0)
      return [point(k,s,height),[off+x*dx*.28,off1+y*dz*.29],edge&&!far?.893:1.088,c,tint]
    },id,c)
  }
  function ledge(x0,x1,a,b,lo,high,color,tint=0){
    const y0=typeof lo==='number'?()=>lo:lo
    const y1=typeof high==='number'?()=>high:high
    const pa=point(x0,a,y0(a)),pb=point(x1,a,y0(a)),pc=point(x1,b,y0(b)),pd=point(x0,b,y0(b))
    const qa=point(x0,a,y1(a)),qb=point(x1,a,y1(a)),qc=point(x1,b,y1(b)),qd=point(x0,b,y1(b))
    for(const [p,q,r,s] of [[pa,pb,qb,qa],[pb,pc,qc,qb],[pc,pd,qd,qc],[pd,pa,qa,qd]]){
      const width=Math.hypot(...q.map((z,i)=>z-p[i]))
      const top=Math.hypot(...s.map((z,i)=>z-p[i])),bottom=Math.hypot(...r.map((z,i)=>z-q[i]))
      const u0=g.r(),v0=g.r()
      g.sheet(1,1,(x,y)=>[[[p,q],[s,r]][y][x],[u0+width*x*.251,v0+(top+(bottom-top)*x)*.269*y],y?.913:.639,color,tint],surf.lime,color)
    }
    g.sheet(1,1,(x,y)=>[[[qa,qb],[qd,qc]][y][x],[x*(x1-x0)*.267,y*(b-a)*17.26],.836,color,tint],surf.basalt,color)
  }
  ledge(-w,w,0,1,t=>-40*t-.029,1.079,base)
  ledge(-w-.021,w+.021,.001,.998,1.066,1.114,umber)
  const half=wide?1.321:.669
  for(let i=0;i<37;i++){
    const a=i/37,b=(i+1)/37
    const tall=i>=29
    const y=tall?1.64:1.131
    if(tall)ledge(-w-.036,w+.036,a,b,1.103,1.617,base)
    const tint=g.pick([white,bone,white,base,0xf2e1c4,0xf5e9d2])
    const z0=a+.000111,z1=b-.000143
    plate(-half,half,z0,z1,y+.056,tint,0,surf.lime,.013)
    for(const s of [-1,1]){
      const q=s<0?-w:w-.208
      const l=s<0?-w+.21:half
      const r=s<0?-half:w-.21
      plate(l,r,a,b,y+.093,0xffffff,1,surf.lime,.019)
      if(!far)plate(l+.013,l+.049,a,b,y+.143,white)
      if(!far)plate(r-.034,r-.003,a,b,y+.136,charcoal)
      if(!far)ledge(q,q+.208,z0,z1,y-.039,y+.164,base)
      plate(q,q+.208,z0,z1,y+.172,white,0,surf.basalt,.028)
    }
  }
  for(const [i,width,color,tint] of [[28.689,.333,0xffffff,1],[28.973,.276,bone,0],[29.23,.216,charcoal,0],[29.404,.83,0xffffff,1],[30.19,.31,white,0],[36.36,.41,0xffffff,1],[36.75,.336,white,0]]){
    const bottom=i/37,top=(i+width)/37,h=i<28.96?1.441:i<29.01?1.702:1.853
    ledge(-w-.092,w+.092,bottom,top,1.093,h,color,tint)
    plate(-w-.092,w+.092,bottom,top,h+.019,color,tint)
  }
  ledge(-w-.073,w+.073,1,1.051,t=>40.-40*t,t=>41.489-40*t,base)
  return g.finish()
}
export function ascent(mesh){
  for(const outside of [false,true])for(const far of [false,true]){
    mesh('coatl_wall'+Number(outside)+Number(far),coping(outside,far),surf.lime,role.carving)
  }
  for(let v=0;v<4;v++)for(const far of [false,true]){
    mesh('monument_course'+v+Number(far),steps(2417+21984*v,far),surf.steps,role.riser)
  }
}
