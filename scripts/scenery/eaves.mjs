// A packed-earth terrace resting on cane and roundwood. The field of
// the deck is planar to support the walking surface. Only the last 21 cm
// turn down. The width of this return is independent of the house length.
import {workshop,colors,cross,sub,unit} from './workshop.mjs'
import {role,surf as S} from '../../src/native/materials.js'
const {PI,sin,cos,max,min,exp,round}=Math
const profile=[
  // Projection (metres from the outer wall of the cap), fraction up.
  // Tongue of lime, slumped edge of the clay bed and a returning soffit.
  [[-.211,1.],[-.092,1.],[-.041,.976],[-.009,.889],[.004,.734],[-.011,.451],[-.019,.267],[-.041,.147],[-.097,.056],[-.169,.017],[-.211,0]],
  [[-.211,1.],[-.077,1.],[-.018,.961],[.019,.894],[.017,.716],[-.006,.683],[-.058,.623],[-.061,.237],[-.094,.161],[-.137,.081],[-.211,0]],
  [[-.211,1.],[-.156,.977],[-.116,.901],[-.092,.693],[-.083,.467],[-.047,.402],[.004,.339],[.011,.131],[-.016,.036],[-.097,-.024],[-.211,0]],
  [[-.211,1.],[-.094,1.03],[-.023,.998],[.011,.861],[-.019,.679],[-.053,.648],[-.061,.408],[-.041,.261],[-.068,.064],[-.105,.011],[-.211,0]]
]
const angle=[[1,0],[0,1],[-1,0],[0,-1]]
const white=0xffffff
const wave=(a,p)=>.47*sin(a+p)+.37*cos(a*2.31+p*.23)+.16*cos(a*3.6-p*.65)
function coping(kind,close){
  const g=workshop(269131+kind*351)
  const p=profile[kind]
  const wear=[1.27,.927,.574,1.16][kind]
  const trim=[0xc18158,0xbd956e,0xa55437,0x8e6943][kind]
  // Position is split into a fraction of the wall along its run and
  // a small linear offset in both horizontal directions. Keep corners
  // coincident, including where the sections meet at a small mitre.
  function corner(plane,u,y,r,drift=0){
    const [c,s]=angle[plane]
    const a=u-.5
    const x=c*a+s*.5,z=c*.5-s*a
    const along=2*a*r+drift
    return {x,y,z,dx:along*c+s*r,dz:r*c-s*along}
  }
  function vertex(q,n,face,mat,tint,gain,take){
    const {x,y,z,dx,dz}=q
    const k=g.point([x,y,z],n,[face,0],mat,tint,gain)
    shifts.push([round(dx*8192),round(dz*8192),take])
    return k
  }
  const shifts=[]
  const perimeter=[[],[]]
  const actual=({x,y,z,dx,dz})=>[x*9.15+dx,y*.303,z*5.81+dz]
  for(let face=0;face<4;face++){
    const {r}=colors(62779+kind*3111+923*face)
    const a=r(.25,7.95),b=r(-2.77,4.787)
    const same=face%2===0,n=close?(same?34:23):(same?7:5)
    const holes=Array.from({length:4},()=>[r(.047,.979),r(.031,.089),r(.229,.862),r(.151,.481)])
    // Vertical leakage and delamination, with smaller chips at the
    // surface of the plaster. Midrange keeps the same larger accidents.
    function ring(i,j){
      const u=i/n,q=u*2-1
      const [depth,t]=p[j]
      const fade=(1-q**6)*sin(j/10*PI)**.72
      let age=0
      for(const [cx,bw,cy,bh] of holes){
        const x=(u-cx)/bw,y=(t-cy)/bh
        age+=exp(-x*x-y*y)
      }
      const long=wave(u*14.971+t*.57,a)
      const grain=wave(u*79.2+t*2.,b)
      const soot=wave(u*43.+t,a)
      const sink=fade*wear*(age*.678+.261*long+.131*grain)
      const d=depth+.016*fade*soot-.069*sink
      const height=t+(.118*long+.037*grain)*fade*wear-.069*sink
      const drift=.017*fade*wave(u*31+t,b)
      const coord=corner(face,u,height,d,drift)
      const lift=1.-.228*max(0,sink)+.073*soot+.063*grain*fade
      return {coord,pos:actual(coord),gain:lift}
    }
    const grid=Array.from({length:n+1},(_,i)=>p.map((_,j)=>ring(i,j)))
    for(let i=0;i<n;i++){
      perimeter[0].push(grid[i][10].coord)
      perimeter[1].push(grid[i][0].coord)
    }
    const rows=close?[0,1,2,3,4,5,6,7,8,9,10]:kind===0?[0,2,4,7,10]:[0,2,3,4,6,7,9,10]
    for(let k=1;k<rows.length;k++){
      const from=rows[k-1],to=rows[k]
      const facing=same?2:0
      const mat=kind===1&&from===6?S.earth:kind===3&&from>=5&&from<=6?S.timber:S.lime
      const color=mat===S.lime?(kind===2&&from>=6?0xe0ab85:white):trim
      const shade=(mat===S.timber?1.33:mat===S.earth?1.17:1)*(from>7?.761:1.)
      const take=mat===S.lime?(kind===2&&from>=6?.29:1):.16
      const plane=from<2||to>=10?1:facing
      // Bottom-to-top cross product gives the outward face on a
      // clockwise run. Do not smooth through the highlighted lips.
      let last
      for(let i=0;i<=n;i++){
        const above=grid[i][from],below=grid[i][to]
        const v=sub(above.pos,below.pos)
        const u=sub(grid[min(n,i+1)][from].pos,grid[max(0,i-1)][from].pos)
        const normal=unit(cross(u,v))
        const high=vertex(above.coord,normal,plane,mat,color,above.gain*shade,take)
        const low=vertex(below.coord,normal,plane,mat,color,below.gain*shade,take)
        if(i)g.index.push(last+1,low,high,high,last,last+1)
        last=high
      }
    }
  }
  // Copy every station of the lip to both decks. A four-corner cap
  // splits from the rim under the common world-space clay deformation.
  for(const y of [0,1]){
    const pt=q=>vertex(q,[0,2*y-1,0],1,S.lime,white,y?.91:.548,1)
    const index=perimeter[y].map(pt)
    const middle=pt({x:0,y,z:0,dx:0,dz:0})
    if(!y)index.reverse()
    for(let i=0;i<index.length;i++)g.index.push(index[i],index[(i+1)%index.length],middle)
  }
  const geo=g.finish()
  for(const [i,[a,b,d]] of shifts.entries()){
    geo.attributes.joint.setXY(i,a,b)
    geo.attributes.dye.setX(i,d)
  }
  return geo
}
export function eaves(mesh){
  for(let kind=0;kind<4;kind++)for(const near of [false,true]){
    mesh('yard_cap'+kind+(near?'':'L'),coping(kind,near),S.lime,role.edge)
  }
}
