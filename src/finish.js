import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import {sun} from './atmosphere.js'

const shared=`
  varying vec2 vUv;
  uniform highp sampler2D source,depthTex;
  uniform vec2 pixel,nearFar,lens;
  float dist(vec2 uv){
    float d=texture2D(depthTex,uv).r;
    return nearFar.x*nearFar.y/mix(nearFar.y,nearFar.x,d);
  }
  vec3 viewRay(vec2 uv){return vec3((uv*2.-1.)*lens,-1.);}
  float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
  const mat2 turn=mat2(-.73737,.67549,-.67549,-.73737);
  const vec3 lumaWeights=vec3(.2126,.7152,.0722);
`

// Evaluate ambient visibility and the amount of sunlit air between the lens
// and the surface. Use the actual light's depth map for the shaft integrals.
const mist=shared+`
  #include <packing>
  uniform mat4 world,light;
  uniform sampler2D shade;
  uniform vec3 solar;

  vec2 texel(vec2 uv){return (floor(uv/pixel)+.5)*pixel;}
  vec3 point(vec2 uv){uv=texel(uv);return viewRay(uv)*dist(uv);}
  vec3 slope(vec3 p,vec2 v){
    vec2 t=texel(vUv);vec3 l=p-point(t-v),r=point(t+v)-p;
    return abs(l.z)<abs(r.z)?l:r;
  }
  float occlusion(vec3 p,float jitter){
    float z=-p.z;
    if(z>310.)return 0.;
    vec3 n=normalize(cross(slope(p,vec2(pixel.x,0.)),slope(p,vec2(0.,pixel.y))));
    float rad=min(2.9,.48+z*.025);
    float scale=min(58.,rad/(pixel.y*z*lens.y*2.));
    float a=jitter*6.28;
    vec2 dir=vec2(cos(a),sin(a));
    float total=0.;
    for(int k=0;k<14;k++){
      float t=(float(k)+.68)/14.;
      vec3 v=point(vUv+dir*pixel*(1.35+scale*t*t))-p;
      float r=length(v);
      total+=max(0.,dot(n,v)/max(.001,r)-.067)*(1.-smoothstep(.22*rad,rad,r));
      dir=turn*dir;
    }
    return min(.69,total*.178)*(1.-smoothstep(128.,310.,z));
  }
  void main(){
    float z=dist(texel(vUv));
    vec3 r=viewRay(texel(vUv));
    vec3 eye=world[3].xyz;
    vec3 ray=normalize(mat3(world)*r);
    float lengthInAir=min(330.,length(r)*z);
    float jitter=noise(gl_FragCoord.xy);
    vec3 origin=(light*vec4(eye,1.)).xyz;
    vec3 delta=mat3(light)*ray*lengthInAir;
    float air=0.,lit=0.;
    for(int i=0;i<24;i++){
      float t=(float(i)+jitter)/24.;
      vec3 p=origin+delta*t;
      float depth=unpackRGBAToDepth(texture2D(shade,p.xy));
      float visibility=step(p.z-.00008,depth);
      if(any(greaterThan(abs(p.xy-.5),vec2(.5))))visibility=1.;
      float height=eye.y+ray.y*lengthInAir*t;
      float density=exp(-max(0.,height)*.023);
      air+=density;
      lit+=visibility*density;
    }
    gl_FragColor=vec4(vec2(air,lit)*lengthInAir/24.,occlusion(r*z,jitter),min(1000.,z));
  }`

