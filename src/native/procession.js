// A pair of narrow processions on each of the temple stairs.
// The landings contain full turns, so there is no wrap in world space.
// All coordinates follow the same tread/run as scenery/rise.mjs.
const {sin,cos,PI,max,min,floor}=Math
const run=36.85/132,rise=40/132
export const count=292
const radius=run*9/PI
function position(s){
  const i=(s+2+count)%count-2
  const ascending=i<=135,descending=i>=144&&i<=281
  if(ascending||descending){
    const t=ascending?i:279-i
    return [ascending?-radius:radius,4+rise*max(0,min(132,t)),-9.82-(t-.5)*run,ascending?PI:0]
  }
  const top=i<144,theta=PI*(i-(top?135:281))/9
  const sign=top?-1:1,edge=top?135:-2
  return [sign*radius*cos(theta),top?44:4,-9.82-(edge-.5)*run+sign*radius*sin(theta),top?PI-theta:-theta]
}
// A read-only copy drives the GPU feet. A planted foot has the same
// target for its entire support phase, even during the landing turns.
export const landings=new Float32Array(Array.from({length:count},(_,i)=>position(i)).flat())
export function ascend(p,time){
  const {center,pace,phase}=p.procession
  const push=time*pace+phase+.167*sin(p.seed+time*.753)+.335*sin(phase+time*.259)
  const at=((push%count)+count)%count
  const [x,,z,angle]=position(at-.5)
  const up=(1-cos(angle))*.5
  const heel=.153+.694*up
  p.x=center+x
  p.z=z
  p.y=position(at-heel)[1]
  p.a=angle
  p.grade=center
  p.tread=at
  p.advance=run*(pace+.126*cos(p.seed+time*.753)+.0867*cos(phase+time*.259))
}
// Route offsets are measured in stair pitches. Differences in cadence
// are within groups. A procession never overtakes the line ahead.
export function terraces(person){
  const lines=[
    [-16.773,1.227,[12.2,20.7,27.1,93,101.2,205.65]],
    [-7.283,1.056,[45.32,53.74,152.39,160.12,202,210.45,218.12]],
    [7.351,1.163,[74,81.11,87.2,169.123,255,262.819]],
    [16.746,1.343,[31.27,68.18,77.5,109,182.52,190.21,197.87,245]]
  ]
  const colors=[0x872e27,0xd2b994,0x434340,0x31535b,0xe8d6bd,0xdacdb7,0x572b24]
  const types=[10,3,2,9,2,10,9]
  let n=0
  for(const [center,pace,offsets] of lines)for(const phase of offsets){
    const p=person(center,4,-9.82,PI,7)
    p.procession={center,phase,pace,type:types[(n+floor(phase))%types.length]}
    p.paint=colors[(n*5+floor(phase*.811))%colors.length]
    p.ritual=n%6===1?3:n%5===3?1:n%7===2?0:-1
    ascend(p,0);n++
  }
  for(const side of [-1,1]){
    const x=12*side
    for(const [u,v,a,kind] of [[-3.173,11.67,.643,3],[3.536,10.741,-1.06,-1],[-2.71,6.639,1.481,-1]]){
      const y=v<7.?45.537:44.018
      const p=person(x+u*side,y,-61.12+v,a*side,3)
      p.ritual=kind;p.paint=side>0?0x813c2c:0x296474
    }
    for(const [u,v,a] of [[32.44,-11.893,-.437],[35.31,-11.927,.871],[37.44,-15.971,-2.92],[48.421,-27.172,.489]]){
      const y=u===37.44?4.568:4.014
      const p=person(u*side,y,v,a*side,3)
      if(y>4.3)p.ritual=3
    }
  }
}
