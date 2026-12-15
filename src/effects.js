import * as T from 'three'
import { waterbirds } from './waterbirds.js'
import { random } from './city.js'
import { clamp } from './flight.js'

export function effects(scene,city){
  const rand=random(4352),flush=waterbirds(scene,city)
  // The wind carries kitchen smoke in the same direction as the precinct plumes.
  const smokeGeometry=new T.PlaneGeometry(1,1)
  const smokeClock={value:0}
  const smokeShader=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{seconds:smokeClock},
    vertexShader:`uniform float seconds;varying vec2 v;varying float opacity;
      void main(){
        float i=float(gl_InstanceID);
        float age=fract(seconds*.075+i*1.618);
        vec3 origin=instanceMatrix[3].xyz;
        float d=distance(cameraPosition,origin);
        vec3 pos=origin+vec3(4.2*age*age+sin(.034*origin.x+5.*age+seconds*.27)*age,age*13.,-1.6*age*age);
        opacity=smoothstep(0.,.2,age)*(1.-age)*.124*(1.-smoothstep(240.,610.,d));
        vec4 view=modelViewMatrix*vec4(pos,1.);
        view.xy+=position.xy*vec2(1.18+age*6.1,1.7+age*6.);
        v=uv;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`varying vec2 v;varying float opacity;
      void main(){
        float d=length(v-.5);
        gl_FragColor=vec4(.93,.82,.68,opacity*(1.-smoothstep(.025,.5,d)));
      }`
  })
  const origins=city.smoke.filter((o,i)=>i%3===0)
  const smoke=new T.InstancedMesh(smokeGeometry,smokeShader,origins.length*9)
  const matrix=new T.Matrix4()
  origins.forEach(([x,y,z],i)=>{
    matrix.makeTranslation(x,y,z)
    for(let j=0;j<9;j++)smoke.setMatrixAt(i*9+j,matrix)
  })
  smoke.frustumCulled=false;scene.add(smoke)
  const birdGeometry=new T.BufferGeometry()
  const p=[], indices=[]
  for(const s of [-1,1]){
    const n=p.length/3
    p.push(0,0,.24,0,0,-.38,.34*s,.08,-.16,.34*s,.08,.013,.82*s,.2,.18,.42*s,.11,.12)
    indices.push(n,n+1,n+2,n,n+2,n+3,n+2,n+4,n+5,n+2,n+5,n+3)
  }
  const clock={value:0}
  birdGeometry.setAttribute('position',new T.Float32BufferAttribute(p,3))
  birdGeometry.setIndex(indices)
  const material=new T.MeshBasicMaterial({side:T.DoubleSide})
  material.onBeforeCompile=s=>{
    s.uniforms.phaseTime=clock
    s.vertexShader='uniform float phaseTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float phase=phaseTime*14.+float(gl_InstanceID)*27.;
      transformed.y+=smoothstep(.0,.7,abs(position.x))*.37*sin(phase)*max(0.,sin(phase*.067));
    `)
  }
  const flock=new T.InstancedMesh(birdGeometry,material,220)
  flock.frustumCulled=false
  const dummy=new T.Object3D()
  scene.add(flock)
  const birds=[]
  for(let i=0;i<22;i++){
    const x=i===0?-35:i===1?33:rand()*930-465,z=i<2?82+i*48:rand()*930-465,y=18+rand()*48
    const vel=(rand()*.6+.6)*(i%2?1:-1),r=27+rand()*72
    for(let j=0;j<10;j++){
      birds.push({x:x+rand()*21,y:y+rand()*6,z:z+rand()*21,r:r+rand()*9,offset:rand()*.51,vel:vel/r})
      flock.setColorAt(i*10+j,new T.Color(i%3===0?0xf7edcd:0x372e26))
    }
  }
  // A world-space ribbon retains each talon contact, widening after the bird has passed.
  const tracks=[],N=80
  const spray=new T.BufferGeometry()
  const wp=new T.BufferAttribute(new Float32Array(N*6*3),3).setUsage(T.DynamicDrawUsage)
  const wc=new T.BufferAttribute(new Float32Array(N*6*4),4).setUsage(T.DynamicDrawUsage)
  const ix=[]
  for(let i=0;i<N-1;i++)for(let k of [0,1,3,4]){
    const a=i*6+k
    ix.push(a,a+1,a+6,a+1,a+7,a+6)
  }
  spray.setAttribute('position',wp);spray.setAttribute('color',wc);spray.setIndex(ix)
  const trail=new T.Mesh(spray,new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,vertexColors:true,
    uniforms:{seconds:clock},
    vertexShader:`varying vec3 at;varying vec4 tint;
      void main(){at=position;tint=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float seconds;varying vec3 at;varying vec4 tint;
      float hash(vec2 p){vec3 u=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));u+=dot(u,u.yzx+33.33);return fract((u.x+u.y)*u.z);}
      float foam(vec2 p){
        vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
      }
      void main(){
        vec2 p=at.xz;
        float n=.41*foam(p*8.+seconds)+.35*foam(p*29.-seconds*2.8)+.24*foam(p*65.);
        gl_FragColor=vec4(tint.rgb,clamp(tint.a*1.52+2.35*n-1.56,0.,1.)*smoothstep(.0,.27,tint.a)*.83);
      }`
  }))
  trail.frustumCulled=false;scene.add(trail)
  const drops=new T.BufferGeometry(), dp=new T.BufferAttribute(new Float32Array(440*3),3)
  const droplets=[]
  drops.setAttribute('position',dp)
  const mistMat=new T.PointsMaterial({color:0xfffafa,size:.026,opacity:.89,transparent:true,depthWrite:false})
  mistMat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      diffuseColor.a*=1.-smoothstep(.24,.5,length(gl_PointCoord-.5));
      #include <opaque_fragment>
    `)
  }
  const splash=new T.Points(drops,mistMat)
  splash.frustumCulled=false
  scene.add(splash)
  const grit=new T.BufferGeometry()
  const gp=[]
  for(let i=0;i<830;i++)gp.push(rand()*46-23,rand()*46-23,rand()*46-23)
  grit.setAttribute('position',new T.Float32BufferAttribute(gp,3))
  const gmat=new T.PointsMaterial({size:.028,color:0xffecac,opacity:.53,transparent:true,depthWrite:false})
  gmat.onBeforeCompile=s=>{
    s.uniforms.phaseTime=clock
    s.vertexShader='uniform float phaseTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      vec3 wind=vec3(.9*phaseTime,sin(phaseTime*.9+position.x)*.41,.27*phaseTime);
      vec3 transformed=mod(position-cameraPosition+wind,46.)-23.+cameraPosition;
    `)
  }
  const dust=new T.Points(grit,gmat)
  dust.frustumCulled=false;scene.add(dust)
  const canvas=document.createElement('canvas')
  canvas.width=256;canvas.height=128
  const ctx=canvas.getContext('2d')
  ctx.filter='blur(7px)'
  ctx.beginPath()
  ctx.moveTo(5,40);ctx.lineTo(95,49);ctx.lineTo(128,23);ctx.lineTo(161,49);ctx.lineTo(251,40)
  ctx.lineTo(236,66);ctx.lineTo(149,69);ctx.lineTo(163,105);ctx.lineTo(93,105);ctx.lineTo(107,69);ctx.lineTo(20,66);ctx.fill()
  const shadow=new T.Mesh(new T.PlaneGeometry(3.26,1.69).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),depthWrite:false,transparent:true}))
  scene.add(shadow)
  function update(time,dt,state){
    const {p,yaw,skim,speed,altitude,bank}=state
    const x=Math.cos(yaw),z=-Math.sin(yaw)
    flush(time,state)
    clock.value=time
    smokeClock.value=time
    shadow.visible=altitude<9
    shadow.material.opacity=.48*clamp(1-altitude/9)
    shadow.position.set(p.x+1.57*altitude,p.y-altitude+.05,p.z+3.17*altitude)
    shadow.rotation.y=yaw
    shadow.scale.x=1.-.53*state.tuck
    gmat.opacity=.37*clamp(1-p.y/48)
    birds.forEach((b,i)=>{
      const a=time*b.vel*10+b.offset
      dummy.position.set(b.x+b.r*Math.cos(a),b.y+Math.sin(a*4)*.9,b.z+b.r*Math.sin(a))
      dummy.rotation.set(.02,-a+(b.vel>0?Math.PI:0),b.vel>0?-.28:.28,'YXZ')
      dummy.updateMatrix();flock.setMatrixAt(i,dummy.matrix)
    })
    flock.instanceMatrix.needsUpdate=true
    if(!state.elapsed){tracks.length=0;droplets.length=0}
    const hit=skim>.08&&p.y<.53
    if(hit||tracks.length){
      const last=tracks[0]
      const steps=last&&last.strength>0&&hit?Math.max(1,Math.ceil(dt*65)):1
      for(let i=1;i<=steps;i++){
        const f=i/steps, mix=(v,l)=>steps===1?v:v*f+l*(1-f)
        tracks.unshift({x:mix(p.x+.16*Math.sin(yaw),last?.x), z:mix(p.z+.16*x,last?.z), dx:x,dz:z,start:time-dt*(1-f),strength:hit?skim:0,jitter:rand()*.066})
      }
      if(tracks.length>N)tracks.length=N
      if(!hit&&tracks.every(t=>!t.strength))tracks.length=0
      tracks.forEach((a,i)=>{
        const t=time-a.start
        for(const [side,sign] of [[0,-1],[1,1]]){
          for(let j=0;j<3;j++){
            const index=i*6+3*side+j
            const d=sign*(.072+4.78*t+a.jitter+(j-1)*(.074+t*1.75))
            wp.setXYZ(index,a.x+d*a.dx,.036+a.jitter*.17,a.z+d*a.dz)
            wc.setXYZW(index,.82,.991,1.,(j===1?.81:0)*a.strength*clamp(1-t/.69))
          }
        }
      })
      wp.needsUpdate=wc.needsUpdate=true
    }
    spray.setDrawRange(0,Math.max(0,tracks.length-1)*24)
    if(hit)for(let i=0;i<dt*1040;i++){
      const dir=rand()<.5?-1:1,side=(.42+rand()*2.86)*dir
      const back=-speed*(.12+rand()*.49)
      droplets.push({x:p.x+.09*x*dir,y:.032,z:p.z+.09*z*dir,vx:x*side-z*back,vy:rand()*3.36+1.37* Math.abs(bank),vz:z*side+x*back})
    }
    let n=0
    for(let i=droplets.length-1;i>=0;i--){
      const a=droplets[i]
      a.x+=a.vx*dt;a.z+=a.vz*dt;a.y+=a.vy*dt;a.vy-=12*dt
      if(a.y<0||n>=440)droplets.splice(i,1)
      else dp.setXYZ(n++,a.x,a.y,a.z)
    }
    dp.needsUpdate=true;drops.setDrawRange(0,n)
  }
  return update
}
