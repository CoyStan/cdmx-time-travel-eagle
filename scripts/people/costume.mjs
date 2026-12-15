import {mantle,underwrap} from './mantle.mjs'
import {surf} from '../../src/native/materials.js'
import {seatedWrap} from './groundwork.mjs'
import {provisions} from './provisions.mjs'
import {huipil} from './huipil.mjs'
import {earflare} from './earflare.mjs'
import {hang,pleat} from './linen.mjs'
import {smooth,random} from '../../src/native/math.js'

const {PI,abs,sin,cos,max,min,pow,sign}=Math
const tau=PI*2
const rect=(v,p=.72)=>sign(v)*pow(abs(v),p)
const twist=(a,b,f)=>a+(b-a)*f
// Drape a taut thread across the outer envelope of the finished
// garment. Pick points by length along the thread, so the lateral
// beads remain separated even on the steep shoulder of the collar.
function beading(g,neck,{woman,kind}){
  const {p,indices:cell,layer}=g
  const mask=id=>id===surf.brocade||id>=surf.face0&&id<=surf.face3
  const n=75
  const strand=[]
  for(let i=0;i<=n;i++){
    const a=PI*i/n
    const sag=kind===5?.104:kind===8?.136:kind===3?.15:.116
    const x=(kind===10?.096:.09)*cos(a),y=neck.y-(woman?.041:.033)-sag*sin(a)+.0036*cos(a)
    let z=.017
    for(let k=0;k<cell.length;k+=3){
      if(!mask(layer[cell[k]]))continue
      const a=cell[k]*3,b=cell[k+1]*3,c=cell[k+2]*3
      if(x>max(p[a],p[b],p[c])||x<min(p[a],p[b],p[c]))continue
      if(y>max(p[a+1],p[b+1],p[c+1])||y<min(p[a+1],p[b+1],p[c+1]))continue
      const ux=p[b]-p[a],uy=p[b+1]-p[a+1],vx=p[c]-p[a],vy=p[c+1]-p[a+1]
      const area=ux*vy-uy*vx
      if(abs(area)<1e-10)continue
      const wb=((x-p[a])*vy-(y-p[a+1])*vx)/area
      const wc=((y-p[a+1])*ux-(x-p[a])*uy)/area
      if(wb<0||wc<0||wb+wc>1)continue
      z=max(z,p[a+2]*(1.-wb-wc)+wb*p[b+2]+wc*p[c+2])
    }
    const lift=.0067-.014*(1.-smooth(0,4,min(i,n-i)))
    strand.push([x,y,z+lift])
  }
  for(let k=0;k<87;k++){
    for(let j=1;j<n;j++){
      const z=.5*(strand[j-1][2]+strand[j+1][2])-.000157
      strand[j][2]=max(strand[j][2],z)
    }
  }
  const knots=[strand[0]]
  let rem=0.
  for(let j=1;j<=n;j++){
    const a=strand[j-1],b=strand[j]
    const d=Math.hypot(...a.map((v,k)=>b[k]-v))
    const step=kind===8?.0123:kind===3?.0184:.0154
    for(let q=step-rem;q<d;q+=step)knots.push(a.map((v,k)=>twist(v,b[k],q/d)))
    rem=(rem+d)%step
  }
  const wire=p=>{
    const t=smooth(neck.y-.068,neck.y+.029,p.y)*(woman?.251:.264)
    return [[2,1-t],[3,t]]
  }
  const tones=kind===5?[0xc8ae8a,0xa26237,0xb9835a,0xc09277]:
    kind===8?[0x315657,0x326659,0x3c4c47,0x386e63]:
    kind===10?[0x563332,0x7c4934,0x345249,0x7b9886]:[0x3f685d,0x417167,0x345249,0x7b9886]
  for(const [i,[x,y,z]] of knots.entries()){
    const r=(kind===8?.0054:kind===3?.0085:.0072)+.00077*sin(i*3.7)+(i%5===0?.00096:0)
    const central=i===Math.floor(knots.length/2)
    const badge=central||i%7===3
    const colour=badge?(woman?0xd0b082:0xbb8e49):tones[i%4]
    g.ball(x,y,z,r,r*(central?1.71:badge?1.37:1.),r*(central?.618:.917),colour,wire,10,0,surf.bead)
  }
  g.strand(strand,.00184,0x67432c,wire,64,5)
}
export function costume(g,body,style){
  const {woman,pivots:B}=body
  const [hip,spineBase,breast,neck,head,leg,knee,foot,shoulder,elbow,wrist]=B
  const {kind,carrier,cloak,adorn}=style
  const r=random(5893+kind)
  const turn=kind*.52
  const waist=hip.y+.119
  const skirt=woman?.207:.637
  const hem=skirt+(woman?.074:.047)*r()+(kind===10?.078:kind===8?-.059:0.)
  const hipWidth=leg.x+(woman?.121:.124)
  const bellyZ=woman?.045:.026
  // Tube of wrapped cloth. Legs freely swing beneath it. Cloth weights are
  // feathered across both knees rather than splitting at the centre.
  function weights(x,y,z){
    const f=smooth(waist-.089,hem+(woman?.035:.062),y)*(woman?.748:.726)
    const side=smooth(-.136,.136,x)
    return [[0,1-f],[17,f*side],[18,f*(1-side)]]
  }
  g.lower=true
  if(style.working)seatedWrap(g,body,style)
  else if(!woman)underwrap(g,body,style,weights)
  else hang(g,64,28,(u,t)=>{
    const a=u*tau+PI
    const slack=pleat(u,t,turn)*1.16+.006*sin(6*a-.93*t)
    const d=slack*(.78-.38*t)+.002*sin(2*a+t*47)
    const hang=(1-t)**1.5
    const w=hipWidth+d+.021*hang-.071*smooth(.48,.991,t)
    const x=rect(sin(a),.837)*w
    const y=twist(hem,waist,t)+hang*(.012*sin(3*a+turn)+.006*sin(7*a))
    const width=woman?.184:.174
    const z=bellyZ+rect(cos(a))*(width+d-.061*smooth(.55,.966,t)+.008*hang)
    const tint=woman?[.367,.339,.316]:[.782,.71,.599]
    return [[x,y,z],tint,weights(x,y,z),woman?.73:.319]
  },1,true,.347,1)
  if(woman)huipil(g,body,style)
  g.lower=false
  if(cloak)mantle(g,body,style)
  if(carrier)provisions(g,B,kind===0?0:kind===6?1:2)
  if(adorn){
    earflare(g,body,kind)
    beading(g,neck,style)
  }
}
