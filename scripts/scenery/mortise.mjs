// All dimensions are metres. +Z faces the street and +X follows the grain.
// A cut timber, its lashings and the masonry it sits on are separate forms.
// LODs are built from the same section, anchor points and colour decisions.
import {colors,mix} from './workshop.mjs'
import {surf as S,role} from '../../src/native/materials.js'
import {LIVE} from '../../src/native/scene.js'
const {min,max,abs,cos,sin,PI,pow,hypot}=Math, TAU=2*PI
const signs=[-1,1]
const profile=(v,k)=>Math.sign(v)*pow(abs(v),k)
const provisions={behavior:role.stone,mask:LIVE,first:14,second:39,far:91,medium:0,remote:0}
const oak=[0xc08b62,0x996544,0xab8064,0x8c6042,0xb28858]
const bast=[0xc9a578,0xe2b686,0xd8b67a,0xba804f,0xe1cca4]
const volcanic=[0xb9a79a,0x918679,0x978372,0xbfb8a0,0xb99782,0xbda485]
const stain=[0x2a6361,0xab5549,0xc67b3a,0x284f49]
function section(g,lod,{left,right,cy,cz,rise,thick,wear=1,seed,paint,id=S.timber}){
 const {r}=colors(seed)
 const mineral=id!==S.timber
 const sides=lod===2?8:lod===1?12:mineral?13:20
 const intervals=lod===2?1:lod===1?mineral?2:7:mineral?6:23
 const offset=r(),turn=r(-.041,.041),a=r(0,TAU),b=r(0,TAU)
 const span=right-left
 const dent=i=>.5+.5*sin(i*4.727+a)*sin(i*1.51+b)
 const cuts=[]
 for(let i=0;i<=intervals;i++){
  const t=i/intervals,m=1.-abs(2*t-1)
  const rim=min(.031,span*.12)
  const run=lod===2?t*span:i===0?0:i===intervals?span:rim+(span-2*rim)*(i-1)/(intervals-2||1)
  const edge=i===0||i===intervals
  const cut=[]
  for(let j=0;j<sides;j++){
   const u=TAU*(j+.5)/sides+turn
   const A=profile(cos(u),mineral?.485:.293), B=profile(sin(u),mineral?.528:.31)
   const shift=sin(a+run*4.17+2*u)*sin(u*7.83+b+run*13.2)
   const scar=(mineral?.917:.972)+wear*(mineral?.089:.047)*shift
   const corner=edge&&lod!==2?mineral?.81:.89:1.
   const x=left+run+(edge?sin(3*u+a+run)*.0062:0)
   const y=cy+rise*A*scar*corner+.002*wear*sin(2.5*run+b)*m
   const z=cz+thick*B*scar*corner+.0024*wear*sin(5.63*run+a)*m
   const gain=(.778+.227*A+.116*sin(2.4*u+a)+.189*dent(j))*(edge?.782:1)
   cut.push({p:[x,y,z],gain,uv:mineral?[offset+run*.47,.25+b/TAU+(j/sides)*.658]:[64+offset+.78*j/sides,.25+b/TAU-run/2.314]})
  }
  cuts.push(cut)
 }
 const quad=(a,b,c,d,last)=>{
  const A=[a,b,c,d],uv=A.map(({uv})=>[...uv])
  if(last)for(let i of [1,2])uv[i][mineral?1:0]+=mineral?.658:.78
  g.panel(A.map(t=>t.p),id,paint,uv,A.map(t=>t.gain))
 }
 for(let i=0;i<intervals;i++){
  for(let j=0;j<sides;j++){
   const k=(j+1)%sides
   quad(cuts[i][j],cuts[i][k],cuts[i+1][k],cuts[i+1][j],!k)
  }
 }
 for(const end of [0,intervals]){
  const row=cuts[end],centre=[end?right:left,cy,cz]
  for(let j=0;j<sides;j++){
   let list=[centre,row[j].p,row[(j+1)%sides].p]
   if(!end)list.reverse()
   g.panel(list,id,paint,list.map(p=>[p[1]*1.55+offset,p[2]*1.55+b/TAU]),[.694,.830,.817])
  }
 }
}
// A series of diagonal, lightly sagged turns and a tie around the centre.
// The line has its own radial normals, including the side against the beam.
// The bound rope is a bundle of three twisted cords. Sweep a lobed
// section perpendicular to the actual tangent of each turn and carry
// that basis around the squared corners. A few short fibres lift away.
function cord(g,points,seed){
 const {r}=colors(seed)
 const radial=[]
 let dist=0
 const unit=a=>{const m=hypot(...a);return a.map(x=>x/m)}
 const cross=([a,b,c],[u,v,w])=>[b*w-c*v,c*u-a*w,a*v-b*u]
 for(let i=0;i<points.length;i++){
  const p=points[i],prev=points[max(0,i-1)],next=points[min(i+1,points.length-1)]
  dist+=hypot(p[0]-prev[0],p[1]-prev[1],p[2]-prev[2])
  const direction=unit([next[0]-prev[0],next[1]-prev[1],next[2]-prev[2]])
  const A=unit(cross(direction,[1,0,0])),B=unit(cross(direction,A))
  radial.push({p,A,B,dist})
 }
 const around=9,seedFibre=r(0,TAU)
 function edge(i,u,k=1){
  const {p,A,B,dist:f}=radial[i]
  const a=TAU*u
  const thread=cos(3*a+134.*f+seedFibre)
  const fuzzy=sin(53*a+314*f+seed)*.029
  const rad=p[3]*k*(.912+.126*thread+fuzzy)
  return [[0,1,2].map(j=>p[j]+rad*(cos(a)*A[j]+sin(a)*B[j])),[64.485+.033*u,.078+f*.613],
    (.885+.187*thread+.072*sin(44.*f))*(.883+.091*sin(2*a+f*5.))]
 }
 const tint=g.pick([0xeed095,0xf3d196,0xffefcf])
 g.sheet(around,points.length-1,(u,v,j,i)=>edge(i,u),S.timber,tint)
 for(let j=0;j<63;j++){
  const a=r(),start=r(4,radial.length-8)|0
  const s=r(1.128,1.821),fine=r(.00026,.00071)
  if(radial[start].p[2]<.02)continue
  const line=[1.,s,s*.928,.941].map((z,k)=>[...edge(k+start,a+.048*sin(1.5*k),z)[0],fine])
  g.tube(line,3,S.timber,g.pick([0xf1e1be,0xe2c586,0xcc985b]),{u0:64.5,wrap:.02,repeat:.65})
 }
}

