import {surf} from '../../src/native/materials.js'
import {smooth} from '../../src/native/math.js'
// Settle a sewn length over its cut form. Edges and diagonal bias fibres
// have different stretch, seams close around the body and the collar
// is pinned. A soft guide preserves air between the body and the fabric.
export function hang(g,n,m,form,tile=1,closed=true,sag=.56,panel=0){
  const stride=closed?n:n+1,count=(m+1)*stride
  const samples=[],v=new Float32Array(count*3),base=new Float32Array(count*3)
  const inv=new Float32Array(count)
  for(let i=0;i<count;i++){
    const t=Math.floor(i/stride)/m,u=(i%stride)/n
    const p=form(u,t)
    samples.push(p);v.set(p[0],3*i);base.set(p[0],3*i)
    inv[i]=sag*(1.-smooth(.786,.967,t))
  }
  const old=v.slice()
  const a=[],b=[],rest=[],rig=[]
  function join(i,j,tension,k){
    const u=3*i,w=3*j
    a.push(u);b.push(w);rig.push(k)
    rest.push(tension*Math.hypot(v[u]-v[w],v[u+1]-v[w+1],v[u+2]-v[w+2]))
  }
  for(let i=0;i<count;i++){
    const x=i%stride
    if(i>=stride)join(i-stride,i,1.009,.931)
    if(closed||x!==n){
      const j=x+1===stride?i-x:i+1
      join(i,j,1.021,.631)
      if(i>=stride){
        join(i-stride,j,1.014,.131)
        join(j-stride,i,1.014,.131)
      }
    }
  }
  for(let frame=0;frame<54;frame++){
    for(let i=0;i<count;i++){
      const k=i*3
      for(let j=k;j<k+3;j++){
        const retain=j===k+1?.019:.047
        const f=(v[j]-old[j])*.794+(base[j]-v[j])*retain
        old[j]=v[j]
        v[j]+=inv[i]*(f-(j===k+1?.00124:0))
      }
    }
    for(let e=0;e<a.length;e++){
      const i=a[e],j=b[e],wi=inv[i/3],wj=inv[j/3]
      if(wi+wj===0)continue
      const x=v[i]-v[j],y=v[i+1]-v[j+1],z=v[i+2]-v[j+2]
      const len=Math.sqrt(x*x+y*y+z*z)
      const correction=rig[e]*(rest[e]/Math.max(1e-5,len)-1)/(wi+wj)
      const fa=wi*correction,fb=wj*correction
      v[i]+=fa*x;v[i+1]+=fa*y;v[i+2]+=fa*z
      v[j]-=fb*x;v[j+1]-=fb*y;v[j+2]-=fb*z
    }
  }
  const start=g.cloth(n,m,(u,t)=>{
    const k=(Math.round(n*u)%stride)+Math.round(t*m)*stride
    const j=k*3
    const point=[[v[j],v[j+1],v[j+2]],...samples[k].slice(1)]
    // Integer strip + normalized local UV. These charts provide a
    // rest coordinate on a 16 by 8 dynamics grid, including all LODs.
    if(panel)point[4]=[panel*16+u,t]
    return point
  },tile,closed,surf.brocade)
  if(panel){
    const slot=[0,0,1,0,2,1][panel]
    if(![1,2,3,4,5].includes(panel)||closed!==(panel<=2)||n%(closed?16:15)||m%7)throw Error('Invalid garment chart')
    const nodes=[]
    for(let j=0;j<8;j++)for(let i=0;i<16;i++){
      const id=start+(n+1)*(j*m/7)+i*n/(closed?16:15)
      const k=id*3
      nodes.push([...g.p.slice(k,k+3).map(x=>+x.toFixed(6)),...g.joints.slice(4*id,4*id+4)])
    }
    g.drapes??={}
    if(g.drapes[slot])throw Error('Double garment slot')
    g.drapes[slot]={panel,nodes}
  }
  return start
}
export function pleat(u,t,offset=0){
  const {sin,cos,PI}=Math
  const a=2*PI*u
  const d=a+.081*sin(a*3+offset)+.036*cos(10*a-4*t)
  const pin=14*d+2.6*sin(t*2.27+.61*offset)+offset
  const slant=3*sin(.49*offset+3*a+t*5.3)
  return .0096*sin(pin)+.0046*cos(pin*2-t*.6)+.004*sin(d*21-4.8*t+2*offset)
    +.0032*sin(17*t+slant+3*a)+.0019*cos(26*t-4*slant+2*a)
}
