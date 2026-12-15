// Some Metal drivers interrupt compilation of the large material fragment
// in the compiler service. Split material sampling from the lighting on
// those devices. Keep the unsplit portable program as an independent retry.
export function surfaceChoice(info,search){
  const choice=new URLSearchParams(search).get('materials')
  if(choice==='full'||choice==='portable'||choice==='split')return choice
  return /apple/i.test([info.vendor,info.architecture,info.description].join(' '))?'split':'full'
}

function interrupted(error){
  if(!error||error.reason==='validation')return false
  return error.reason==='internal'||/XPC_ERROR_CONNECTION_INTERRUPTED|RenderPipelineMTL.*interrupted|compiler service.*interrupted/i.test(error.message||'')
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
