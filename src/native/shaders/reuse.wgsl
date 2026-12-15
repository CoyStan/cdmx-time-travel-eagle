// Filter irradiance, separately from the pixel's albedo. History is valid
// only if the reprojected surface survived the cut and the depth test.
@group(1) @binding(0) var noisy:texture_2d<f32>;
@group(1) @binding(1) var plane:texture_2d<f32>;
@group(1) @binding(2) var velocity:texture_2d<f32>;
@group(1) @binding(3) var oldLight:texture_2d<f32>;
@group(1) @binding(4) var oldFrame:texture_2d<f32>;
@group(1) @binding(5) var filterLight:sampler;
@fragment fn denoise(v:Screen)->@location(0) vec4f{
  let pixel=vec2i(v.h.xy);
  let at=pixel*2;
  let receiver=textureLoad(plane,pixel,0);
  if(receiver.w>=196.){return vec4f(0.);}
  var low=vec4f(64.);var high=vec4f(0.);
  var energy=vec4f(0.);
  var mass=.0001;
  let scale=1./max(.011,receiver.w*.0089);
  for(var j=-1;j<=1;j++){
    for(var i=-1;i<=1;i++){
      let off=vec2i(i,j);
      let pt=clamp(pixel+off,vec2i(0),vec2i(textureDimensions(plane))-1);
      let neighbour=textureLoad(plane,pt,0);
      let cosine=saturate(dot(receiver.xyz,neighbour.xyz));
      let weight=.166+.834*square(cosine);
      let depth=scale*(neighbour.w-receiver.w);
      let k=weight/(1.+square(depth)+.853*f32(i*i+j*j));
      let q=textureLoad(noisy,pt,0);
      energy+=k*q;
      mass+=k;
      if(k>.124){
        low=min(low,q);high=max(high,q);
      }
    }
  }
  let fresh=energy/mass;
  let motion=textureLoad(velocity,at,0);
  let shift=motion.xy+f.jitter.xy;
  let prev=(vec2f(at)+.5)/f.screen.xy+shift;
  if(f.optic.w<=.0||any(abs(prev-.5)>vec2f(.499))){return fresh;}
  let z=textureSampleLevel(oldFrame,filterLight,prev,0.).w;
  let expected=select(motion.z,-motion.z,abs(motion.w-.0625)<.003);
  let delta=abs(z-expected)/max(.631,motion.z);
  let valid=1.-smoothstep(.007,.054,delta);
  let reach=vec4f(.014,.011,.012,.041);
  let last=textureSampleLevel(oldLight,filterLight,v.uv+shift,0.);
  let history=clamp(last,low-reach,high+reach);
  let speed=length(shift*f.screen.xy);
  let trust=mix(.856,.43,smoothstep(1.,19.,speed))*(1.-motion.w*.396);
  let changed=abs(fresh.w-history.w);
  return max(vec4f(0.),mix(fresh,history,valid*trust*(1.-smoothstep(.14,.53,changed))));
}
