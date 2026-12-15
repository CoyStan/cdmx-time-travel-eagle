// Kilometres in the upper air. Metres in the condensate bank.
// The planet's surface is locally horizontal at the observing station.
const beam=vec3f(SOLAR_DIRECTION);
const heightRatio=216./1728.;
const side=384.;
const phaseWidth=.00465;
const base=339.;
const thickness=216.;
const tauPerLayer=thickness*.0768/48.;
const drift=beam.xz/beam.y*heightRatio;
@group(0) @binding(0) var particles:texture_3d<f32>;
@group(0) @binding(1) var sampling:sampler;
@group(0) @binding(2) var integral:texture_storage_3d<rgba8unorm,write>;
@group(0) @binding(3) var down:texture_storage_2d<rgba16float,write>;
@group(0) @binding(4) var columns:texture_3d<f32>;
@group(0) @binding(5) var solved:texture_storage_3d<rgba8unorm,write>;
@group(0) @binding(6) var light:texture_2d<f32>;
@group(0) @binding(7) var plates:texture_storage_2d<rgba8unorm,write>;
@group(0) @binding(8) var atmosphere:texture_storage_2d<rgba8unorm,write>;
fn storeLinear(x:vec3f)->vec3f{
 let v=saturate(x);
 return select(1.055*pow(v,vec3f(1./2.4))-.055,v*12.92,v<vec3f(.0031308));
}
@compute @workgroup_size(8,8)
fn solarColumns(@builtin(global_invocation_id) id:vec3u){
 // No recurrent blurring along shallow rays. Follow the inclined
 // solar column in the original mass field. The first moment supplies
 // the height of the effective blocker for a finite penumbra.
 let uv=(vec2f(id.xy)+.5)/side;
 var path=0.;
 var over=0.;
 var moment=0.;
 let steps=u32(clamp(ceil(.812/beam.y),1.,5.));
 for(var z=47;z>=0;z--){
   let p=vec3i(vec2i(id.xy),z);
   let stored=textureLoad(particles,p,0).x;
   var extinction=0.;
   for(var j=0u;j<steps;j++){
     let t=(f32(z)+(f32(j)+.5)/f32(steps))/48.;
     extinction+=textureSampleLevel(particles,sampling,vec3f(uv+drift*t,t),0.).x;
   }
   let direct=tauPerLayer*extinction/(f32(steps)*beam.y);
   let vertical=tauPerLayer*stored;
   let slant=path+.5*direct;
   // Keep the opacity gradient in deep shadow by storing attenuated
   // transmissions. The shader reconstructs the direct beam separately.
   textureStore(integral,p,vec4f(stored,exp(-.417*slant),exp(-.268*(over+.5*vertical)),exp(-.147*slant)));
   moment+=direct*(f32(z)+.5)/48.;
   path+=direct;
   over+=vertical;
 }
 textureStore(down,id.xy,vec4f(exp(-.97*path),exp(-.97*over),moment/max(.00001,path),over));
}
@compute @workgroup_size(8,8,1)
fn cloudIrradiance(@builtin(global_invocation_id) id:vec3u){
 // Unshear once. Diffuse return spreads laterally from the adjacent
 // sunlit part of the cloud, leaving the direct edge intact.
 let uv=(vec3f(id)+.5)/vec3f(side,side,48.);
 let local=textureLoad(columns,id,0);
 let q=uv-vec3f(drift*uv.z,0.);
 let solar=textureSampleLevel(columns,sampling,q,0.);
 let dx=vec3f(4.3/side,1.713/side,0.);
 let dz=vec3f(-dx.y,dx.x,0.);
 let near=textureSampleLevel(columns,sampling,q-dx,0.).a+textureSampleLevel(columns,sampling,q+dx,0.).a+
          textureSampleLevel(columns,sampling,q-dz,0.).a+textureSampleLevel(columns,sampling,q+dz,0.).a;
 // Propagate a second, wider return across the inversion. Each
 // optical path starts in the corresponding slanted solar column.
 // This work is done once, with no extra ray samples during flight.
 let b=1.911*(dx+dz);
 let c=vec3f(-b.y,b.x,0.);
 let far=textureSampleLevel(columns,sampling,q-b,0.).a+textureSampleLevel(columns,sampling,q+b,0.).a+
         textureSampleLevel(columns,sampling,q-c,0.).a+textureSampleLevel(columns,sampling,q+c,0.).a;
 let scattered=solar.a*.219+near*.13025+far*.065;
 textureStore(solved,id,vec4f(local.x,solar.y,scattered,local.z));
}
@compute @workgroup_size(8,8)
fn sunCone(@builtin(global_invocation_id) id:vec3u){
 if(any(id.xy>=vec2u(388))){return;}
 let p=(vec2f((id.xy+382u)%384u)+.5)/side;
 let along=normalize(beam.xz);
 let across=vec2f(-along.y,along.x);
 let at=textureSampleLevel(light,sampling,p,0.).z;
 let radius=(base+thickness*select(.35,at,at>.005))*phaseWidth/(beam.y*1728.);
 var seed=vec2f(.969775,.244001);
 let turn=mat2x2f(-.7373689,.6754903,-.6754903,-.7373689);
 // A deep mixed column can sustain a shower. The larger aperture
 // sees the feeding tower. Light drizzle from single puffs evaporates.
 let overhead=textureSampleLevel(light,sampling,p,0.).w;
 var supply=0.;
 var sum=vec2f(0.);
 for(var i=0u;i<32u;i++){
   let ring=seed*sqrt((f32(i)+.5)/32.);
   let cone=radius*(ring.x*across+ring.y*along/beam.y);
   let vertical=ring*(6.164/side);
   supply+=textureSampleLevel(light,sampling,p+ring*(18./side),0.).w;
   sum+=vec2f(textureSampleLevel(light,sampling,p+cone,0.).x,
              textureSampleLevel(light,sampling,p+vertical,0.).y);
   seed=turn*seed;
 }
 let result=sum/32.;
 // Existing atlas readers use separate day and low-sun slots. Only
 // the active sun exists in this session. Keep old material contracts.
 let rain=smoothstep(1.8,5.76,mix(supply/32.,overhead,.283));
 textureStore(plates,id.xy,vec4f(storeLinear(result.xxy),rain));
}

