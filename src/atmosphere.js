import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import { basin } from './basin.js'

export const sun = new THREE.Vector3(-.426,.160,-.86).normalize()
const haze = new THREE.Color(0xa9bfd1)
export const url = name => window.localScenery?.[name] ?? (import.meta.env.BASE_URL+'env/'+name+'.jpg')

// A long-range static shadow and a tighter local map share a feathered edge.
// Pinned to 3D objects instead of the camera, avoiding shimmer on rooflines.
function sunlight(scene,renderer){
  const hemi = new THREE.HemisphereLight(0xc4ddff,0xffcea3,1.04)
  const skyBounce = new THREE.DirectionalLight(0xffddc4,.295)
  skyBounce.position.set(.36,.47,.74)
  const lights=[]
  for(const [extent,distance,resolution] of [[765,1350,4096],[86,345,3072]]){
    const light=new THREE.DirectionalLight(0xffd9ad,6.22)
    const shadow=light.shadow
    light.position.copy(sun).multiplyScalar(distance)
    light.castShadow=true
    shadow.mapSize.set(resolution,resolution)
    Object.assign(shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:4,far:distance*2})
    shadow.camera.updateProjectionMatrix()
    shadow.bias=lights.length?-.000022:-.000034
    shadow.normalBias=lights.length?.035:.165
    shadow.autoUpdate=false;shadow.needsUpdate=true
    scene.add(light,light.target);lights.push(light)
  }
  scene.add(hemi,skyBounce)
  scene.userData.daylight=lights[0]
  const chunk=THREE.ShaderChunk
  if(!chunk.lights_fragment_begin.includes('localSunWeight')){
    chunk.lights_fragment_begin=chunk.lights_fragment_begin.replace(
      'DirectionalLight directionalLight;',`
      DirectionalLight directionalLight;
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS == 2
        vec2 cd=abs(vDirectionalShadowCoord[1].xy-.5);
        float localSunWeight=1.-smoothstep(.396,.493,max(cd.x,cd.y));
      #endif`
    ).replace('getDirectionalLightInfo( directionalLight, directLight );',`
      getDirectionalLightInfo( directionalLight, directLight );
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS == 2
        #if UNROLLED_LOOP_INDEX == 0
          directLight.color*=1.-localSunWeight;
        #elif UNROLLED_LOOP_INDEX == 1
          directLight.color*=localSunWeight;
        #endif
      #endif`)
  }
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=THREE.PCFSoftShadowMap
  const [global,local]=lights
  const focus=new THREE.Vector3(0,0,0)
  let age=0
  THREE.DefaultLoadingManager.onLoad=()=>{global.shadow.needsUpdate=true;local.shadow.needsUpdate=true}
  return (cam,time)=>{
    if(!cam)return
    const x=cam.position.x,z=cam.position.z
    if(Math.abs(x-focus.x)>11||Math.abs(z-focus.z)>11||age===0||time-age>1.6){
      focus.set(Math.round(x/12)*12,12,Math.round(z/12)*12)
      local.target.position.copy(focus)
      local.position.copy(sun).multiplyScalar(345).add(focus)
      local.shadow.needsUpdate=true
      age=time
    }
  }
}

export function atmosphere(scene,renderer) {
  const panorama=new THREE.TextureLoader().load(url('sky'))
  panorama.colorSpace=THREE.SRGBColorSpace
  panorama.wrapS=THREE.RepeatWrapping
  scene.fog=new THREE.FogExp2(haze,.00081)
  scene.background=haze
  const sky=new THREE.Mesh(new THREE.SphereGeometry(8900,44,24),new THREE.ShaderMaterial({
    uniforms:{sky:{value:panorama},sun:{value:sun},time:{value:0}},side:THREE.BackSide,depthWrite:false,depthTest:false,
    vertexShader:`varying vec3 ray;void main(){ray=position;
      vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      gl_Position=p.xyww;}`,
    fragmentShader:`uniform sampler2D sky;uniform vec3 sun;uniform float time;
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float ct=max(dot(d,sun),0.);
        float disc=length(d-sun);
        // Equirectangular cloud panorama. Sea-level colour is matched to the basin haze.
        float u=.603+(atan(d.x,-d.z)+.460)*.159155+sin(time*.003)*.019;
        float v=.5+asin(max(d.y,0.))*.302;
        vec3 cloud=texture2D(sky,vec2(u,v)).rgb;
        vec3 skyCol=cloud*vec3(.92,1.,1.10);
        skyCol=mix(vec3(.51,.595,.69),skyCol,smoothstep(-.023,.162,d.y));
        vec3 warm=vec3(1.,.605,.262);
        skyCol*=1.04+cloud.r*.59;
        skyCol+=warm*(.17*pow(ct,4.)+.51*pow(ct,21.)+.59*pow(ct,150.));
        skyCol+=vec3(1.,.79,.444)*(.0045/(.0018+disc*disc)+30.*(1.-smoothstep(.009,.0115,disc)));
        gl_FragColor=vec4(skyCol,1.);
      }`
  }))
  sky.frustumCulled=false;sky.renderOrder=-1000
  scene.add(sky)
  const track=sunlight(scene,renderer)
  basin(scene,sun)
  const updateLake=water(scene)
  return (time,camera)=>{
    track(camera,time)
    sky.material.uniforms.time.value=time
    updateLake(time)
  }
}

