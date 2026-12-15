// The loaded outer wing is a pressure source even between beats. Sample
// the track below the lifting surface, never the camera or desired pose.
// Keep the trailing couple of low pressure lobes independent for a bank.
// They move the reflection. Only contact with water entrains bubbles.
const {min,max,hypot,abs}=Math
const smooth=(a,b,x)=>{
  const u=max(0,min(1,(x-a)/(b-a)))
  return u*u*(3-2*u)
}
export function windline(){
  const previous=[null,null]
  return function imprint(s,last,dt,cut,wakes){
    const speed=hypot(s.vx,s.vz)
    if(cut||!(dt>0&&dt<=.092)||!(speed>5)||s.p.y>1.24||s.p.y<.052||!last[3]){
      previous[0]=previous[1]=null
      return
    }
    const {x,y,z}=s.p
    const lift=smooth(5,20,speed)*(1-.774*min(1,s.tuck||0))
    const push=1/speed
    for(let i=0;i<2;i++){
      const wing=last[i+2],from=previous[i]
      const dx=wing.x-x,dz=wing.z-z
      const spread=abs((s.vz*dx-s.vx*dz)*push)
      const r=spread*.778
      const clearance=max(0,.793*wing.y+.207*y)
      const authority=lift*smooth(.16,.617,r)*(1-smooth(.086,.83,clearance))
      // Air travels across the gap and curls away at the tip. A low vane
      // leaves a finer trace than a high one. Keep its width finite on
      // approach to direct contact. The separate blade pass handles that.
      const width=.104+.219*clearance
      const lag=.117+.594*clearance
      const tx=x+.779*dx-lag*s.vx*push
      const tz=z+.779*dz-lag*s.vz*push
      previous[i]={x:tx,z:tz}
      if(!from||authority<.024||wakes.length>=32)continue
      const distance=(tx-from.x)**2+(tz-from.z)**2
      if(distance>(1.87*dt*speed+.413)**2||distance<.000001)continue
      const side=dx*s.vz-dz*s.vx>0?-1:1
      wakes.push({x:tx,z:tz,kind:'wing-air',side:side*.137,
        fromX:from.x,fromZ:from.z,width,amplitude:.372*authority,foam:0})
    }
  }
}