// The camera already integrates the humid boundary layer. Start above
// it, use curved paths at the horizon, and stop outside the ozone layer.
const earth=6371.;
const ceiling=89.;
const rayCoeff=vec3f(.00581,.01356,.03314);
const hazeCoeff=vec3f(.0098,.01091,.01266);
const ozoneCoeff=vec3f(.000659,.001713,.000091);
fn chord(r:f32,up:f32)->f32{
 let top=earth+ceiling;
 let b=r*up;
 return ((top-r)*(top+r))/(sqrt(b*b+(top-r)*(top+r))+b);
}
fn altitude(r:f32,up:f32,s:f32)->f32{
 let v=s*(s+2.*r*up);
 return r-earth+v/(r+sqrt(r*r+v));
}
fn gases(h:f32)->vec3f{
 let ozone=max(0.,1.-abs(h-24.)/16.);
 return vec3f(exp(-h/7.98),exp(-h/1.51),ozone);
}
fn depth(m:vec3f)->vec3f{return m.x*rayCoeff+m.y*hazeCoeff+m.z*ozoneCoeff;}
fn directSun(h:f32,angle:f32)->vec3f{
 let r=earth+h;
 let t=chord(r,angle);
 var mass=vec3f(0.);
 for(var i=0u;i<14u;i++){
   let u=(f32(i)+.5)/14.;
   mass+=gases(altitude(r,angle,t*u*u))*u;
 }
 return exp(-depth(mass*(2.*t/14.)));
}
fn scatter(c:f32,g:f32)->f32{
 let k=1.+g*g-2.*g*c;
 return .07957747*(1.-g*g)/(k*sqrt(k));
}
@compute @workgroup_size(8,8)
fn airColumn(@builtin(global_invocation_id) id:vec3u){
 // Lookup domain in sine of half the solar angle and square root
 // of elevation sine. Concentrate quadrature near the horizon.
 let uv=vec2f(id.xy)/vec2f(383.,255.);
 let up=uv.y*uv.y;
 let mu=1.-2.*uv.x*uv.x;
 let station=STATION_HEIGHT;
 let r=earth+station;
 let far=chord(r,up);
 let isotropic=.0596831*(1.+mu*mu);
 let forward=.924*scatter(mu,.747)+.076*scatter(mu,.947);
 let gain=mix(20.,27.2,smoothstep(.151,.766,beam.y));
 let solar=gain*vec3f(1.048,1.009,.998);
 var answer=vec3f(0.);
 var transmission=vec3f(1.);
 for(var i=0u;i<44u;i++){
   let u=(f32(i)+.5)/44.;
   let s=far*u*u;
   let step=2.*far*u/44.;
   let h=altitude(r,up,s);
   let sunAngle=max(.056,(r*beam.y+s*mu)/(earth+h));
   let lightBeam=directSun(h,sunAngle);
   let gas=gases(h);
   let tau=depth(gas);
   let open=exp(-tau*step);
   let source=rayCoeff*gas.x*isotropic+hazeCoeff*(.902*gas.y*forward);
   let ambient=vec3f(.019,.026,.046)*(1.-exp(-gas.x*2.91))*(.51+.63*beam.y);
   let diffuse=(gas.x*rayCoeff+gas.y*hazeCoeff)*ambient;
   answer+=transmission*(1.-open)*(lightBeam*source+diffuse)/max(vec3f(.00000001),tau);
   transmission*=open;
 }
 let value=answer*solar;
 textureStore(atmosphere,id.xy,vec4f(storeLinear(value/(1.+value)),1.));
}
