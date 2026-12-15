// Prepare pairs at one side of the market bays. One small item is
// inspected, turned over, and handed back. Keep the original foot traffic,
// identities and route seeds when adding new work to a market.
const {atan2,hypot,sin,cos,abs}=Math
const carrier=p=>p.kind===0||p.kind===6||p.kind===7
export function bargains(people){
  const groups=new Map(),pairs=[]
  for(const person of people){
    if(!person.exchange||person.job!==2)continue
    const id=person.exchange.id
    if(!groups.has(id))groups.set(id,[])
    groups.get(id).push(person)
  }
  for(const [id,visitors] of groups){
    let rank=-100,index=-1
    for(let i=1;i<visitors.length;i++){
      const a=visitors[i-1],b=visitors[i]
      if(carrier(a)||carrier(b))continue
      const distance=hypot(a.x-b.x,a.z-b.z)
      const show=+(a.sample>=0||b.sample>=0)
      const score=show+1-abs(distance-1.063)+.21*sin(i+id)
      if(score>rank){rank=score;index=i}
    }
    if(index===-1||rank<-.43)continue
    const a=visitors[index-1],b=visitors[index]
    const yaw=atan2(b.x-a.x,b.z-a.z)
    const span=.492*(a.size+b.size)
    const cx=(a.x+b.x)/2,cz=(a.z+b.z)/2
    const dx=sin(yaw)*span*.5,dz=cos(yaw)*span*.5
    if(visitors.some(p=>p!==a&&p!==b&&
      Math.min(hypot(p.x-cx+dx,p.z-cz+dz),hypot(p.x-cx-dx,p.z-cz-dz))<.78))continue
    const sample=a.exchange.kind
    const first=b.sample<0||a.behavior<b.behavior
    const give=first?a:b,take=first?b:a
    a.x=cx-dx;a.z=cz-dz;b.x=cx+dx;b.z=cz+dz
    for(const p of [a,b]){
      p.a=p.exchange.yaw=yaw+(p===a?0:Math.PI)
      p.clan=3500+id;p.deal=id+1
      p.freedom=.032
      p.halo=.337*p.width
      p.sample=p===give?sample:-1
    }
    pairs.push({give,take,sample,phase:(id*.813111)%1})
  }
  return pairs
}
