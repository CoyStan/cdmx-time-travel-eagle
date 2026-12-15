// Local Catmull-Clark pass on the visible face. The stencil remains
// available to the performance bake so a smile has the same limit
// surface as the neutral portrait, including the UV chart boundaries.
import * as T from 'three'
const {min,max,abs,pow,sin,cos,PI}=Math
function mix(list){
  const out=new Map()
  for(const [items,value] of list){
    for(const [j,w] of items)out.set(j,(out.get(j)||0)+w*value)
  }
  return [...out].filter(([,w])=>abs(w)>1e-7)
}
const pair=(i,j)=>min(i,j)*1e6+max(i,j)
export function refine(g,include){
  const faces=[],uv=g.uv.slice(),p=g.p.slice(),faceWeights=g.faceWeights.slice()
  const stencil=[],lookup=new Map(),tex=new Map()
  const original=g.faces.filter(include),split=new Set(),ring=[],edge=new Map()
  const root=g.pivots[4]
  function local(id){
    const q=g.p[id]
    if(abs(q.x)>.153&&q.y>.796&&q.y<1.221){
      const arm=q.x<0?15:9
      if(q.distanceToSquared(g.pivots[arm])<.119**2||
         q.distanceToSquared(g.pivots[arm+1])<.081**2)return true
    }
    return q.y>root.y-.093&&q.y<root.y+.136&&abs(q.x)<.114&&q.z>root.z-.027
  }
  const data=original.map((f,j)=>{
    const n=f.length
    const centre=f.map(([i])=>[i,1/n])
    if(f.some(a=>local(a[0])))split.add(j)
    for(let k=0;k<n;k++){
      const a=f[k][0],b=f[(k+1)%n][0]
      const group=ring[a]??=[]
      group.push([b,j])
      const id=pair(a,b)
      if(!edge.has(id))edge.set(id,[])
      edge.get(id).push(j)
    }
    return centre
  })
  function store(w,i=p.length){
    const q=new T.Vector3()
    for(const [a,b] of w)q.addScaledVector(g.p[a],b)
    p[i]=q
    faceWeights[i]=mix(w.map(([a,b])=>[g.faceWeights[a],b]))
    stencil[i]=w
    return i
  }
  for(let i=0;i<ring.length;i++){
    const r=ring[i]
    if(!r||r.length<3||!r.every(([,j])=>split.has(j)))continue
    const n=r.length
    const a=g.p[i],inner=abs(a.x)<.024&&a.z>root.z+.071&&a.y<root.y+.01
    const amount=inner?.69:.94
    const w=[[[[i,1]],1-2*amount/n]]
    for(const [other,k] of r)w.push([[[other,1]],amount/(n*n)],[data[k],amount/(n*n)])
    store(mix(w),i)
  }
  function image(f){
    const id=uv.length
    uv.push([0,1].map(k=>f.reduce((a,[,j])=>a+g.uv[j][k],0)/f.length))
    return id
  }
  function middle(a,b){
    const id=pair(a[0],b[0])
    const adj=edge.get(id)
    if(!adj.some(i=>split.has(i)))return null
    if(!lookup.has(id)){
      const smooth=adj.length===2&&adj.every(i=>split.has(i))
      const w=[[[[a[0],.5],[b[0],.5]],smooth?.533:1]]
      if(smooth)for(const i of adj)w.push([data[i],.2335])
      lookup.set(id,store(mix(w)))
    }
    const t=pair(a[1],b[1])
    if(!tex.has(t))tex.set(t,image([a,b]))
    return [lookup.get(id),tex.get(t)]
  }
  for(let i=0;i<original.length;i++){
    const f=original[i],n=f.length
    const sides=f.map((a,j)=>middle(a,f[(j+1)%n]))
    if(sides.every(x=>!x)){faces.push(f);continue}
    const centre=[store(data[i]),image(f)]
    for(let j=0;j<n;j++){
      const l=sides[(j+n-1)%n],r=sides[j]
      if(split.has(i)){
        faces.push([f[j],r,centre,l])
      }else{
        if(r)faces.push([f[j],r,centre],[r,f[(j+1)%n],centre])
        else faces.push([f[j],f[(j+1)%n],centre])
      }
    }
  }
  return {p,uv,faces,faceWeights,stencil}
}

// Short incisal rows set back behind the fleshy lip margins. Use the
// inner lower lip track for the mandibular motion. Model only the visible
// crowns and leave the deeper mouth cavity to the topology of the face.
export function teeth(w,body,expression,style){
  const middle=body.p[520]
  const mm=.001
  const roll=(a,k)=>Math.sign(a)*pow(abs(a),k)
  for(const upper of [true,false]){
    let side=0
    for(let row=0;row<3;row++){
      const width=upper?[8.1,6.69,6.5][row]:[5.67,6.21,6.67][row]
      const ctr=side+width*.5
      for(const flip of [1,-1]){
        const start=w.p.length/3
        const angle=-.143*row+.039*cos(style.kind*1.232+flip*7.24+row)
        const shade=(upper?.265:.147)*(.97+.092*cos(17*row+style.kind*1.14))*(1.-.132*row)
        const seam=upper?-2.72+min(row,1)*.51-.21*row+.36*Math.sin(flip*5.7+style.kind):-3.12-.19*row
        w.cloth(10,6,(u,s)=>{
          const z=.5*PI*(s*2-1)
          const height=roll(sin(z),.448)
          const widthAt=roll(cos(z),.498)*(1+(upper?-1:1)*height*.046)
          const t=u*PI*2,lat=width*.51*roll(sin(t),.497)*widthAt
          const x=flip*ctr+lat
          const depth=(upper?-7.76:-11.19)-.0188*x*x+2.27*roll(cos(t),.587)*widthAt+lat*sin(angle)
          const y=seam+(upper?4.26*(height+1):3.52*(height-1))-.24*sin(angle)*lat
          const q=new T.Vector3(x*mm,y*mm,depth*mm).add(middle)
          const gain=shade*(.777+.165*roll(cos(t),.53)-.177*height)
          return [q.toArray(),[gain,gain*.812,gain*.592],4]
        },1,true,0)
        if(!upper)for(let j=start;j<w.p.length/3;j++)expression.track(j,[[557,1.]])
      }
      side+=width
    }
  }
}