// Build a periodic normal field from the derivatives of a height function.
// Rotated layers translate at different speeds to break the repetition.
function waveMap(){
  const noise=new ImprovedNoise(), data=new Uint8Array(512*512*4), height=new Float32Array(512*512)
  for(let i=0;i<512;i++)for(let j=0;j<512;j++){
    const x=j/512,y=i/512,k=i*512+j
    let value=0
    for(let o=0;o<4;o++){
      const f=(2**o)*13
      const nx=x*f,ny=y*f
      const n=(u,v)=>noise.noise(u,v,1.96+o*12.49)
      value+=((1-y)*(n(nx,ny)*(1-x)+n(nx-f,ny)*x)+y*(n(nx,ny-f)*(1-x)+n(nx-f,ny-f)*x))/(2.85**o)
    }
    height[k]=value
  }
  for(let i=0;i<512;i++)for(let j=0;j<512;j++){
    const at=(u,v)=>height[((i+v)&511)*512+((j+u)&511)]
    const idx=(i*512+j)*4
    data[idx]=THREE.MathUtils.clamp(127.5+(at(1,0)-at(-1,0))*773,0,255)
    data[idx+1]=THREE.MathUtils.clamp(127.5+(at(0,1)-at(0,-1))*773,0,255)
    data[idx+2]=THREE.MathUtils.clamp(127.5+at(0,0)*124,0,255)
    data[idx+3]=255
  }
  const map=new THREE.DataTexture(data,512,512)
  map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter
  map.generateMipmaps=true;map.needsUpdate=true;map.anisotropy=4
  return map
}

function water(scene){
  const shader={
    uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.lights,{
      color:{value:null},textureMatrix:{value:null},tDiffuse:{value:null},
      time:{value:0},waves:{value:null},sun:{value:sun},tint:{value:haze},
    }]),
    vertexShader:`
    #include <common>
    #include <shadowmap_pars_vertex>
    varying vec4 mirror;
    varying vec3 world;
    uniform mat4 textureMatrix;
    void main(){
      vec4 worldPosition=modelMatrix*vec4(position,1.);
      world=worldPosition.xyz;
      vec3 transformedNormal=normalMatrix*normal;
      #include <shadowmap_vertex>
      mirror=textureMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*viewMatrix*worldPosition;
    }`,
    fragmentShader:`
    #include <common>
    #include <packing>
    #include <lights_pars_begin>
    #include <shadowmap_pars_fragment>
    #include <shadowmask_pars_fragment>
    uniform sampler2D waves,tDiffuse;
    uniform float time;
    uniform vec3 sun,tint;
    varying vec4 mirror;
    varying vec3 world;
    void main(){
      vec3 eye=cameraPosition-world;
      float d=length(eye); eye/=d;
      vec2 q=world.xz;
      mat2 rot=mat2(.871,.491,-.491,.871);
      vec3 a=texture2D(waves,q/vec2(19.,12.)+time*vec2(.030,-.021)).rgb;
      vec3 b=texture2D(waves,rot*q/vec2(6.4,2.85)+time*vec2(-.035,.037)).rgb;
      vec3 c=texture2D(waves,rot*rot*q/vec2(1.65,2.55)+time*vec2(.027,.047)).rgb;
      vec3 f=texture2D(waves,q/vec2(172.,203.)+time*vec2(.0007,.0003)).rgb;
      vec2 w=(a.xy-.5)*.144+rot*(b.xy-.5)*.156+(c.xy-.5)*.13+(f.xy-.5)*.114;
      vec3 n=normalize(vec3(w.x,1.,w.y));
      float fr=.067+.893*pow(1.-clamp(dot(eye,n),0.,1.),4.2);
      float lit=getShadowMask();
      vec2 uv=mirror.xy/mirror.w;
      float openWater=smoothstep(36.,175.,d);
      vec2 offset=w*vec2(.242,.485)*(.21+1./(.84+d*.058));
      offset+=(.006+.018*openWater)*vec2(f.x-.5,f.y-.5);
      offset+=openWater*.14*vec2(b.y-.5,a.x-.5);
      vec2 lookup=clamp(uv+offset,.002,.998);
      vec3 refl=texture2D(tDiffuse,lookup).rgb;
      vec2 blur=vec2(.002,.006)*openWater;
      vec3 skyBlur=(texture2D(tDiffuse,lookup+blur).rgb+texture2D(tDiffuse,lookup-blur).rgb)*.5;
      refl=mix(refl,skyBlur,openWater*.57);
      vec3 lake=mix(vec3(.009,.055,.056),vec3(.061,.174,.126),clamp(.98*f.b+.23*a.b+.25*f.x,0.,1.));
      lake*=.26+.66*lit;
      float sunN=clamp(dot(reflect(-sun,n),eye),0.,1.);
      float peak=smoothstep(.999,.99998,sunN);
      vec3 col=mix(lake,refl*vec3(.91,.966,.996),fr*(1.-openWater*.42));
      col+=openWater*vec3(.037,.072,.081)*(.69+.56*f.b+.52*a.y);
      col+=vec3(1.,.725,.417)*lit*(54.*peak+3.2*pow(sunN,460.)+.33*pow(sunN,61.));
      col=mix(col,tint,.78*(1.-exp(-d*d*.00000047)));
      gl_FragColor=vec4(col,1.);
    }`
  }
  const lake=new Reflector(new THREE.PlaneGeometry(15500,15500),{textureWidth:1440,textureHeight:900,shader,multisample:0})
  lake.rotation.x=-Math.PI/2;lake.receiveShadow=true
  lake.material.lights=true;lake.material.uniforms.waves.value=waveMap()
  lake.renderOrder=14;scene.add(lake)
  return time=>{lake.material.uniforms.time.value=time}
}
