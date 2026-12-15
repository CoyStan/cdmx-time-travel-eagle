// Local +Z is the outside of a wall. Keep the bedding planes and the
// head joint continuous at all three viewing distances. Construction in m.
import {surf} from '../../src/native/materials.js'
import {colors,lerp,sub,cross,unit,offset} from './workshop.mjs'
import {linear} from '../../src/native/math.js'
const {abs,max,min,PI,sin,cos,hypot}=Math
const tint=(a,b,k)=>a.map((x,i)=>x*(1-k)+b[i]*k)
const adjust=(c,k)=>c.map(q=>q*k)
const clamp=x=>max(0,min(1,x))
const normal=(p,q,r)=>unit(cross(sub(q,p),sub(r,p)))
export function dressed(g,lod,opt){
  const {depth,width,height,seed,shelf=false,root=0}=opt
  const {r,chance}=colors(seed)
  const ash=linear(opt.color)
  const lime=linear(0xdfd0b6)
  const stone=linear(opt.core??0x907f6c)
  const w=width/2,h=height/2,d=depth/2
  const sideTint=tint(ash,stone,r(.03,.21))
  const rim=tint(ash,lime,r(.068,.253))
  const broken=tint(ash,stone,r(.28,.68))
  // The section is a chipped octagon. Shape randomness is consumed
  // before choosing tessellation so both smaller models keep the profile.
  const surface=opt.basalt?surf.basalt:surf.porphyry
  const b=shelf?.009:.0253
  const a=Array.from({length:8},()=>r(.78,2.28)*b)
  const chip=Math.floor(r(0,8))
  a[chip]*=r(1.3,2.33)
  const xy=[[-w+a[0],-h],[w-a[1],-h],[w,-h+a[2]],[w,h-a[3]],
    [w-a[4],h],[-w+a[5],h],[-w,h-a[6]],[-w,-h+a[7]]]
  const profile=xy.map(([x,y],i)=>{
    const strike=i===chip||((i+7)%8)===chip
    const lost=(strike?1.08:.33)*r(.66,1.35)*(shelf?.026:.059)
    const cut=lost+r(.006,.016)
    const cx=(w-cut)*x/w,cy=(h-cut*.78)*y/h
    return {x,y,cut,cx,cy,lost,front:d-r(0,.006),gain:r(.82,1.09),side:r(.93,1.065)}
  })
  const U=r(),V=r(),rate=r(.247,.463)
  const uv=(x,y)=>[U+x*rate,V+y*rate]
  const neck=profile.map(({x,y,cut})=>[x,y,d-cut])
  const head=profile.map(({cx,cy,front})=>[cx,cy,front])
  const back=profile.map(({x,y})=>[x,y,-d])
  const shoulder=profile.map(({x,y,cut})=>[x*.988,y*.988,shelf?-d*.19:root-y*.29859+.026])
  const anchor=profile.map(({x,y})=>[shelf?x:x*1.022,shelf?y:y*1.022,shelf?-d*.83:max(-d+.008,root-y*.29859-.056)])
  // A rough skin flanked by deep arrises. Use a local colour ramp at the
  // point of embedment to show contact even inside a cast shadow.
  function skin(p,i,depth){
    const bright=profile[i].gain
    const face=(.5+.5*p[1]/h)
    const rootAO=shelf?clamp((p[2]+d)/(.97*depth)):clamp((p[2]-root+.29859*p[1]+.035)/.161)
    return bright*(.67+.371*face)*(.413+.587*Math.sqrt(rootAO))
  }
  function plane(p,j,front=false){
    return front?uv(p[0],p[1]):uv(2*width+j,p[2])
  }
  function cap(list,out,detail){
    const pivot=[r(-.094,.094)*w,r(-.15,.15)*h,out?d-(detail?r(.001,.006):.002):-d]
    const gain=out?1:.34
    if(out&&detail&&!shelf){
      // A chisel splits an uneven face. The boundary follows the existing
      // arris through all LODs and the inner facets cross bedding planes.
      const layer=surf.porphyry
      const heart=list.map((p,i)=>{
        const q=lerp(p,pivot,r(.223,.691))
        q[2]+=r(-.018,.008)
        return q
      })
      for(let i=0;i<list.length;i++){
        const j=(i+1)%list.length
        const n=heart[i],m=heart[j]
        const face=i===chip?broken:sideTint
        for(const row of [[list[i],list[j],m],[m,n,list[i]],[n,m,pivot]]){
          const light=row.map(p=>.764+1.28*(p[2]-d)+r(-.083,.275))
          g.panel(row,layer,face,row.map(p=>plane(p,0,true)),light)
        }
      }
      return
    }
    for(let i=0;i<list.length;i++){
      const j=(i+1)%list.length
      const tri=out?[list[i],list[j],pivot]:[list[j],list[i],pivot]
      g.panel(tri,surface,out?sideTint:stone,tri.map(p=>plane(p,0,true)),
        [profile[i].side*gain,profile[j].side*gain,gain])
    }
  }
  function seam(A,B,facet){
    let run=0
    for(let i=0;i<8;i++){
      const j=(i+1)%8
      const width=hypot(...sub(A[i],A[j]))
      const q=[A[i],A[j],B[j],B[i]]
      const edge=!!(i%2)
      const color=facet?(i===chip?broken:rim):(edge?sideTint:ash)
      const values=q.map((p,k)=>skin(p,k===1||k===2?j:i,depth))
      const uvs=q.map((p,k)=>plane(p,run+(k===1||k===2?width:0)))
      if(lod===0&&facet&&width>.121){
        // Tangential flakes are cut into the bevel itself. Avoid a dark
        // patch floating on the outside or intersecting the next course.
        const A=lerp(q[0],q[1],r(.22,.73)),B=lerp(q[3],q[2],r(.21,.81))
        const norm=normal(q[0],q[1],q[2])
        const p=offset(lerp(A,B,.45),norm,-min(.009,width*.073)*r(.41,1.09))
        for(let k=0;k<4;k++){
          const l=(k+1)%4
          const tri=[q[k],q[l],p]
          g.panel(tri,surface,k===2?broken:color,[uvs[k],uvs[l],uvs[0].map((p,i)=>.51*p+.49*uvs[2][i])],
            [values[k],values[l],skin(p,i,depth)*.82])
        }
      }else g.panel(q,surface,color,uvs,values)
      run+=width
    }
  }
  if(lod===2){
    // Six faces at skyline scale. Preserve all four support planes.
    const pts=z=>[[-w,-h,z],[w,-h,z],[w,h,z],[-w,h,z]]
    const A=pts(-d),B=pts(d-.004)
    for(let i=0;i<4;i++){
      const j=(i+1)%4,q=[A[i],A[j],B[j],B[i]]
      const span=i%2?height:width
      const c=adjust(ash,i===0?.71:i===2?1:.864)
      g.panel(q,surface,c,[uv(0,-d),uv(span,-d),uv(span,d),uv(0,d)],[.425,.425,.963,.963])
    }
    g.panel(B,surface,sideTint,B.map(p=>plane(p,0,true)),[.81,.81,1,1])
    A.reverse()
    g.panel(A,surface,sideTint,A.map(p=>plane(p,0,true)),[.68,.68,.68,.68])
    return
  }
  if(lod===0){
    seam(back,anchor,false)
    seam(anchor,shoulder,false)
    seam(shoulder,neck,false)
  }else seam(back,neck,false)
  seam(neck,head,true)
  cap(head,true,lod===0)
  cap(back,false,false)
  if(lod)return
  // Mineral lenses with sloping sides. Individual bright and dark inclusions
  // are 3–20 mm across on a broken edge. Small enough to go below a pixel
  // before the first model transition.
  const count=shelf?10:13
  for(let j=0;j<count;j++){
    const x=r(-.69,.69)*w,y=r(-.45,.56)*h
    const rad=r(.0026,.0184),sy=r(.28,1.04),rot=r(-1.,1.)
    const ca=cos(rot),sa=sin(rot)
    const pts=[]
    const n=5+(j%3)
    const pale=chance(.432)
    const col=pale?rim:adjust(broken,r(.48,.82))
    const z=d+r(.0007,.0031)
    for(let i=0;i<n;i++){
      const t=i*2*PI/n
      const a=rad*r(.68,1.22)*cos(t),b=sy*rad*r(.71,1.12)*sin(t)
      pts.push([x+ca*a-sa*b,y+sa*a+ca*b,d-.023])
    }
    const peak=[x,y,z]
    for(let i=0;i<n;i++){
      const tri=[pts[i],pts[(i+1)%n],peak]
      g.panel(tri,surface,col,tri.map(p=>plane(p,0,true)),[.64,.64,1.11])
    }
  }
}
