// A canal-side agave. The youngest rolled blades protect the heart.
// Successively older blades open out, take impressions from their
// neighbours and droop almost to the soil. Units are metres before the
// planter's transform. Use a chart per blade for the impressed edges.
import * as T from 'three'
import {random} from '../../src/native/math.js'
const {min,max,sin,cos,pow,abs,sqrt,PI}=Math
const clamp=x=>min(1,max(0,x))
const arc=2.39996323
const up=new T.Vector3(0,1,0)
const C=hex=>new T.Color(hex)
export function maguey(){
  const rand=random(81633),r=(a,b)=>a+(b-a)*rand()
  const positions=[],colors=[],indices=[],uv=[]
  const count=24
  const point=(p,c,x,y)=>{
    const i=positions.length/3
    positions.push(p.x,p.y,p.z)
    colors.push(c.r,c.g,c.b)
    uv.push(x,1-y)
    return i
  }
  // The bite in the margin and the lip are shared by the tooth and
  // the blade. No floating serrations even in silhouette.
  for(let j=0;j<count;j++){
    const age=(j+.31)/(count-.22)
    const dry=j>=count-3
    const a=j*arc+r(-.098,.098),lean=r(-.14,.14),twist=r(-.38,.38)
    const offset=r(-.06,.096),top=r(-.28,.32)
    const radius=(.043+.849*pow(age,1.13))*r(.863,1.035)
    const height=(1.08-.899*pow(age,1.31))*r(.905,1.049)
    const length=.068+.071*sin(PI*pow(age,.84))
    const spread=.51*age
    const width=length*r(.79,1.051)
    const fan=j<4?.49+.078*j:1
    const root=.018+.144*age
    const stale=clamp((age-.68)*2.92)
    const shade=C(0x486854).lerp(C(0x56827d),r(.19,.83))
      .lerp(C(0x84914c),stale*r(.36,.67)).lerp(C(0x9f6938),dry?r(.44,.8):0)
    const baseHue=C(0x708147).lerp(shade,.75)
    const bright=r(.84,1.124)
    const tip=.972-r(.019,.113)*stale
    const spine=C(dry?0x714025:0x372519)
    const samples=[0,.083,.16,.238,.318,.401,.484,.572,.657,.731,.805,.873,.932,.976,1]
    const cross=[-1,-.84,-.19,.19,.84,1]
    const chart=8+2*j
    const endRow=samples.length-1
    const rowVerts=cross.length
    const vertex=positions.length/3
    for(let m=0;m<=endRow;m++){
      const v=samples[m],shoulder=sin(PI*v),curve=a+lean*v+offset*shoulder
      const ray=new T.Vector3(sin(curve),0,cos(curve))
      const rad=root+radius*(.171*v+.829*v**1.426)
      const bend=(.022+spread*.314)*shoulder
      const y=-.033+height*v+bend+top*age*v*v*(v-.786)
      const centre=ray.clone().multiplyScalar(rad).addScaledVector(up,y)
      const slope=ray.clone().multiplyScalar(radius*(.171+1.182*v**.426))
        .addScaledVector(up,height+(.022+spread*.314)*PI*cos(PI*v)+top*age*v*(3*v-1.572)).normalize()
      const across=new T.Vector3(cos(curve),0,-sin(curve)).applyAxisAngle(slope,twist*v)
      const normal=new T.Vector3().crossVectors(slope,across).normalize()
      const opening=clamp((1-v)*1.346)
      const w=max(.0012,width*(.58+.574*sin(v*PI+.346))*pow(opening,.642)*fan)
      const cup=w*(.938-.53*sqrt(age))*(1-.52*v)
      const gain=(.142+.939*sqrt(v))*bright*(1.-.13*age)
      const leaf=baseHue.clone().lerp(shade,clamp(2.13*v)).multiplyScalar(gain)
      const extremity=clamp((v-tip)/(.995-tip))
      for(let k=0;k<rowVerts;k++){
        const z=cross[k],q=abs(z)
        const boundary=k===0||k===rowVerts-1
        const curl=cup*(z*z-.102)+.009*shoulder*sin(z*1.6+j+v*5.73)
        const p=centre.clone().addScaledVector(across,w*z*(boundary?r(.944,1.036):1))
          .addScaledVector(normal,curl-(boundary?.018*w:0))
        const c=leaf.clone().multiplyScalar((.922+.164*q)*r(.949,1.041))
        if(boundary)c.lerp(C(0xc4b87f),r(.059,.19)*(v+.15))
        if(v>.84)c.lerp(spine,extremity**2)
        const index=point(p,c,chart+.5+.481*z,v)
        if(k&&m){
          const b=index-rowVerts
          indices.push(b-1,index-1,b,b,index-1,index)
        }
      }
    }
    // A worn, hooked thorn at each notch. Its base sits partly inside
    // the leaf, sharing the same chart.
    const at=i=>new T.Vector3().fromArray(positions,3*i)
    for(const side of [-1,1]){
      for(let m=2;m<endRow-1;m++){
        const i=vertex+rowVerts*m+(side===1?rowVerts-1:0)
        const a=at(i),out=a.clone().sub(at(i-side)).normalize()
        const along=at(i+rowVerts).sub(at(i-rowVerts)).normalize()
        const step=r(.0031,.0091)*(.54+age*.64)
        const x=chart+(side===1?.991:.009),v=samples[m]
        const tooth=spine.clone().multiplyScalar(r(.893,1.34))
        const l=point(a.clone().addScaledVector(along,-step*.913).addScaledVector(out,-.0015),tooth,x,v-.003)
        const u=point(a.clone().addScaledVector(along,step*.68).addScaledVector(out,-.0015),tooth,x,v+.003)
        const tip=point(a.clone().addScaledVector(out,step).addScaledVector(along,step*r(-1.1,.6)),tooth,x+.008*side,v)
        indices.push(l,u,tip)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  return g
}


// A shallow bed worn into the causeway. Normalized to the existing
// 3.74 x 1.25 m patch. The outer vertices die into the pavement. A few
// broken pieces of volcanic stone sit in the folds near the stem.
export function bankSoil(){
  const rnd=random(8237),r=(a,b)=>a+(b-a)*rnd()
  const xyz=[],st=[],rgb=[],indices=[]
  const vertex=(x,y,z,c)=>{
    const id=xyz.length/3
    xyz.push(x,y,z);st.push(x-8,1-z);rgb.push(...c)
    return id
  }
  const face=(a,b,c)=>indices.push(a,b,c)
  const width=22,depth=9
  // Soft continuous footprint plus narrow runnels along the street.
  function level(x,z){
    const ramp=sin(41*x+8*z)*.031+cos(33*z-14*x)*.04+sin(16*x+5*z)*.049
    const side=abs(z-.043*sin(x*9.83))*2.28
    const end=abs(x)*2.22
    const d=pow(end**3.62+side**3.62,1/3.62)
    const fringe=clamp((1.071+1.27*ramp-d)*3.177)
    const pile=.47+.054*sin(x*47)+.076*sin(23*z-5*x)+.193*cos(x*13-z*3)
    return -.163+fringe*(pile+.136)+ramp
  }
  for(let j=0;j<=depth;j++)for(let i=0;i<=width;i++){
    const x=(i+r(-.26,.26))/width-.5
    const z=(j+r(-.26,.26))/depth-.5
    const y=level(x,z)+r(-.052,.049)
    const t=(.65+rnd()*.47)*(.904+.39*y)
    const k=vertex(x,y,z,[1.346*t,1.366*t,1.42*t])
    if(i&&j){
      const a=k-width-2,b=k-width-1,c=k-1
      if(rnd()>.5){face(a,c,k);face(a,k,b)}
      else{face(c,k,b);face(a,c,b)}
    }
  }
  for(let j=0;j<29;j++){
    const x=r(-.396,.387),z=r(-.34,.338),base=level(x,z)-.047
    if(base<.061)continue
    const size=r(.016,.062),h=size*r(.41,.87)/.115,theta=r(0,6.28)
    const pigment=rnd()
    const t=r(.78,2.64)
    const tint=pigment<.31?[.92,1.29,1.892]:[1.472,1.364,1.179]
    const top=vertex(x,base+h,z,tint.map(c=>c*t))
    for(let i=0;i<5;i++){
      const a=theta+2*PI*i/5
      const u=x+sin(a)*size*r(.72,1.1)/3.74
      const v=z+cos(a)*size*r(.626,.94)/1.25
      const k=vertex(u,base-.08+r(-.079,.046),v,tint.map(c=>c*t*.49))
      if(i)face(top,k-1,k)
      if(i===4)face(top,k,top+1)
    }
  }
  const g=new T.BufferGeometry()
  for(const [name,data,stride] of [['position',xyz,3],['uv',st,2],['color',rgb,3]])
    g.setAttribute(name,new T.Float32BufferAttribute(data,stride))
  g.setIndex(indices);g.computeVertexNormals()
  return g
}
