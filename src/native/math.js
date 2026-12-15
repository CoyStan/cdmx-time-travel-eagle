import {mat4,vec3} from 'gl-matrix'
const {sin,cos,PI,hypot}=Math
export const rad=PI/180
export const smooth=(a,b,x)=>{const f=Math.max(0,Math.min(1,(x-a)/(b-a)));return f*f*(3-2*f)}
export function random(seed){
  return ()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296
}
export function linear(hex){
  const channel=x=>{const v=(x&255)/255;return v<.04045?v/12.92:((v+.055)/1.055)**2.4}
  return [channel(hex>>16),channel(hex>>8),channel(hex)]
}
export class V3 {
  constructor(x=0,y=0,z=0){this.set(x,y,z)}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this}
  clone(){return new V3(this.x,this.y,this.z)}
  copy(v){return this.set(v.x,v.y,v.z)}
  array(){return [this.x,this.y,this.z]}
  add(v){return this.set(this.x+v.x,this.y+v.y,this.z+v.z)}
  sub(v){return this.set(this.x-v.x,this.y-v.y,this.z-v.z)}
  subVectors(a,b){return this.set(a.x-b.x,a.y-b.y,a.z-b.z)}
  multiplyScalar(v){return this.set(this.x*v,this.y*v,this.z*v)}
  negate(){return this.multiplyScalar(-1)}
  distanceToSquared(v){return (this.x-v.x)**2+(this.y-v.y)**2+(this.z-v.z)**2}
  distanceTo(v){return Math.sqrt(this.distanceToSquared(v))}
  setFromSpherical(s){const r=s.radius*sin(s.phi);return this.set(r*sin(s.theta),s.radius*cos(s.phi),r*cos(s.theta))}
}
export class Spherical {
  setFromVector3(v){
    this.theta=Math.atan2(v.x,v.z)
    this.radius=hypot(v.x,v.y,v.z)
    this.phi=Math.acos(v.y/(this.radius||1))
  }
}
export class Camera {
  position=new V3()
  rotation=new V3()
  aspect=16/9
  fov=47
  near=.077
  far=10000
  view=mat4.create()
  projection=mat4.create()
  matrix=mat4.create()
  inverse=mat4.create()
  getWorldDirection(out=new V3()){
    const {x:p,y:h}=this.rotation
    return out.set(-sin(h)*cos(p),sin(p),-cos(h)*cos(p))
  }
  lookAt(target){
    const {x,y,z}=this.position
    this.rotation.set(Math.atan2(target.y-y,hypot(x-target.x,z-target.z)),Math.atan2(x-target.x,z-target.z),0)
  }
  updateProjectionMatrix(){mat4.perspectiveZO(this.projection,this.fov*rad,this.aspect,this.far,this.near)}
  update(jitterX=0,jitterY=0){
    this.updateProjectionMatrix()
    this.projection[8]=jitterX;this.projection[9]=jitterY
    const v=this.view,{x,y,z}=this.rotation
    mat4.fromZRotation(v,-z)
    mat4.rotateX(v,v,-x);mat4.rotateY(v,v,-y)
    mat4.translate(v,v,[-this.position.x,-this.position.y,-this.position.z])
    mat4.multiply(this.matrix,this.projection,v)
    mat4.invert(this.inverse,this.matrix)
  }
}

// Centripetal Catmull-Rom, re-sampled by arc length. The spacing is in
// metres so that the flight director's feedback loop works at any speed.
export function flightPath(keys){
  const pts=keys.map(p=>vec3.fromValues(...p))
  const mirror=(a,b)=>vec3.scaleAndAdd(vec3.create(),vec3.scale(vec3.create(),a,2),b,-1)
  pts.unshift(mirror(pts[0],pts[1]))
  pts.push(mirror(pts.at(-1),pts.at(-2)))
  let walked=0,prior=pts[1],next=0
  const samples=[]
  for(let i=1;i<pts.length-2;i++){
    const [a,b,c,d]=pts.slice(i-1,i+3)
    const interval=(p,q)=>Math.max(.001,Math.sqrt(vec3.distance(p,q)))
    const v=interval(a,b),w=interval(b,c),u=interval(c,d)
    const tangent=(p,q,r,t1,t2,k)=>w*((q[k]-p[k])/t1-(r[k]-p[k])/(t1+t2)+(r[k]-q[k])/t2)
    const n=Math.max(8,Math.ceil(w*w*2.2))
    for(let j=0;j<=n;j++){
      const t=j/n,f=t*t*(3-2*t)
      const pt=b.map((_,k)=>b[k]+f*(c[k]-b[k])+t*(1-t)*((1-t)*tangent(a,b,c,v,w,k)-t*tangent(b,c,d,w,u,k)))
      const len=vec3.distance(pt,prior)
      while(next<=walked+len){
        const q=vec3.lerp(vec3.create(),prior,pt,(next-walked)/(len||1))
        samples.push(new V3(...q));next++
      }
      walked+=len;prior=pt
    }
  }
  return samples
}
