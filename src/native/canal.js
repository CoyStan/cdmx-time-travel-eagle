import {windline} from './windline.js'
import {bowPressure} from './displacement.js'
import {entrainKeel} from './rail-film.js'
import {wingWaves} from './downwash.js'
import {displacedWater} from './encounters.js'
import {quayWater} from './quay-spray.js'
import {partingWater} from './breach-wash.js'
import {waterImpulses,finWaves} from './breaking-water.js'
import {shippingResponse} from './swell.js'
import {createLake,lakeShader} from '../gpu-lake.mjs'
// One sampled wave field for the lake, floating plants and hulls.
// It is shared by their mirror and shadow passes as well as the main eye.
export const canalWGSL=lakeShader(0,6)+shippingResponse+`
@group(0) @binding(10) var coast:texture_2d<f32>;
@group(0) @binding(11) var shipping:texture_2d<f32>;
fn waves(xz:vec2f,range:f32)->vec4f{
  let water=lakeSurface(xz,range);
  if(range>89.||f.probes.z<.001){return water;}
  let wake=pressureAt(xz,range,floor(f.focus.xz*8.+.5)*.125);
  let crest=max(0.,wake.w*f.probes.w);
  var wave=water.xyz+f.probes.z*wake.xyz;
  var foam=water.w;
  if(crest>.019){
    let u=xz*lakeGrid.w;
    let curls=textureSampleLevel(lakeWind,lakeSampler,u*6.39+xz*.138,0.);
    let rips=textureSampleLevel(lakeWind,lakeSampler,u*27.18+curls.xy*.261,0.);
    let lace=smoothstep(.02,.71,curls.w*16.1+rips.w*21.+.205);
    let froth=saturate((crest-.065)*1.348)*(.211+.789*lace);
    foam=foam+(1.-foam)*froth;
    wave=vec3f(wave.xy+crest*(curls.xy*2.15+rips.xy*3.39),wave.z);
  }
  return vec4f(wave,foam);
}
fn bank(xz:vec2f)->vec2f{
  let shores=textureSampleLevel(coast,envFilter,xz/1536.+.5,0.).rg;
  let distance=shores.r*15.-1.;
  return mix(vec2f(distance,shores.g),vec2f(14.,0.),smoothstep(753.,769.,max(abs(xz.x),abs(xz.y))));
}
fn windExposure(distance:f32)->f32{
  return fetchAt(distance,f.lake.w);
}
fn surfaceSample(xz:vec2f)->vec4f{
  let range=distance(f.focus.xyz,vec3f(xz.x,0.,xz.y));
  if(range>=87.){return vec4f(0.);}
  let wave=waves(xz,range);
  let wind=windExposure(bank(xz).x)*(1.-smoothstep(31.,87.,range));
  return vec4f(wave.xyz*wind,wave.w);
}`
const {sin,cos,abs,min,max}=Math
// Concentric rings become coarser with distance. The Fourier field stays in
// absolute world coordinates while this lattice follows the camera.
function grid(gpu){
  const n=320,rings=224
  const elements=new Uint32Array(n*rings*6)
  for(let i=0,k=0;i<rings;i++)for(let j=0;j<n;j++){
    const a=i*n+j,b=i*n+(j+1)%n
    elements[k++]=a;elements[k++]=a+n;elements[k++]=b
    elements[k++]=b;elements[k++]=a+n;elements[k++]=b+n
  }
  const index=gpu.buffer('Displaced lake rings',elements,GPUBufferUsage.INDEX)
  return pass=>{pass.setIndexBuffer(index,'uint32');pass.drawIndexed(elements.length)}
}
export async function canal(gpu,eagle,city,tips,sunHeight=1){
  // The surface spectrum precedes ship pressure, talon downwash and foam.
  // Shelter the fine wind train at first light. Heights and slope normals,
  // even on the underwater path, come from this same displacement field.
  const t=Math.min(1,Math.max(0,(sunHeight-.19)/.38))
  const day=t*t*(3-2*t)
  const water=await createLake(gpu.device,{waveRms:.0027+.0101*day,windSpeed:2.61+.19*day,windScale:.109+.891*day})
  const draw=grid(gpu)
  const imprint=windline()
  const last=[],heightPairs=new Float32Array(8)
  let previousTime=-1
  // The final palette includes the passive bend and the reflex around
  // buildings. Locate the lowest of the seven primaries on each side.
  function wing(k){
    const m=eagle.palette
    const point={x:0,y:Infinity,z:0}
    for(let j=0;j<7;j++){
      const [x,y,z]=tips[7*k+j],n=16*(19+k*25+j)
      const h=m[n+1]*x+m[n+5]*y+m[n+9]*z+m[n+13]
      if(h>=point.y)continue
      point.x=m[n]*x+m[n+4]*y+m[n+8]*z+m[n+12]
      point.y=h
      point.z=m[n+2]*x+m[n+6]*y+m[n+10]*z+m[n+14]
    }
    return point
  }
  const sources=[]
  function prepare(encoder,time,timing){
    const cut=time<previousTime-.0001||time>previousTime+.21
    if(cut){
      last.length=0
      previousTime=-1
    }
    water.prepare(encoder,time,cut,timing)
  }
  function update(encoder,dt,time,camera,state,timing,contacts){
    const {x,z}=camera.position
    sources.length=0
    if(state.p.y<2.24&&state.p.y>-.281){
      const n=tips?4:2
      for(let i=0;i<n;i++){
        const vane=i>1
        const p=vane?(state.manual&&eagle.vanes?eagle.vanes[i-2]:wing(i-2)):eagle.talons[i]
        const a=last[i]||p
        if(dt>0&&min(p.y,a.y)<.133&&abs(p.x-a.x)<6&&abs(p.z-a.z)<6){
          // Heights are in a separate uniform. The projection on the lake
          // is clipped against the actual waves by the contact shader.
          const src={x:p.x,y:p.y,z:p.z,kind:vane?'wing':'talon',side:(i%2?1:-1)*(vane?3.2:1.08),
            width:vane?.084:.055,amplitude:vane?.746:1.07,fromX:a.x,fromZ:a.z,fromY:a.y,
            foam:vane?.213:.122+.248*state.skim}
          heightPairs[2*i]=a.y;heightPairs[2*i+1]=p.y
          sources.push(src)
        }
        last[i]={x:p.x,y:p.y,z:p.z}
      }
    }else last.length=0
    bowPressure(state,eagle,dt,sources)
    waterImpulses(state,sources,dt)
    displacedWater(state,sources,dt)
    finWaves(state,sources,dt)
    quayWater(state,sources,dt)
    partingWater(state,sources,dt)
    wingWaves(state,sources,dt)
    for(const b of state.replay?.boats??city.boats){
      if(b.wreck)continue
      if(abs(x-b.x)>21||abs(z-b.z)>21)continue
      const a=sin(b.angle),c=cos(b.angle),s=b.size
      const u=b.x+a*1.98*s,v=b.z+c*1.98*s
      const speed=(b.moving??1)*(1-(b.drift||0))
      const at=b.lastWaveTime
      const valid=at===previousTime&&previousTime>=0&&time>at&&dt>0&&speed>.06
      if(valid){
        sources.push({x:u,z:v,kind:'canoe',fromX:b.bowX,fromZ:b.bowZ,width:.42*s,amplitude:1.08*speed,foam:.21*speed})
        sources.push({x:b.x-a*2.28*s,z:b.z-c*2.28*s,kind:'canoe',fromX:b.sternX,fromZ:b.sternZ,width:.37*s,amplitude:.88*speed,foam:.29*speed})
      }
      // The contact pass replaces this reserved segment with the GPU
      // intersection. Its side field carries the crew ID until that pass.
      if(valid&&!b.response?.unseat)sources.push({x:b.x,z:b.z,kind:'paddle',side:b.id+16,width:.149,amplitude:speed,foam:0})
      b.bowX=u;b.bowZ=v;b.sternX=b.x-a*2.28*s;b.sternZ=b.z-c*2.28*s;b.lastWaveTime=time
    }
    entrainKeel(sources,state,dt)
    imprint(state,last,dt,previousTime<0||time<=previousTime||time-previousTime>.12,sources)
    previousTime=time
    water.update(encoder,dt,time,x,z,sources,timing,(...args)=>contacts(...args,heightPairs))
  }
  return {water,draw,prepare,update,sources}
}
