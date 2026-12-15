// A whole circuit, including both turns, fits inside this bound. The
// camera can move 21 metres before we rebuild the working set. Agents
// outside it keep an absolute clock and are evaluated at the current time
// before they can re-enter any view. Preserve creation order for contacts.
export function walkDistrict(people){
  const routes=new Float32Array(people.length*4)
  let n=0
  for(const p of people){
    const l=p.lane
    const x=l?l.x:p.x,z=l?l.z:p.z
    const dx=l?l.length*.5*l.dx:0
    const dz=l?l.length*.5*l.dz:0
    // Include the pair walking abreast, the approach to an arcade
    // and the wider spread of travellers on the raised approach roads.
    const pad=l?p.radius+Math.abs(p.companion||0)+Math.abs(p.travel?.side||0)+5:p.procession?94:1
    routes[n++]=x+dx;routes[n++]=z+dz
    routes[n++]=Math.abs(dx)+pad;routes[n++]=Math.abs(dz)+pad
  }
  const district=[]
  let x=1e6,z=1e6
  return eye=>{
    if((x-eye.x)**2+(z-eye.z)**2<441)return district
    district.length=0;x=eye.x;z=eye.z
    for(let i=0,k=0;i<people.length;i++,k+=4){
      const a=Math.max(0,Math.abs(x-routes[k])-routes[k+2])
      const b=Math.max(0,Math.abs(z-routes[k+1])-routes[k+3])
      const range=people[i].court?470:319
      if(a*a+b*b<=range*range)district.push(people[i])
      else people[i].range=Infinity
    }
    return district
  }
}