const scatter=`
  varying vec2 vUv;
  uniform sampler2D inputTex;
  uniform vec2 stepUV;
  uniform float first;
  vec3 highlight(vec2 uv){
    vec3 c=texture2D(inputTex,uv).rgb;
    float l=dot(c,lumaWeights);
    return c*mix(1.,smoothstep(.38,1.7,l)*min(1.,8./max(l,.0001)),first);
  }
  void main(){
    vec2 a=stepUV*.73,b=vec2(a.x,-a.y),c=stepUV*1.72;
    vec3 s=highlight(vUv)*.2;
    s+=.13*(highlight(vUv+a)+highlight(vUv-a)+highlight(vUv+b)+highlight(vUv-b));
    s+=.07*(highlight(vUv+vec2(c.x,0.))+highlight(vUv-vec2(c.x,0.))+
             highlight(vUv+vec2(0.,c.y))+highlight(vUv-vec2(0.,c.y)));
    gl_FragColor=vec4(s,1.);
  }`

const grading=shared+`
  uniform sampler2D fogAO,b1,b2,b3,b4;
  uniform mat4 previous,world;
  uniform vec3 solar;
  uniform vec2 fogPixel;
  uniform float shutter,frame;
  vec3 sampleAt(vec2 uv){return texture2D(source,uv).rgb;}
  vec3 field(float z){
    vec3 sum=vec3(0.);
    float w=0.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec2 d=vec2(float(i),float(j));
      vec4 a=texture2D(fogAO,vUv+fogPixel*d*.93);
      float t=abs(a.a-min(1000.,z))/(z*.042+.038);
      float weight=1./((1.+dot(d,d))*(1.+t*t));
      sum+=weight*a.rgb;
      w+=weight;
    }
    return sum/max(w,.000001);
  }
  vec3 exposure(vec3 p,float jitter){
    float z=-p.z;
    vec4 old=previous*vec4(p,1.);
    vec2 travel=(old.xy/max(.01,old.w)*.5+.5-vUv)*shutter;
    float motion=length(travel/pixel);
    travel*=min(1.,26./max(.001,motion))*smoothstep(4.66,8.,z);
    // A small circle of confusion softens distant fine detail, keeping the
    // focal plane on the bird and nearby arc of flight.
    float coc=(.27+.45*smoothstep(16.,93.,z)+.46*smoothstep(79.,620.,z)+1.8*(1.-smoothstep(.5,2.,z)))*(.00105/pixel.y);
    vec2 dir=vec2(cos(jitter*6.28),sin(jitter*6.28));
    vec3 sum=sampleAt(vUv)*1.6;
    float w=1.6;
    for(int k=0;k<8;k++){
      float t=(jitter+float(k))/8.;
      vec2 coord=vUv+dir*pixel*coc*sqrt(t)+travel*(t-.38);
      float w0=.16+.84*smoothstep(.63,.89,dist(coord)/z);
      sum+=sampleAt(coord)*w0;
      w+=w0;
      dir=turn*dir;
    }
    return sum/w;
  }
  void main(){
    vec2 mid=vUv-.5;
    float z=dist(vUv);
    vec3 p=viewRay(vUv)*z;
    vec3 dir=normalize(mat3(world)*p);
    float sunward=max(0.,dot(dir,solar));
    float jitter=noise(gl_FragCoord.xy);
    vec3 col=exposure(p,jitter);
    vec3 v=field(z);
    col*=1.-min(.59,v.z)*vec3(.99,.93,.83);
    float depth=min(700.,length(p));
    float density=.00089*v.x+.000182*depth;
    vec3 inscatter=vec3(.236,.355,.524)*(1.-exp(-density));
    float front=pow(sunward,5.);
    float phase=.056+.625*front+1.63*pow(sunward,26.);
    float rays=1.-exp(-.00156*v.y);
    vec3 dust=vec3(1.,.621,.305)*rays*phase;
    float sky=smoothstep(1020.,1700.,z);
    col=mix(col*exp(-density)+inscatter+dust,col+dust*.28,sky);
    vec3 bloom=texture2D(b1,vUv).rgb*.036+texture2D(b2,vUv).rgb*.059+
               texture2D(b3,vUv).rgb*.064+texture2D(b4,vUv).rgb*.081;
    col+=bloom*vec3(1.,.885,.715);
    float r=dot(mid,mid);
    col*=1.09-.73*r;
    float luma=dot(col,lumaWeights);
    // Warm shoulder and a small amount of blue skylight in the toe.
    col=mix(vec3(luma),col,.974);
    col*=mix(vec3(.89,.986,1.08),vec3(1.084,.996,.89),smoothstep(.045,.73,luma));
    col=max(col,vec3(0.));
    col=(col*(2.23*col+.115))/(col*(2.13*col+.928)+.18);
    col+=vec3(.002,.006,.009)*exp(-8.*luma);
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
    float grain=noise(gl_FragCoord.xy+mod(frame,23.)*5.63)-.5;
    gl_FragColor.rgb+=grain*.014;
  }`

