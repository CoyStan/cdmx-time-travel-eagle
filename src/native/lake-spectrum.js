import code from './shaders/lake-spectrum.wgsl?raw'

// Wind energy for the optical part of the lake. No simulation state is
// fed back into the wave heights used by flight, flotation or contacts.
// Adjacent log bands overlap in frequency but have independent phases.
// Period in metres, wavenumber interval, mean fetch direction and spread.
const bands=[
  [92.31, .207, 3.27, .476, 3.71],
  [23.83, 2.53, 16.9, .331, 2.61],
  [6.037, 13.7, 68.3, .462, 1.94],
  [1.653, 53.4, 287., .505, 1.28]
]
export function opticalWaves(){
  let s=0x31bc3841
  const random=()=>{
    s^=s<<13;s^=s>>>17;s^=s<<5
    return ((s>>>0)+.5)/4294967296
  }
  const N=256,out=new Float32Array(N*N*4*bands.length)
  const sigmoid=v=>{
    const f=Math.min(1,Math.max(0,v))
    return f*f*(3-2*f)
  }
  for(const [b,[period,lo,hi,angle,width]] of bands.entries()){
    const stride=2*Math.PI/period
    const start=b*N*N*4
    let variance=0
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){
      const kx=(i<128?i:i-N)*stride,kz=(j<128?j:j-N)*stride
      const k=Math.sqrt(kx*kx+kz*kz)
      if(k<=lo||k>=hi||i===128||j===128)continue
      const projection=(kx*Math.cos(angle)+kz*Math.sin(angle))/k
      const forward=Math.max(0,projection)
      const tail=Math.max(0,-projection)
      const fan=.098+.902*forward**width+.091*tail**width
      const cutoff=sigmoid(4.3*(k/lo-1))*sigmoid(5.7*(1-k/hi))
      // Spectrum per unit area in k-space. Derivatives multiply by k.
      // Short waves roll off before the minimum phase velocity.
      const power=fan*cutoff*k**(-3.82)/(1+(k/261)**4)
      const radius=Math.sqrt(-Math.log(random())*power)
      const phase=random()*Math.PI*2
      const at=start+4*(j*N+i)
      out[at]=radius*Math.cos(phase)
      out[at+1]=radius*Math.sin(phase)
      out[at+2]=Math.sqrt((9.81*k+.000074*k*k*k)*Math.tanh(4.15*k))
      out[at+3]=stride
      variance+=2*radius*radius*k*k
    }
    const scale=1/Math.sqrt(variance)
    for(let i=start;i<start+N*N*4;i+=4){
      out[i]*=scale;out[i+1]*=scale
    }
  }
  return out
}

export async function lakeSpectrum(gpu,globals,frame,sceneReady){
  const {layout,group,device,shader,buffer,pipelineLayout}=gpu
  const C=GPUShaderStage.COMPUTE,S=GPUBufferUsage.STORAGE
  const options=layout('Optical wave bands',[[C,'read-only-storage'],[C,'storage'],[C,'write-only',{format:'rgba8unorm'}]])
  const spectrum=opticalWaves()
  const seed=buffer('Lake spectral amplitude',spectrum,S)
  const relay=buffer('Lake spectral columns',spectrum.byteLength,S)
  const table=device.createTexture({label:'Optical wave slopes',size:[528,528],format:'rgba8unorm',
    usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.COPY_SRC})
  const batch=group('Lake wave transforms',options,[seed,relay,table])
  const module=await shader('Dispersive surface waves',frame+code)
  const config=pipelineLayout(globals,options)
  const [row,column]=await Promise.all(['spectrumX','spectrumY'].map(entryPoint=>
    device.createComputePipelineAsync({label:entryPoint,layout:config,compute:{module,entryPoint}})))
  const {maps}=await sceneReady
  return (cmd,header,timers)=>{
    const pass=cmd.beginComputePass({label:'Wave optics',...timers.mark('Wave optics')})
    pass.setBindGroup(0,header);pass.setBindGroup(1,batch)
    pass.setPipeline(row)
    pass.dispatchWorkgroups(256,4)
    pass.setPipeline(column)
    pass.dispatchWorkgroups(256,4)
    pass.end()
    cmd.copyTextureToTexture({texture:table},{texture:maps.sky,origin:[7456,2672]},[528,528])
  }
}
