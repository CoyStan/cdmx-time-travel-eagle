import {receiving} from './moorage.js'
import {random} from './math.js'
import {LIVE} from './scene.js'

const {abs,min,max,cos,sin,hypot}=Math
// Resolve thresholds, alleys, landings, tree beds and the other structures
// first. Goods sit on their own section of the quay behind the coping.
export function fittings(scene,city,ground){
  const {props}=scene.pack
  const rng=random(582103),pick=a=>a[rng()*a.length|0]
  const fit=scene.grounding
  const points=[]
  const boxes=[]
  for(const {p,angle,goods,landing,width} of city.wharves){
    const [cx,cz]=p,s=sin(angle),c=cos(angle)
    const busy=cz>144&&cz<285
    const move=(u,v)=>[cx+c*u+s*v,cz-s*u+c*v]
    function lot(which,u,v,k=1){
      if(!which)return
      const [x,z]=move(u,v)
      // Keep the main cross aisle open all the way to the boats.
      // No storage or tall flower jars across the embarkation edge.
      if(city.markets.some(([a,b])=>abs(z-b)<2.586&&abs(x-a)<25.77))return
      const h=1.606
      const r=k*(which==='basket'?.81:which==='jars'?.569:.47)
      if(receiving(x,z))return
      if(ground.at(x,z)>1.638||fit.clearance(x,h,z,r)<.03)return
      for(const [a,b,y] of points)if(hypot(x-a,z-b)<r+y+.062)return
      for(const [a,y,b] of city.standing)if(y<2&&abs(a-x)<1.39&&hypot(x-a,z-b)<r+.34)return
      ground.cover.query(boxes,x,h+.43,z,r,.29,1.08)
      for(const box of boxes){
        if(box.kind==='cloth'||box.kind==='leaves')continue
        if(box.hi>1.745&&box.lo<2.67)return
      }
      scene.place(props[which],x,h,z,angle,k,k,k,0xffffff,102,LIVE)
      points.push([x,z,r])
    }
    if(goods)lot(goods,goods==='basket'?.44:-.27,goods==='basket'?-1.23:-.864,goods==='agave'?1.068:1)
    if(!busy&&!landing)continue
    if(rng()<(landing?.96:.647))lot(pick(['basket','jars','jars','agave']),-width*.24,-.981-.374*rng(),.83+.256*rng())
    if(rng()<(landing?.83:.57))lot(pick(['jars','basket','agave']),width*.338,-.851-.617*rng(),.88+.319*rng())
    if(landing&&rng()<.78)lot('basket',.58,-1.231,1.027)
  }
}
