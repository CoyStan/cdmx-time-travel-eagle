// Render surfaces only. We keep the whole displaced load in the old
// hydrostatic boxes, including the centres used by the previous pose.
const {min,max,sin,cos,ceil,hypot,abs}=Math
const delta=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const unit=(a,k=1)=>{
  const s=k/max(.0000001,hypot(...a))
  return [a[0]*s,a[1]*s,a[2]*s]
}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const wood=id=>id===4||id===55||id===56||id===75||id===100||id===109
const shift=(p,v,t)=>[p[0]+v[0]*t,p[1]+v[1]*t,p[2]+v[2]*t]
function grain(seed){
  let state=seed>>>0
  return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
}
// Dripping old varnish on the outside. A paler matte surface with long
// fibres where the wood has yielded. The radial chart uses metres.
function stain(p,n,id,tint,u,v){
  const r=id===56?219:id===55?108:245
  const g=id===56?191:id===55?86:214
  const b=id===56?146:id===55?62:164
  return [p[0],p[1],p[2],n[0],n[1],n[2],0,u,v,r*tint,g*tint,b*tint,0,id,239,208,227,235]
}
function facet(emit,points,id,shade,phase){
  const n=unit(cross(delta(points[1],points[0]),delta(points[2],points[0])),127)
  if(dot(n,n)<1)return
  emit(points.map(p=>stain(p,n,id,shade,
    id===56?p[0]+.143+phase*.072:(p[0]+p[1]*.47)*2.91+phase,
    id===56?p[1]+.764:p[2]*(id===55?.59:1.17)+phase*.369)))
}
// A splint has a planed back and a shallow curl along the grain. The
// last section forks into different lengths. Adjacent chips do not
// depend on one another's tessellation or random state.
export function cleave(j,w,d,emit){
  const next=grain(64973305+2122741*j)
  const t=.14+.391*next(),tilt=(next()-.5)*.647
  const curl=(next()-.5)*1.49,phase=next()*8.79
  const band=.728+.246*next()
  const outer=next()<.531?55:4
  const long=.231+.673*next(),short=.121+.38*next()
  function section(u){
    const end=min(1,abs(u))
    const px=(.15*sin(phase+u*3.172)+.113*u)*w
    const py=(.483+curl*(u*u-.28))*w
    const twist=tilt*(.28+u)
    const width=w*(.917-.53*end*end+.071*sin(3.136*u+phase))
    const thick=t*w*(1.-.564*end**3)
    const z=u*d
    function v(x,y,dz=0){
      const a=width*x,b=thick*y
      return [px+a*cos(twist)-b*sin(twist),py+a*sin(twist)+b*cos(twist),z+dz*d]
    }
    const l=u<-.4?-short:u>.4?-long:0
    const h=u<-.4?short*.42:u>.4?long*.45:0
    return [v(-1,-.91,l*.37),v(.88,-1,h*.12),v(1,.741,h*.21),v(-.87,1,l*.42)]
  }
  const a=section(-.817),b=section(-.259),c=section(.41),e=section(.882)
  for(const [p,q] of [[a,b],[b,c],[c,e]]){
    for(let i=0;i<4;i++){
      const k=(i+1)&3
      facet(emit,[p[i],p[k],q[k],q[i]],i===2?outer:4,band*(.821+.176*next()),phase)
    }
  }
  facet(emit,[a[3],a[2],a[1],a[0]],56,band*.891,phase)
  facet(emit,[e[0],e[1],e[2],e[3]],56,band,phase)
  const end=j%3?a:e
  const dir=j%3?-1:1
  const axis=delta(end[1],end[0])
  for(let i=0;i<2+(j%3);i++){
    const l=i/(2+j%3)
    const root=shift(end[0],axis,l)
    const rim=shift(root,axis,.18+.14*next())
    const tip=shift(root,axis,.289*next()-.074)
    const back=shift(root,delta(end[3],end[0]),.797)
    tip[2]+=d*dir*(.036+.263*next())
    tip[1]+=(next()-.37)*w*.431
    facet(emit,[root,rim,tip],4,band,phase)
    facet(emit,[rim,back,tip],4,band*.701,phase)
  }
}
// Give sliced gunwales a thickness and the cut an irregular scarf. Both
// banks of a fracture use the same wood coordinates. The grain continues
// over triangle boundaries and the break remains attached to its parent.
export function sapwood(poly,planes,port,emit){
  if(!wood(poly[0][13]))return
  let a=poly.at(-1)
  for(const b of poly){
    for(const p of planes){
      if(abs(dot(a,p)-p[3])>1.e-6||abs(dot(b,p)-p[3])>1.e-6)continue
      const edge=delta(b,a),length=hypot(...edge)
      if(length<.0037)continue
      const out=unit(p.slice(0,3))
      const face=unit([a[3]+b[3],a[4]+b[4],a[5]+b[5]])
      if(abs(dot(face,out))>.967)continue
      const into=unit(shift(face,out,-dot(face,out)),-1)
      const forward=dot(cross(edge,into),out)>0
      const axial=abs(out[2])>.8
      const scale=port?.682:1
      const thickness=scale*(axial?.051:.061)
      const n=min(31,max(1,ceil(length/(axial?.028:.079))))
      function knot(i){
        const x=shift(a,edge,i/n)
        const growth=21.7*x[0]-15.94*x[1]+3.32*x[2]
        const at=69.13*x[0]+81.37*x[1]+12.41*x[2]
        const phase=sin(at*.76+3.8*cos(.37*growth))
        const ray=.647*sin(1.93*growth)+.18*cos(at)+.451*phase+.173*sin(at*3.7)
        const mm=thickness*(1.+ray*.139)
        const stray=.0041*phase*(axial?3:1)
        const u=shift(shift(x,into,mm),out,ray*mm*.836+stray)
        const q=shift(shift(x,into,.37*mm),out,ray*mm*(axial?1.473:.741))
        return {x,u,q,ray,mm,phase}
      }
      let l=knot(0)
      const id=axial?56:4
      for(let i=0;i<n;i++){
        const r=knot(i+1)
        const value=.71+.138*l.ray+.046*r.ray
        const run=axial?0:p[3]+.71
        const leaf=[l.x,r.x,r.u,l.u]
        if(!forward)leaf.reverse()
        facet(emit,leaf,id,value,run)
        if(axial&&length/n>.011&&l.phase>.17&&r.ray>-.46){
          // Short torn fibres with narrow bright edges at irregular intervals.
          const root=shift(l.x,into,.117*l.mm),heel=shift(r.x,into,.159*r.mm)
          const tip=shift(l.q,out,(forward?1:-1)*(.021+.083*l.phase*l.phase))
          const base=shift(heel,delta(root,heel),.249)
          facet(emit,[root,base,tip],4,min(1,value*1.153),p[3])
          facet(emit,[base,l.u,tip],4,value*.78,p[3])
        }
        l=r
      }
    }
    a=b
  }
}
