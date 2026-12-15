// Contact patch shared by the painter, the light pass and pedestrian feet.
// Dimensions describe physical bases, independent of the current mesh LOD.
const {abs,min,max,ceil,floor,hypot}=Math
const cell=(x,z)=>floor(x/3)+floor(z/3)*4096
export function pavement(){
  const bases=[],grid=new Map()
  function seat(x,y,z,r,h,amount=1,kind=0){
    const patch={x,y,z,r,h,amount,kind}
    bases.push(x,y,z,r,h,amount,kind,0)
    if(h<.068)return
    const margin=1.45+r
    for(let i=floor((x-margin)/3);i<=floor((x+margin)/3);i++){
      for(let j=floor((z-margin)/3);j<=floor((z+margin)/3);j++){
        const key=i+j*4096
        if(!grid.has(key))grid.set(key,[])
        grid.get(key).push(patch)
      }
    }
  }
  const near=(x,z)=>grid.get(cell(x,z))
  function clearance(x,y,z,r=.26){
    const list=near(x,z)
    if(!list)return 4
    let d=4
    for(const p of list){
      if(p.y-y>1.71||y-p.y>p.h+.031)continue
      d=min(d,hypot(x-p.x,z-p.z)-r-p.r)
    }
    return d
  }
  return {seat,bases,near,clearance}
}
