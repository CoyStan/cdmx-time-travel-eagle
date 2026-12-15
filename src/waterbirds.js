import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {random} from './city.js'

// Small flocks linger near reed banks, then climb out in a staggered fan.
// Animation unfolds the wrists and lets the primaries lag behind the stroke.
export function waterbirds(scene,city){
  const rng=random(8327),objects=[],flock=[],sides=[-1,1],tau=2*Math.PI
  const {sin,cos,exp}=Math
  function form(pos,dims,col,alpha=0,theta=0,wing=0){
    const geo=new T.SphereGeometry(1,9,6)
    geo.scale(...dims).rotateX(alpha).rotateY(theta).translate(...pos)
    const color=new T.Color(col),tints=[],fold=[]
    for(let i=0;i<geo.attributes.position.count;i++){
      const c=.79+.19*geo.attributes.normal.getY(i)
      tints.push(c*color.r,c*color.g,c*color.b)
      fold.push(wing)
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(tints,3))
    geo.setAttribute('wing',new T.Float32BufferAttribute(fold,1))
    objects.push(geo)
  }
  form([0,.016,0],[.094,.097,.248],0xf5efd8)
  form([0,.096,-.153],[.058,.069,.128],0xfaf4eb,.87)
  form([0,.195,-.235],[.071,.071,.095],0xfff8eb)
  form([0,.193,-.353],[.039,.019,.068],0xd6a44c)
  form([0,.04,.206],[.095,.027,.129],0xd1cabb,-.22)
  for(const s of sides){
    form([s*.061,.211,-.27],[.01,.01,.012],0x101211)
    form([s*.232,.047,.016],[.234,.042,.149],0xfff6db,0,0,s)
    for(let i=0;i<8;i++){
      const u=i/7
      form([s*(.357+.156*u),.053,-.042+.18*(1-u)],[.201,.016,.043],
        i<3?0xc8b89b:0x565045,0,-s*(.79-.68*u),s)
    }
  }
  const geo=mergeGeometries(objects)
  for(const g of objects)g.dispose()
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.83})
  mat.onBeforeCompile=s=>{
    s.vertexShader='attribute float wing;attribute vec2 beat;\n'+s.vertexShader
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        float progress=beat.x;
        float f=abs(position.x);
        float lag=beat.y-f*1.32;
        float angle=wing*progress*(.073+sin(lag)*.925);
        float c=cos(angle),k=sin(angle);
        mat2 stroke=mat2(c,k,-k,c);
        objectNormal.xy=stroke*objectNormal.xy;
      `).replace('#include <begin_vertex>',`
        #include <begin_vertex>
        if(wing!=0.){
          vec3 q=position-vec3(wing*.059,.046,0.);
          q.z+=f*(.084*cos(lag)+.065*(1.-progress));
          q.xy=stroke*q.xy;
          transformed=mix(vec3(wing*(.051+.1*position.z),.049+.017*f,f*.49-.042),
              q+vec3(wing*.059,.046,0.),progress);
        }
      `)
  }
  const mesh=new T.InstancedMesh(geo,mat,96)
  const anim=new T.InstancedBufferAttribute(new Float32Array(96*2),2)
  mesh.receiveShadow=true;mesh.frustumCulled=false
  geo.setAttribute('beat',anim)
  scene.add(mesh)
  const rings=new T.InstancedMesh(new T.RingGeometry(.972,1,36).rotateX(-Math.PI/2),new T.MeshBasicMaterial({transparent:true,opacity:.23,depthWrite:false,color:0xc5deda}),96)
  rings.frustumCulled=false;scene.add(rings)
  function brood(x,z,s,n){
    for(let j=0;j<n;j++){
      const a=rng()
      flock.push({x:x+(rng()-.5)*2.8,z:z+(j-(n-1)/2)*1.4+rng(),s,
        base:a*tau,start:-99,gain:.76+rng()*.36,steer:s*(.22+.33*rng()),size:1+rng()*.3})
    }
  }
  brood(-7,202,-1,6);brood(7.4,177,1,5)
  for(const [x,z,w,l,field,lane] of city.islands){
    if(lane||!field&&rng()>.23||Math.abs(x)<47&&z>70&&z<320)continue
    const s=rng()<.5?-1:1
    brood(x+s*(w/2+2.02),z,-s,2+Math.floor(rng()*4))
  }
  const obj=new T.Object3D()
  let elapsed=0
  return (time,pilot)=>{
    const {p}=pilot
    const reset=pilot.elapsed<elapsed
    elapsed=pilot.elapsed
    let n=0,m=0
    for(const b of flock){
      if(reset)b.start=-99
      const d=(b.x-p.x)**2+(b.z-p.z)**2+p.y*p.y
      if(d>145**2)continue
      if(d<(13.2+1.16*b.base)**2&&time-b.start>17)b.start=time
      let t=time-b.start
      if(t>12&&t<17)continue
      const flying=t<=12
      if(!flying)t=0
      const beat=time*3.24+b.base
      const phase=(t*28+b.base)*b.gain
      const up=T.MathUtils.smoothstep(t,0,.28)
      const distance=(t-.24*(1-exp(-4.1667*t)))*11*b.gain
      const a=b.steer*(1+.29*sin(t*1.21))+b.s*t*.087
      const y=.046+.012*sin(beat)+distance*1.03*(.328+.34*T.MathUtils.smoothstep(t,0,2))-.037*cos(phase)*up
      obj.position.set(b.x+sin(beat*.22)*.34-sin(a)*distance,y,b.z+sin(beat*.32)*.41-cos(a)*distance)
      obj.rotation.set(up*.18+.044*sin(beat),a+(1-up)*sin(beat*.23)*.25,-up*b.s*.25,'YXZ')
      obj.scale.setScalar(b.size*(1-T.MathUtils.smoothstep(t,8,12)))
      obj.updateMatrix()
      mesh.setMatrixAt(n,obj.matrix)
      anim.setXY(n++,up,phase)
      if(t<.76){
        const radius=(.19+(beat*.041%1)*.23+t*1.51)*b.size
        if(flying)obj.position.set(b.x,0,b.z)
        obj.position.y=.015
        obj.scale.set(radius,1,radius)
        obj.rotation.set(0,0,0)
        obj.updateMatrix()
        rings.setMatrixAt(m++,obj.matrix)
      }
      if(n===96)break
    }
    anim.needsUpdate=true;mesh.count=n;rings.count=m
    mesh.instanceMatrix.needsUpdate=true;rings.instanceMatrix.needsUpdate=true
  }
}
