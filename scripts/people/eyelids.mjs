// Lash guides move with exactly the same local expression keys as the
// lid rim. The fitted proxies are the roots, not the visible geometry.
// The free ends curve forwards, then lift. Neighbours share direction,
// while width, length, orientation and melanin vary per filament.
import {Vector3} from 'three'
import {random,smooth} from '../../src/native/math.js'
import {surf} from '../../src/native/materials.js'

const {min,max,sqrt,sin,cos,abs,PI}=Math
const mix=(a,b,k)=>a+k*(b-a)
const V=(...q)=>new Vector3(...q)
function row(shape,indices,side){
  const points=indices.map(i=>i+(side<0?shape.p.length/2:0))
  const dist=[0]
  for(let k=1;k<points.length;k++)dist.push(dist[k-1]+shape.p[points[k]].distanceTo(shape.p[points[k-1]]))
  const length=dist.at(-1)
  return t=>{
    const x=min(length,max(0,t*length))
    let k=0
    while(k+2<points.length&&dist[k+1]<x)k++
    const u=(x-dist[k])/(dist[k+1]-dist[k])
    const a=points[k],b=points[k+1]
    const bind=(i,p)=>{
      const [id,j,k,wa,wb,wc]=shape.fitting[i]
      return j===undefined?[[id,p]]:[[id,p*wa],[j,p*wb],[k,p*wc]]
    }
    return {p:shape.p[a].clone().lerp(shape.p[b],u),links:[...bind(a,1-u),...bind(b,u)]}
  }
}
function thread(w,expr,a,b,c,wide,normal,colour,links){
  // Three-sided profile in projection, tapered to a point. Negative
  // U differentiates it from the combed scalp during mesh reduction.
  const id=w.p.length/3
  for(let j=0;j<=2;j++){
    const t=j*.5
    const q=a.clone().lerp(b,t).lerp(b.clone().lerp(c,t),t)
    const v=wide*(1-.63*t)
    const count=j===2?1:2
    for(let i=0;i<count;i++){
      const at=q.clone().addScaledVector(normal,count===1?0:(i-.5)*v)
      const point=w.point(at.toArray(),[t-1.1,i],colour,surf.tress,4)
      expr.track(point,links)
    }
  }
  w.indices.push(id,id+1,id+2,id+1,id+3,id+2,id+2,id+3,id+4)
}
export function fringe(w,expr,shape,style){
  const rng=random(370041+style.kind*5722)
  const R=(a,b)=>mix(a,b,rng())
  const upper=[21,24,20,19,18,1,0,2,3,4,5,6,7]
  const lower=[23,17,51,16,15,14,13,12,11,10,50,9]
  for(const side of [1,-1]){
    for(const top of [true,false]){
      const root=row(shape,top?upper:lower,side)
      const n=top?61:26
      for(let i=0;i<n;i++){
        const u=.082+.891*(i+R(.03,.97))/n
        const t=u+.006*sin(41*u+side)+.0024*sin(81*u)
        const {p,links}=root(t)
        const rootY=top?R(-.00027,.00024):R(-.00059,-.00019)
        const start=p.add(V(0,rootY,-.00012))
        const growth=Math.pow(sin(PI*(t*.907+.022)),.637)
        const length=(top?.0066:.00313)*(.38+.68*growth)*R(.671,1.12)
        const sweep=side*(t*.724-.197+.121*sin(27*u)+R(-.16,.16))
        const tip=top?R(.186,.713):R(-.758,-.357)
        const curve=top?R(-.171,.026):R(-.328,-.097)
        const bend=start.clone().addScaledVector(V(sweep*.411,curve,.631),length)
        const end=start.clone().addScaledVector(V(sweep,tip,sqrt(max(.11,1-tip*tip-sweep*sweep*.642))),length)
        const dark=R(.62,1.63)*(top?1.:1.66)
        const c=[.016*dark,.009*dark,.0067*dark]
        const width=(top?.000194:.000152)*R(.66,1.3)
        thread(w,expr,start,bend,end,width,V(1.,-.17*sweep,-.2*sweep).normalize(),c,links)
      }
    }
  }
}
// Break the upper and inner edges of the fitted brow. A bed of fine
// hairs stays on the reduced mesh. The near strands are separate, with
// a rising angle at the nose and a flatter sweep towards the temple.
export function arch(w,expr,shape,style){
  const rng=random(27148+style.kind*9301)
  const R=(a,b)=>mix(a,b,rng())
  const thick=R(.83,1.16)
  for(const side of [-1,1]){
    const bottom=row(shape,[35,25,24,26,27,28,29,30,31,32,33,34],side)
    const ridge=row(shape,[59,58,48,49,50,51,52,53,54,55,56,57],side)
    const top=row(shape,[47,46,36,37,38,39,40,41,42,43,44,45],side)
    const point=(u,t)=>{
      const r=ridge(u),q=(t<.5?bottom:top)(u)
      const k=abs(2*t-1)
      return {p:r.p.lerp(q.p,k),links:[...r.links.map(([i,w])=>[i,w*(1-k)]),...q.links.map(([i,w])=>[i,w*k])]}
    }
    const count=Math.round((style.woman?122:159)*thick)
    for(let j=0;j<count;j++){
      const u=(j+R(.12,.88))/count
      const rise=(1-smooth(.0,.247,u))*.663
      const v=R(-.18,.842)
      const to=min(1,u+R(.042,.146)*(1-rise))
      const tip=v+R(-.042,.502)+rise*R(.183,.657)
      const a=point(u,v)
      const p=a.p
      const end=point(to,min(1.244,tip)).p
      p.z-=.00019
      end.z+=.00047
      const lift=R(.00034,.00094)
      const mid=p.clone().lerp(end,.43).add(V(0,lift*(.76-.91*u),lift))
      const along=end.clone().sub(p)
      const normal=V(-along.y,along.x,0).normalize()
      if(along.lengthSq()<.00001**2)continue
      const light=R(.593,1.823)*(rng()<.141*style.age?4.21:1.)
      thread(w,expr,p,mid,end,R(.000136,.000267),normal,[.019*light,.011*light,.008*light],a.links)
    }
  }
}
