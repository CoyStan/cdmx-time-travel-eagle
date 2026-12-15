// Dress repeated household and landing modules according to site without
// advancing their construction RNG. Every distance tier uses the same pose.
export function handwork(pack){
  const kits=new Map()
  if(pack.models.trade_jar0){
    kits.set(pack.props.jars,['jar',6,.731])
    kits.set(pack.props.basket,['produce',5,.648036])
    kits.set(pack.props.agave,['flower',3,.638078])
  }
  return function set(name,x,y,z,yaw,w,h,d,far,mask,instance,copyBounds){
    const type=kits.get(name)
    if(!type)return -1
    const [object,count,salt]=type
    const hash=a=>a-Math.floor(a)
    const phase=hash(Math.sin((x+salt)*317.39+z*73.237)*24889.613)
    const value=hash(phase*274.61)
    const seed=hash(value*1831.37)
    const size=.922+.13*seed
    const lot=y<1.54&&object==='jar'?5:Math.floor(phase*count)
    const id='trade_'+object+lot
    const turn=yaw+(value-.5)*(y<1.54?.094:.903)
    const tone=.817+.284*hash(value*3881.53)
    const tint=[tone,tone*(.864+.164*phase),tone*(.794+.253*phase)]
    const step=(tag,lo,hi,view)=>instance(id+tag,x,y,z,turn,w*size,h*size,d*size,tint,Math.min(far,hi),view,lo)
    const first=step('',0,18,mask&19)
    const second=step('_mid',18,44,mask&27)
    const third=step('_small',44,131,mask)
    copyBounds(first,second);copyBounds(first,third)
    return first
  }
}