function lash(g,lod,x,y,z,ry,rz,seed,tint){
 const {r}=colors(seed)
 const n=lod?17:64
 const runs=lod?2:5
 const radius=lod?.0088:.0066
 const loose=r(-.15,.15),tilt=r(-.018,.018)
 const line=[]
 for(let i=0;i<=n*runs;i++){
  const a=TAU*i/n
  const v=i/(runs*n)-.5
  const height=y+(ry+radius*.49)*profile(cos(a),.37)
  const front=z+(rz+radius*.49)*profile(sin(a),.347)
  line.push([x+v*(lod?.055:.071)+(height-y)*loose+tilt*sin(a),height,front,radius,radius,.86+.091*cos(a)+.17*sin(3*a+.93)])
 }
 if(lod)g.tube(line,4,S.timber,0xf8dda3,{u0:64.759,wrap:.061,repeat:.47})
 else cord(g,line,seed)
 if(lod)return
 const tail=r(-.023,.023),f=z+rz+.015
 g.tube([[x-.041,y+.018,f-.019,.0072],[x-.028,y+.019,f,.0083],[x+.006,y+.013,f+.001,.0083],[x+.04,y+.016,f-.011,.0071]],
    6,S.timber,0xe0be91,{u0:64.061,wrap:.069,repeat:.487})
 g.tube([[x+.011,y+.04,f-.021,.006],[x+.016,y+.014,f+.013,.0073],[x+.024,y-.012,f+.009,.006],
    [x+tail,y-.059,f+.023,.0066],[x+tail-.011,y-.071,f+.03,.004]],7,S.timber,0xf6dfa2,{u0:64.483,wrap:.066,repeat:.597,end:true})
}
function cap(g,lod,k){
 const {r,pick}=colors(14602+51*k),half=r(1.309,1.389),t=pick(oak),rope=pick(bast)
 const y=.108,z=.039,ry=.084,rz=r(.071,.089)
 section(g,lod,{left:-half,right:half,cy:y,cz:z,rise:ry,thick:rz,paint:t,seed:143+k*233})
 if(lod>1)return
 for(const s of signs){
  const x=s*1.157
  // End grain pressed through a rectangular bearing, held by pegs.
  g.beam([x,y,z+.038],[x,y+.002,z+rz+.029],.039,S.timber,0x563c2b,lod?5:10)
  if(!lod){
   g.beam([x,y+.001,z+rz+.027],[x,y+.001,z+rz+.035],.0142,S.timber,0xdaa168,7)
   for(const side of signs)g.beam([x+side*.107,y-.018,z+.024],[x+side*.107,y-.014,z+rz+.009],.0094,S.timber,0x664327,6)
  }
  lash(g,lod,s*.993,y,z,ry,rz,1143+s*14+k*2371,rope)
  if(k%3===0)lash(g,lod,s*(half-.086),y,z,ry,rz,448+s*73+k*33,rope)
 }
 if(lod)return
 // Splits along the outer grain and ends pushed back into the beam.
 for(let i=0;i<16;i++){
  const x=r(-half,half-.34),L=r(.148,.754),Y=y+r(-.056,.057),d=r(.0008,.0039)
  const pts=[]
  for(let j=0;j<=8;j++){
   const f=j/8
   pts.push([mix(x,min(x+L,half),f),Y+.0043*sin(i*3.+f*4.)+.001*sin(f*12.3),z+.942*rz+.003*sin(i+f*6.4),d*(.21+.78*sin(f*PI))])
  }
  g.tube(pts,4,S.timber,pick([0x433328,0xd0aa73,0x935b37]),{u0:64.5,repeat:.63,wrap:.02})
 }
}
function blocks(g,lod,k){
 const {r,pick}=colors(41771+k*134)
 const count=3+(k%4),w=2.49,dx=w/count
 let from=-.5*w
 const z=.016
 for(let j=0;j<count;j++){
  const to=j+1===count?w*.5:(j+1)*dx+r(-.073,.081)-w*.5
  const paint=pick(volcanic),thick=r(.055,.078),rise=r(.065,.084)
  section(g,lod,{left:from+.002,right:to-.002,cy:-.098,cz:z,rise,thick,paint,seed:j+877*k,id:k%2?S.basalt:S.rubble})
  from=to
 }
}
function paintedPost(g,lod,k){
 const Y=.934, y0=.078, y1=1.79
 const chroma=stain[k%stain.length]
 const tint=oak[(k+3)%oak.length]
 const {r}=colors(16713+k*123)
 // The outer face is recessed at the joints so the binding sits proud.
 const n=lod===2?2:lod?7:26
 
 g.sheet(5,n,(u,v,j,i)=>{
  const a=[-.067,-.064,-.055,.052,.064,.067][j]
  const z=[-.035,.024,.041,.041,.023,-.029][j]
  const shift=.0037*sin(v*11.73+k)+.0024*cos(v*17.-k)
  const m=1.-abs(2*v-1.)
  const gain=.844+.136*cos(v*2.57+k)-.23*abs(u-.5)+.097*cos(v*5.34+j)
  return [[.111+a+shift*m,mix(-.05,1.913,v),z+.049+.0043*sin(19.4*v+j+k)], [64.499+.101*k+a*.861,.239+k*.231-v*.856],gain]
 },S.timber,tint)
 if(lod===2)return
 for(let a of [y0,y1]){
  g.beam([.11,a,0.],[.108,a,.119],.028,S.timber,0x815231,lod?5:8)
  const b=1-2*(a>1.)
  for(let l=0;l<(lod?1:3);l++){
   const at=a+b*(.055+l*.018)
   g.beam([.069,at,.089],[.154,at,.091],lod?.014:.0055,S.reed,0xdac195,lod?4:6)
  }
 }
 if(lod)return
 // Small stepped fields of mineral pigment on the upright. Each painted
 // lozenge has a worn edge set into the wood, never a floating plane.
 for(let i=0;i<5;i++){
  const b=Y+.260*(i-2),x=.111+r(-.0026,.0026),w=.028,d=.061
  for(const t of [1.,.562]){
   const at=.095-.0016*t+.0043*sin(19.4*((b+.05)/1.963)+2.5+k)
   g.panel([[x,b-t*d,at],[x+t*w,b,at],[x,b+t*d,at],[x-t*w,b,at]],
      S.lime,t===1?0xdcc9a7:chroma,[[0,.13],[.024,.068],[0,0],[-.024,.068]],[.778,.96,1.,.831])
  }
 }
}
export function openingKits(pack){
 for(let k=0;k<5;k++){
  pack.kit('bearing'+k,332719+k,(g,l)=>cap(g,l,k),provisions)
  pack.kit('stool'+k,8137+k,(g,l)=>blocks(g,l,k),{...provisions,second:31,far:79})
  pack.kit('upright'+k,84009+k,(g,l)=>paintedPost(g,l,k),{...provisions,first:11,second:29,far:58})
 }
}
