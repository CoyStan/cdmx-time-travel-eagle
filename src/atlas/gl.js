// A tiny forward renderer for the flight atlas. World and camera coordinates
// are in metres. Rebuild batches and the shadow atlas only on a city change.
const rgb=c=>[(c>>16)/255,((c>>8)&255)/255,(c&255)/255]
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 v;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 origin;
layout(location=3) in vec3 size;
layout(location=4) in vec3 albedo;
layout(location=5) in float yaw;
uniform vec3 eye;
uniform mat3 axes;
uniform float aspect;
uniform highp int mode;
out vec3 P,N,C,S;
void main(){
 float c=cos(yaw),s=sin(yaw);
 mat3 rot=mat3(c,0.,-s,0.,1.,0.,s,0.,c);
 P=origin+rot*(v*size);N=normalize(rot*(normal/size));C=albedo;
 S=vec3((P.x+1.38*P.y)/365.,(P.z+.73*P.y)/420.,-P.y/125.+.7);
 vec3 a=axes*(P-eye);
 gl_Position=mode==1?vec4(S,1.):vec4(a.x*1.97/aspect,a.y*1.97,a.z*1.00012-.15,a.z);
 if(mode==2){gl_Position=vec4(v.xy,1.,1.);P=vec3(v.x*aspect,v.y,1.97)*axes;}
}`
const fragment=`#version 300 es
precision highp float;
in vec3 P,N,C,S;
out vec4 color;
uniform highp int mode;
uniform vec3 eye,fog,water;
uniform float t;
uniform sampler2D depthMap;
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
vec3 sky(vec3 d){
 float a=max(0.,dot(d,normalize(vec3(-.48,.19,-1.))));
 vec3 c=mix(fog,vec3(.21,.44,.58),pow(smoothstep(0.,.7,d.y),.45));
 vec2 v=d.xz/max(d.y+.09,.02);
 float f=noise(v*1.1)+.51*noise(v*3.)+.23*noise(v*7.);
 c=mix(c,vec3(1.,.92,.8),smoothstep(.88,1.44,f)*smoothstep(.0,.18,d.y)*.76);
 return c+vec3(1.,.73,.4)*(.18*pow(a,18.)+.32*pow(a,390.)+2.*smoothstep(.99983,.99995,a));
}
void main(){
 if(mode==1){color=vec4(1);return;}
 if(mode==2){color=vec4(min(vec3(1.),sky(normalize(P))),1);return;}
 vec3 V=normalize(eye-P),L=normalize(vec3(-1.38,1.,-.73));
 vec3 uv=S*.5+.5;
 float lit=1.;
 if(all(lessThan(abs(S.xy),vec2(.996)))){
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++)
   lit-=step(texture(depthMap,uv.xy+vec2(i,j)/2048.).r+.0014,uv.z)/9.;
 }
 vec3 n=normalize(N);
 vec3 col;
 if(mode==3){
  vec2 u=P.xz;
  float ripple=noise(u*vec2(.54,2.9)+t*.61)+.4*noise(u*vec2(1.7,7.)-t*.7)-.7;
  vec3 r=reflect(-V,normalize(vec3(.05*sin(u.y*2.+t),1.,.14*ripple)));
  float g=pow(max(0.,dot(r,normalize(vec3(-.48,.19,-1.)))),128.);
  col=mix(water,sky(r),.23+.44*pow(1.-abs(V.y),3.))*(.59+.41*lit)+ripple*.095+g*vec3(1.,.76,.42);
 }else{
  float grain=noise((P.xz+P.y*vec2(.3,1.))*3.);
  float f=dot(n,L);
  col=C*(vec3(.54,.59,.66)+vec3(.65,.51,.34)*max(f,0.)*lit+.09*n.y);
  col*=.93+.09*grain+.04*noise(P.xz+P.y);
  if(P.y>2. && abs(n.y)<.1 && C.r>.45){
   vec2 tile=vec2((P.x+P.z)*1.9,P.y*4.5);
   tile.x+=.5*mod(floor(tile.y),2.);
   float mortar=smoothstep(.031,.09,min(fract(tile.x),fract(tile.y)));
   col*=.91+.055*mortar+.07*hash(floor(tile));
  }
  if(n.y>.85&&P.y<1.1){
   vec2 tile=floor(P.xz*vec2(.8,1.6));
   col*=.84+.14*hash(tile)+.1*noise(P.xz*.23);
  }
  col*=.74+.26*smoothstep(.8,3.,P.y);
 }
 float d=distance(eye,P);
 col=mix(col,fog,1.-exp(-.000011*d*d));
 color=vec4(col,1.);
}`
function shapes(){
 const out={}
 function surface(key,m,n,fn){
  const data=[]
  for(let j=0;j<n;j++)for(let i=0;i<m;i++)for(const [a,b] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]])data.push(...fn((i+a)/m,(j+b)/n))
  out[key]=data
 }
 surface('sky',1,1,(u,v)=>[u*2-1,v*2-1,0,0,1,0])
 surface('sea',1,1,(u,v)=>[(u-.5)*3200,0,(v-.5)*3200,0,1,0])
 for(const key of ['box','roof','pillar','spire','ball','dome']){
  const box=key==='box'||key==='roof',sphere=key==='ball'||key==='dome',cone=key==='spire'||key==='roof'
  const steps=box?4:key==='dome'?32:10
  const point=(u,v,i)=>{
   const a=u*Math.PI*2+(box?Math.PI/4:0),b=(v-.5)*Math.PI
   const face=box?(i+1)*Math.PI/2:a
   const radius=(box?Math.SQRT1_2:.5)*(sphere?Math.cos(b):cone?1-v:1)
   return [Math.cos(a)*radius,sphere?.5+.5*Math.sin(b):v,Math.sin(a)*radius,
    Math.cos(face)*(sphere?Math.cos(b):1),sphere?Math.sin(b):cone?.5:0,Math.sin(face)*(sphere?Math.cos(b):1)]
  }
  const rows=sphere?8:1,arr=out[key]=[]
  for(let i=0;i<steps;i++){
   for(let j=0;j<rows;j++)for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]])arr.push(...point((i+u)/steps,(j+v)/rows,i))
   if(!sphere)for(const y of [0,1])for(const pt of [[0,y,0],point(i/steps,y,i),point((i+1)/steps,y,i)])arr.push(...pt.slice(0,3),0,2*y-1,0)
  }
 }
 // Periodic ridged relief around the basin, with skirts below water.
 surface('range',720,17,(u,v)=>{
  const a=u*2*Math.PI
  const b=a+.014*Math.sin(a*22+v*4)+.005*Math.sin(a*57+v*9)
  const ridge=.52+.16*Math.sin(b*7)+.087*Math.sin(b*13)+.054*Math.sin(b*31)+.021*Math.cos(b*74)+.014*Math.cos(b*132)+.006*Math.sin(b*244)
  const r=.66+v*.35+.027*Math.sin(9*a)+.008*Math.cos(28*a)
  return [Math.cos(a)*r,(ridge+.022*Math.sin(v*16+b*11))*v-.05,Math.sin(a)*r,-Math.cos(b),.58+.4*Math.cos(b*31),-Math.sin(b)]
 })
 return out
}
export function renderer(canvas){
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:false})
 if(!gl)throw Error('WebGL 2 required')
 const program=gl.createProgram()
 for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(program,s)
 }
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL)
 const U=name=>gl.getUniformLocation(program,name),geom={}
 for(const [name,data] of Object.entries(shapes())){
  const vao=gl.createVertexArray();gl.bindVertexArray(vao)
  const b=gl.createBuffer(),i=gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW)
  for(let a=0;a<6;a++){
   if(a===2)gl.bindBuffer(gl.ARRAY_BUFFER,i)
   gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,a===5?1:3,gl.FLOAT,false,a<2?24:40,(a<2?a:a-2)*12)
   if(a>=2)gl.vertexAttribDivisor(a,1)
  }
  geom[name]={vao,i,n:data.length/6,count:0}
 }
 const depth=gl.createTexture(),fb=gl.createFramebuffer()
 gl.bindTexture(gl.TEXTURE_2D,depth)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,2048,2048,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null)
 for(const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,filter,gl.NEAREST)
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0)
 gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)
 function draw(mode){
  gl.uniform1i(U('mode'),mode)
  for(const [name,{vao,count,n}] of Object.entries(geom)){
   if(!count||(name==='sea'?mode!==3:name==='sky'?mode!==2:mode>1))continue
   gl.bindVertexArray(vao);gl.drawArraysInstanced(gl.TRIANGLES,0,n,count)
  }
 }
 function load(world){
  const groups={sky:[0,0,0,1,1,1,1,1,1,0],sea:[0,0,0,1,1,1,1,1,1,0]}
  for(const [name,x,y,z,w,h,d,c,a] of world.batches)(groups[name]??=[]).push(x,y,z,w,h,d,...rgb(c),a)
  for(const [name,g] of Object.entries(geom)){
   const data=new Float32Array(groups[name]||[]);g.count=data.length/10
   gl.bindBuffer(gl.ARRAY_BUFFER,g.i);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)
  }
  gl.uniform3fv(U('fog'),rgb(world.fog));gl.uniform3fv(U('water'),rgb(world.water))
  gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
  gl.viewport(0,0,2048,2048);gl.clear(gl.DEPTH_BUFFER_BIT);draw(1)
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,depth)
 }
 function frame(eye,yaw,pitch,bank,t){
  const scale=Math.min(devicePixelRatio,1.6,1800/innerWidth)
  const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale)
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  const s=Math.sin(yaw),c=Math.cos(yaw),u=Math.sin(pitch),v=Math.cos(pitch),a=Math.sin(bank),b=Math.cos(bank)
  const right=[c,0,s],up=[-s*u,v,c*u],forward=[s*v,u,-c*v]
  const matrix=right.flatMap((x,i)=>[x*b-up[i]*a,x*a+up[i]*b,forward[i]])
  gl.uniformMatrix3fv(U('axes'),false,matrix);gl.uniform3fv(U('eye'),eye)
  gl.uniform1f(U('t'),t);gl.uniform1f(U('aspect'),w/h)
  draw(2);draw(0);draw(3)
 }
 return {load,frame}
}
