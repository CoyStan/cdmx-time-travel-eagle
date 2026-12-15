// The same depth and subject-tag probes run on a headless page or
// a software adapter. Neither mutates the scene or its render passes.
export function inspect(){
  const make=GPUDevice.prototype.createTexture
  window.subjectTextures={}
  GPUDevice.prototype.createTexture=function(desc){
    const original=make.call(this,desc)
    if(desc.label==='Depth'||desc.label==='Linear HDR')window.subjectTextures[desc.label]=original
    return original
  }
}
export async function prepare(){
  const {game,subjectTextures}=window
  const {pilot,camera,gpu:{device},eagle}=game
  const colors=subjectTextures['Linear HDR'],depth=subjectTextures.Depth
  const W=depth.width,H=depth.height
  const N=pilot.world.rig.length/3+9
  const bytes=N*16
  const u=GPUBufferUsage
  const input=device.createBuffer({size:bytes,usage:u.COPY_DST|u.STORAGE})
  const dest=device.createBuffer({size:bytes,usage:u.COPY_SRC|u.STORAGE})
  const store=device.createBuffer({size:bytes,usage:u.MAP_READ|u.COPY_DST})
  const source=String.raw`
    @group(0) @binding(0) var colors:texture_2d<f32>;
    @group(0) @binding(1) var depth:texture_depth_2d;
    @group(0) @binding(2) var<storage,read> samples:array<vec4f>;
    @group(0) @binding(3) var<storage,read_write> data:array<vec4f>;
    @compute @workgroup_size(64)
    fn probe(@builtin(global_invocation_id) gid:vec3u){
      let i=gid.x;
      if(i>=arrayLength(&samples)){return;}
      let v=samples[i];
      let at=vec2i(v.xy);
      let dims=vec2i(textureDimensions(depth));
      var hidden=0.;var exposed=0.;var nearest=0.;var mid=0.;
      for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
        let q=clamp(at+vec2i(x,y),vec2i(0),dims-vec2i(1));
        let d=textureLoad(depth,q,0);
        let a=textureLoad(colors,q,0).w;
        let bird=abs(a-.53)<.002;
        exposed+=select(0.,1.,bird);
        hidden+=select(0.,1.,!bird&&d>v.z);
        nearest=max(d,nearest);
        if(x==0&&y==0){mid=d;}
      }}
      data[i]=vec4f(hidden,exposed,nearest,mid);
    }`
  const module=device.createShaderModule({code:source})
  const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'probe'}})
  const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
    {binding:0,resource:colors.createView()},{binding:1,resource:depth.createView()},
    {binding:2,resource:{buffer:input}},{binding:3,resource:{buffer:dest}}]})
  const values=new Float32Array(4*N)
  const fix=x=>+x.toFixed(4)
  window.visibilityAt=async frame=>{
    const s=pilot.state,c=camera.position,m=camera.matrix,near=camera.near,far=camera.far
    // Camera passes use reversed depth, unlike the sun maps.
    const toClip=z=>(near/z-near/far)/(1-near/far)
    const toView=q=>near/(q+(1-q)*near/far)
    const {rig}=pilot.world
    let k=0
    function point(x,y,z,slack){
      const w=m[3]*x+m[7]*y+m[11]*z+m[15]
      values[k++]=(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/w)*W*.5
      values[k++]=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/w)*H*.5
      values[k++]=toClip(w-slack)
      values[k++]=w
    }
    const root=eagle.palette
    for(const x of [-.061,0,.061])for(const z of [-.157,0,.145]){
      point(root[12]+root[0]*x+root[8]*z,root[13]+root[1]*x+root[9]*z,root[14]+root[2]*x+root[10]*z,.42)
    }
    for(let j=0;j<rig.length;j+=3)point(s.p.x+rig[j],s.p.y+rig[j+1],s.p.z+rig[j+2],.234)
    device.queue.writeBuffer(input,0,values)
    const cmd=device.createCommandEncoder(),pass=cmd.beginComputePass()
    pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(Math.ceil(N/64));pass.end()
    cmd.copyBufferToBuffer(dest,0,store,0,bytes)
    device.queue.submit([cmd.finish()])
    await store.mapAsync(GPUMapMode.READ)
    const a=new Float32Array(store.getMappedRange())
    let centre=0,wings=0,tags=0,core=0,left=0,right=0,invalid=0
    let nearest=far
    const blocked=[]
    for(let i=0;i<N;i++){
      const q=i*4
      if(values[q]<0||values[q]>W||values[q+1]<0||values[q+1]>H||values[q+3]<0)invalid++
      if(a[q+1]>=3){tags++;if(i<9)core++}
      if(a[q]>=5){
        if(i<9)centre++
        else {wings++;if(i<9+(N-9)/2)left++;else right++}
        nearest=Math.min(nearest,toView(a[q+2]))
        blocked.push([i,Math.round(values[q]),Math.round(values[q+1]),fix(toView(a[q+3])),fix(values[q+3])])
      }
    }
    store.unmap()
    return {frame,at:fix(s.elapsed),centre,wings,left,right,tags,core,invalid,near:fix(nearest),blocked,
      p:s.p.array().map(fix),eye:c.array().map(fix),arm:fix(s.arm)}
  }
  return {W,H,N}
}
