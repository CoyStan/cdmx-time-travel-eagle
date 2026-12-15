// The Metal compiler service can drop both the original material fragment
// and the split Wing light / Wing reflection programs. Select the compact
// shader before creating either module, even with redacted adapter info.
export function surfaceChoice(info,search){
  const choice=new URLSearchParams(search).get('materials')
  if(choice==='full'||choice==='portable'||choice==='split')return choice
  const apple=/apple|metal/i.test([info.vendor,info.architecture,info.description].join(' '))||
    /^(Mac|iP(hone|ad|od)|iOS)/i.test(info.platform||'')
  return apple?'portable':'full'
}

export function compilerInterrupted(error){
  return /XPC_ERROR_CONNECTION_(INTERRUPTED|INVALID)|(?:ShaderModuleMTL|RenderPipelineMTL|compiler service).*?interrupted/i.test(error?.message||String(error))
}

function interrupted(error){
  if(!error)return false
  return compilerInterrupted(error)||error.reason==='internal'
}

// Queue the large graphics pipelines on the compatibility path. Leave
// simulation and updates alone. A service interruption gets one quiet
// retry with the same descriptor. Preserve the real failure if it repeats.
export function pipelineCompiler(device,info,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
  let tail=Promise.resolve()
  return descriptor=>{
    if(info.materials!=='portable')return device.createRenderPipelineAsync(descriptor)
    const job=tail.then(async()=>{
      try{return await device.createRenderPipelineAsync(descriptor)}
      catch(error){
        if(!compilerInterrupted(error))throw error
        ;(info.compilerRetries??=[]).push({label:descriptor.label,message:String(error.message||error)})
        console.warn('Retrying GPU compilation',descriptor.label,error)
        await wait(350)
        return device.createRenderPipelineAsync(descriptor)
      }
    })
    tail=job.catch(()=>{})
    return job
  }
}

// A device can stay unusable after a compiler restart. Start afresh
// at most once, even when storage is blocked. Preserve the user's route.
export function portableURL(href){
  const url=new URL(href)
  url.searchParams.set('materials','portable')
  url.searchParams.set('graphicsRetry','1')
  return url.href
}
export function recoveryURL(href,error){
  const url=new URL(href)
  if(!['https:','http:'].includes(url.protocol)||url.searchParams.has('review')||
    url.searchParams.has('graphicsRetry'))return null
  return compilerInterrupted(error)||/GPU device lost\b|valid external Instance reference no longer exists|Cannot access a hardware WebGPU adapter|GPU process (?:crashed|exited)/i.test(error?.message||String(error))
    ?portableURL(href):null
}

export async function launchSurfaces(info,build){
  // Drain all sibling compilations before retrying. A validation error in
  // any pass is still fatal, even if another pass lost its compiler.
  async function attempt(){
    const jobs=await build(info.materials)
    const labels=Object.keys(jobs)
    const results=await Promise.allSettled(Object.values(jobs))
    const errors=[]
    results.forEach((result,i)=>{
      if(result.status==='rejected')errors.push({pipeline:labels[i],error:result.reason})
    })
    if(!errors.length)return results.map(result=>result.value)
    const invalid=errors.find(e=>!interrupted(e.error))
    if(invalid||info.materials==='portable')throw (invalid??errors[0]).error
    info.surfaceFallback=errors.map(({pipeline,error})=>({pipeline,message:String(error.message||error)}))
    info.materials='portable'
    return attempt()
  }
  return attempt()
}