function makeQuad(uniforms,fragmentShader){
  return new FullScreenQuad(new T.ShaderMaterial({
    uniforms,fragmentShader,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`
  }))
}

export function film(renderer,scene,camera){
  const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
  const outputs=Array.from({length:5},()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false}))
  const [fog,...pyramid]=outputs
  const u=value=>({value})
  const daylight=scene.userData.daylight
  const uniforms={
    source:u(target.texture),depthTex:u(target.depthTexture),pixel:u(new T.Vector2()),
    nearFar:u(new T.Vector2(camera.near,camera.far)),lens:u(new T.Vector2()),
    world:u(camera.matrixWorld),solar:u(sun),shade:u(null),light:u(daylight.shadow.matrix),
    previous:u(new T.Matrix4()),shutter:u(0),frame:u(0),fogPixel:u(new T.Vector2()),
    fogAO:u(fog.texture),b1:u(pyramid[0].texture),b2:u(pyramid[1].texture),b3:u(pyramid[2].texture),b4:u(pyramid[3].texture)
  }
  const down={inputTex:u(null),stepUV:u(new T.Vector2()),first:u(1)}
  const fogQuad=makeQuad(uniforms,mist),final=makeQuad(uniforms,grading)
  const filter=makeQuad(down,'const vec3 lumaWeights=vec3(.2126,.7152,.0722);\n'+scatter)
  const last=new T.Matrix4(),old=new T.Vector3()
  let scale=Math.min(devicePixelRatio,1.5),stamp=0
  const resize=()=>{
    const w=innerWidth,h=innerHeight
    const s=Math.max(.65,Math.min(scale,Math.sqrt(4000000/(w*h))))
    renderer.setPixelRatio(s)
    renderer.setSize(w,h)
    target.setSize(Math.round(w*s),Math.round(h*s))
    for(const [i,out] of outputs.entries()){
      const factor=i?2**(i+1):2
      out.setSize(Math.ceil(target.width/factor),Math.ceil(target.height/factor))
    }
    uniforms.pixel.value.set(1/target.width,1/target.height)
    uniforms.fogPixel.value.set(1/fog.width,1/fog.height)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    stamp=0
  }
  resize(); window.addEventListener('resize',resize)
  return {
    quality(k){scale=k;resize()},
    render(speed){
      const t=performance.now(),dt=(t-stamp)*.001
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
      uniforms.shade.value=daylight.shadow.map.texture
      const projection=camera.projectionMatrixInverse.elements
      uniforms.lens.value.set(projection[0],projection[5])
      uniforms.frame.value++
      uniforms.previous.value.multiplyMatrices(last,camera.matrixWorld)
      uniforms.shutter.value=dt>.09||speed===0||camera.position.distanceTo(old)>4?0:Math.min(1,.0073/Math.max(.001,dt))
      last.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      old.copy(camera.position)
      stamp=t
      renderer.setRenderTarget(fog);fogQuad.render(renderer)
      let input=target
      for(const output of pyramid){
        down.first.value=+(input===target)
        down.stepUV.value.set(1/input.width,1/input.height)
        down.inputTex.value=input.texture
        renderer.setRenderTarget(output);filter.render(renderer)
        input=output
      }
      renderer.setRenderTarget(null)
      final.render(renderer)
    }
  }
}
