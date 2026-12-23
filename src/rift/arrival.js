// One background job, with a single pending intent. Repeated T presses
// while loading must not bounce straight back into the starting era.
export function arrival(load,show){
  let ready=false,running=false,pending=null,progress=0
  function cancel(){
    pending=null
    show('')
  }
  function update(n){
    progress=n
    if(pending)show('CDMX 2026 · '+n+'%')
  }
  async function start(){
    if(ready||running)return
    running=true
    try{
      await load(update)
    }catch(error){
      running=false
      progress=0
      if(pending)show('CDMX 2026 · Retry / Reintentar')
      pending=null
      console.warn('CDMX 2026',error)
      return
    }
    ready=true
    running=false
    const action=pending
    cancel()
    action?.()
  }
  function request(action){
    if(ready)return action()
    pending=action
    update(progress)
    start()
  }
  return {start,request,cancel,get ready(){return ready}}
}
