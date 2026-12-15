// Authoring tools for the street, quay and house kits. Coordinates are
// in metres. Separate normals and physical UVs survive asset compression.
import * as T from 'three'
import {linear,random} from '../../src/native/math.js'
import {surf as S} from '../../src/native/materials.js'
const {min,max,cos,sin,sqrt,hypot,abs,PI}=Math
export const tau=2*PI
export const offset=(p,a,k=1)=>[p[0]+a[0]*k,p[1]+a[1]*k,p[2]+a[2]*k]
export const sub=(p,a)=>[p[0]-a[0],p[1]-a[1],p[2]-a[2]]
export const scale=(a,f)=>[a[0]*f,a[1]*f,a[2]*f]
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export const unit=a=>scale(a,1/(hypot(...a)||1))
export const mix=(a,b,t)=>a+(b-a)*t
export const lerp=(a,b,k)=>offset(a,sub(b,a),k)
export function colors(seed){
  const rng=random(seed),pick=a=>a[rng()*a.length|0]
  const r=(a=0,b=1)=>mix(a,b,rng()),chance=v=>rng()<v
  return {r,pick,chance,rng}
}
export function workshop(seed){
  const {r,pick,chance,rng}=colors(seed)
  const bases=[]
  function seat(p,radius,height=radius,strength=1){
    if(p[1]<.061)bases.push([...p,radius,height,strength])
  }
  const pos=[],norm=[],st=[],col=[],layer=[],index=[],joints=[],wind=[]
  function point(p,n,uv,id,color,gain=1,move=0,dye=0){
    const c=typeof color==='number'?linear(color):color
    pos.push(...p);norm.push(...n);st.push(...uv)
    col.push(c[0]*gain,c[1]*gain,c[2]*gain)
    layer.push(id);joints.push(move,dye);wind.push(move)
    return pos.length/3-1
  }
  function panel(q,id,color,uv,light,normal,flip=false){
    const a=cross(sub(q[1],q[0]),sub(q[2],q[0]))
    const b=q.length===4?cross(sub(q[2],q[0]),sub(q[3],q[0])):a
    const n=normal||unit(offset(a,b)),k=pos.length/3
    for(let i=0;i<q.length;i++)point(q[i],n,uv[i],id,color,light?.[i]??1)
    if(flip)index.push(k,k+2,k+1)
    else index.push(k,k+1,k+2)
    if(q.length>3)index.push(k,k+2,k+3)
  }
  function sheet(nx,ny,place,id,color,flip=false){
    const start=pos.length/3
    const rows=[]
    for(let i=0;i<=ny;i++)rows.push(Array.from({length:nx+1},(_,j)=>place(j/nx,i/ny,j,i)))
    for(let i=0;i<=ny;i++){
      const row=rows[i],prev=rows[max(0,i-1)],next=rows[min(ny,i+1)]
      for(let j=0;j<=nx;j++){
        const [p,uv,gain=1,c=color,move=0,dye=0,n]=row[j]
        const u=sub(row[min(nx,j+1)][0],row[max(0,j-1)][0])
        const v=sub(next[j][0],prev[j][0])
        const face=flip?cross(v,u):cross(u,v)
        point(p,n??(hypot(...face)<1e-9?[0,1,0]:unit(face)),uv,id,c,gain,move,dye)
        if(i&&j){
          const t=start+i*(nx+1)+j
          if(flip)index.push(t-nx-2,t,t-nx-1,t,t-nx-2,t-1)
          else index.push(t-nx-2,t-nx-1,t,t,t-1,t-nx-2)
        }
      }
    }
  }
  // Parallel-transport a local frame. Tubes can taper, change section,
  // twist, and carry a continuously parameterised surface along a bend.
  function tube(line,points,id,color,options={}){
    const {repeat=1,end=false,u0=r(),v0=r(),up=[0,1,0],facets=0,twist=0}=options
    let side=up,run=0,prev=null,last=null
    for(let i=0;i<line.length;i++){
      const p=line[i],radius=p[3],depth=p[4]??radius
      const axis=unit(sub(line[min(line.length-1,i+1)],line[max(0,i-1)]))
      if(abs(axis[0]*side[0]+axis[1]*side[1]+axis[2]*side[2])>.997)side=abs(axis[0])>.79?[0,0,1]:[1,0,0]
      const other=unit(cross(axis,side))
      side=unit(cross(other,axis))
      const row=pos.length/3
      if(prev)run+=hypot(...sub(p,prev))
      let begin
      for(let j=0;j<=points;j++){
        const f=j/points,t=tau*f+twist*run
        const a=cos(t),b=sin(t)
        const n=unit(offset(scale(side,a*depth),other,b*radius))
        const q=offset(offset(p,side,a*radius),other,b*depth)
        const gain=(p[5]??1)*(1+facets*sin(t*3.-.1*run))
        const k=point(q,n,[u0+f*(options.wrap??1),v0+run*repeat],id,color,gain,p[6]??0)
        if(j===0)begin=k
        if(j&&i>0)index.push(last+j-1,last+j,k,k,k-1,last+j-1)
      }
      if(end&&(i===0||i===line.length-1)){
        const d=pos.length/3,sgn=i?1:-1
        for(let j=0;j<points;j++){
          const q=pos.slice((begin+j)*3,(begin+j)*3+3)
          point(q,scale(axis,sgn),[u0+cos(tau*j/points)*radius,v0+sin(tau*j/points)*depth],id,color,(p[5]??1)*1.11)
          if(j>=2)index.push(d,d+j-1,d+j)
        }
      }
      prev=p;last=row
    }
  }
  function beam(a,b,radius,id=S.timber,color=0xffffff,n=7,extra={}){
    tube([[...a,radius],[...b,radius]],n,id,color,{end:true,repeat:.76,wrap:max(.34,radius*5.2),...extra})
  }
  function finish(){
    const g=new T.BufferGeometry()
    for(const [name,data,w] of [['position',pos,3],['normal',norm,3],['color',col,3],['uv',st,2],['layer',layer,1],['joint',joints,2],['dye',wind,1]]){
      g.setAttribute(name,new T.Float32BufferAttribute(data,w))
    }
    if(bases.length)g.userData.bases=bases
    g.setIndex(index)
    return g
  }
  return {point,panel,sheet,tube,seat,beam,finish,index,r,rng,pick,chance}
}
