// Build a local polar height field on the real actor, in millimetres.
// Sample against the continuous skull rather than against a standard
// sphere. The fitted band and a cap beneath the fibres hide chart edges.
import {Vector3,Ray} from 'three'
import {smooth} from '../../src/native/math.js'
const {sin,cos,abs,floor,round,min,max,sqrt,hypot,PI,acos,atan2}=Math
const TAU=PI*2
const V=(...p)=>new Vector3(...p)
const clamp=(x,a=0,b=1)=>min(b,max(a,x))
const mix=(a,b,k)=>a+(b-a)*k
const axes=[73,95,98]
const offset=V(0,55,3)
function sample(body,origin){
  const width=72,last=39,height=last+1,maxTheta=2.876
  const pos=body.p.map(p=>p.clone().sub(origin).multiplyScalar(1000).sub(offset))
  const largest=Math.max(...body.visible.map(i=>pos[i].y))
  // Generate triangle bins by longitude. Ignore the raised rim and
  // lobule of the ear. The sideburns are fitted just in front of it.
  const cells=Array.from({length:width},()=>[])
  const u=a=>round(width*a/TAU)
  const xz=p=>atan2(p.x/axes[0],p.z/axes[2])
  for(const face of body.faces){
    if(face.every(([i])=>pos[i].y< -104||abs(pos[i].x)>96))continue
    const f=face.map(([i])=>pos[i])
    const t=[f[0],f[1],f[2]],s=[f[2],f[3],f[0]]
    const keys=f.map(a=>u(xz(a)))
    if(f.some(a=>hypot(a.x,a.z)<14.)){
      for(const cell of cells)cell.push(t,s)
      continue
    }
    const mid=keys[0]
    const coords=keys.map(i=>i+round((mid-i)/width)*width)
    for(let i=min(...coords)-1;i<=max(...coords)+1;i++)cells[(i+2*width)%width].push(t,s)
  }
  const ray=new Ray(),hit=V()
  const grid=new Float32Array(width*height)
  function radial(a,v){
    return V(axes[0]*sin(a)*sin(v),axes[1]*cos(v),axes[2]*cos(a)*sin(v))
  }
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const theta=j*maxTheta/last
    const normal=radial((i+.002)*TAU/width,theta)
    const nominal=normal.length()
    ray.direction.copy(normal).normalize()
    let depth=0
    for(const [a,b,c] of cells[i]){
      if(!ray.intersectTriangle(a,b,c,false,hit))continue
      const d=hit.length()
      if(d<nominal*.666||d>nominal*1.276)continue
      const inset=68.6-.107*max(0,-hit.y-13)
      if(abs(hit.z+3)<29.6&&hit.y<1&&abs(hit.x)>inset){
        depth=max(depth,d*inset/abs(hit.x))
      }else depth=max(depth,d)
    }
    if(!j)depth=largest
    grid[j*width+i]=depth||nominal
  }
  // Remove sub-millimetre chatter on the surface and cap eroded valleys
  // behind the ear. Restrict smoothing at the visible forehead.
  for(let pass=0;pass<3;pass++){
    const g=grid.slice()
    for(let j=1;j<last;j++)for(let i=0;i<width;i++){
      const p=i+j*width
      const q=(g[p+width]+g[p-width]+g[j*width+(i+1)%width]+g[j*width+(width+i-1)%width])*.25
      grid[p]=mix(g[p],q,q<g[p]?.178:.623)
    }
  }
  const radius=(x,y)=>grid[((x+width)%width)+clamp(y,0,last)*width]
  return (direction,thickness)=>{
    const wd=direction.x,up=direction.y,front=direction.z
    const x=atan2(wd,front)*width/TAU
    const y=clamp(acos(clamp(up,-1,1))/maxTheta,0,1)*last
    const i=floor(x),j=floor(y)
    const d=mix(mix(radius(i,j),radius(i+1,j),x-i),mix(radius(i,j+1),radius(i+1,j+1),x-i),y-j)
    const p=V(axes[0]*wd,axes[1]*up,axes[2]*front).setLength(d+thickness)
    return p.add(offset).multiplyScalar(.001).add(origin)
  }
}
const cut=[
  // front height, temple rise, sideburn, gathering angle, whorl,
  // crown thickness and left-right sweep
  [103,6,18,.42,.22,12,.52],[96,7,29,1.33,.03,7,.12],
  [106,13,24,.53,.05,10,.22],[92,5,6,.67,-.07,17,-.37],
  [87,4,11,.64,.17,14,.55],[100,6,26,1.12,.09,8,.09],
  [102,5,28,.36,.24,11,.38],[101,8,10,.63,-.24,12,-.46],
  [94,3,31,1.41,-.05,9,-.13],[89,7,15,.64,-.31,24,-.74],
  [112,15,19,.77,.18,9,.23],[108,13,16,1.34,.06,9,.19],
  [93,2,27,1.29,-.12,8,-.09]
]
export function scalp(body,style){
  const head=body.pivots[4],project=sample(body,head)
  const {kind,carrier}=style
  const [height,recede,tip,gather,whorl,volume,sweep]=cut[kind]
  const seed=kind*11.356
  const fuzz=(a)=>sin(19*a+seed)*.687+sin(29*a+seed*.27)*1.061+.42*sin(71*a+1.77*seed)
  const arc=a=>abs(atan2(sin(a),cos(a)))
  function hairline(a){
    const phi=arc(a)
    const split=-.237*sweep+.14*sin(seed)
    const widow=(2.41+2.74*style.age)*Math.exp(-((a-split)**2)/.037)
    const f=height+recede*smooth(.016,.589,phi)+1.52*cos(9*a+seed)-1.6*cos(4*a+.834)-widow
    const temple=mix(f,67+5*sin(seed),smooth(.562,1.073,phi))
    const burn=mix(temple,tip,smooth(.884,1.169,phi))
    const ear=mix(burn,51,smooth(1.151,1.427,phi))
    const nape=mix(ear,-15.7-3.31*cos(7*a)*smooth(2.14,2.655,phi),smooth(1.722,2.649,phi))
    const y=nape+.747*fuzz(a)
    return acos(clamp((y-55)/98.,-.943,.854))
  }
  function comb(a,s,rise=0,lift=1){
    const u=clamp(s,-.267,1.187)
    const theta=(1-u)*hairline(a)
    // comb towards the attachment with a parting and a change of pitch
    const q=sin(PI*u)
    const turn=a+whorl*u+.511*q*sweep
    const lean=u*gather
    const y=cos(theta),x=sin(theta)*sin(turn),z=sin(theta)*cos(turn)
    const dir=V(x,y*cos(lean)+z*sin(lean),z*cos(lean)-y*sin(lean))
    const crown=volume*(.51-.461*cos(PI*min(1,1.32*u)))
    const temple=clamp(.54+.46*dir.z)
    const ridges=q*(.774*sin(19*a+seed+3*u)+.636*sin(39*a-5*u+seed)+.537*cos(7*a+seed))
    const height=mix(2.31+1.49*temple,crown,smooth(.02,.417,u))
    const fluff=rise+lift*(height+ridges+q*temple*1.8)
    const root=smooth(-.011,.077,u)
    const depth=mix(.096,fluff,root)+max(0.,rise)*.217
    const p=project(dir,depth)
    if(carrier){
      // The actual cross-section of the strap in provisions.mjs,
      // inset by 3.6 mm near its fastening. Ease the compression into
      // the loose upper hair to avoid a ring at the edge.
      const lateral=(p.x-head.x)/.082
      const frontal=(p.z-head.z-.006)/.102
      const a=abs(atan2(lateral,frontal))
      const y=p.y-head.y-(.079-.011*a)
      const wet=smooth(-.02,-.003,y)*smooth(.05,.029,y)*(1.-smooth(2.36,2.53,a))
      const squeeze=mix(1.,min(1.,.945/max(.1,hypot(lateral,frontal))),wet*smooth(2.392,1.892,a))
      p.x=head.x+.082*lateral*squeeze
      p.z=head.z+.006+.102*frontal*squeeze
    }
    return p
  }
  return {comb,project,head,seed,sweep,gather,arc}
}
