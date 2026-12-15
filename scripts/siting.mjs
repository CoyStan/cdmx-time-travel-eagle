// Search the final instance stream by mesh and XY rectangle (map X / Z).
// E.g. node scripts/siting.mjs '^trade_' -14 14 184 260
import {course} from './flight-bench.mjs'
import {fileURLToPath} from 'node:url'
export function siting(scene){
  const {values:v,bounds:b}=scene.seal()
  return function *interest(pattern,x0=-1e5,x1=1e5,z0=-1e5,z1=1e5,y0=-1e5,y1=1e5){
    for(let i=0;i<scene.permanent;i++){
      const h=i*8,k=i*20
      const x=v[k+3],y=v[k+7],z=v[k+11]
      if(x<x0||x>x1||y<y0||y>y1||z<z0||z>z1)continue
      const model=scene.models[b[h+6]]
      if(!pattern.test(model.name))continue
      yield {model,x,y,z,yaw:Math.atan2(v[k+2],v[k+10]),w:Math.hypot(v[k],v[k+8]),h:v[k+5],d:Math.hypot(v[k+2],v[k+10]),
        cx:b[h],cy:b[h+1],cz:b[h+2],radius:b[h+3],near:b[h+4],far:b[h+5],mask:b[h+7]}
    }
  }
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [name='^trade_',...ranges]=process.argv.slice(2)
  const where=siting(course().scene)
  for(const {model,x,y,z,yaw,w,h,d,near} of where(new RegExp(name),...ranges.map(Number))){
    if(near>0)continue
    console.log(model.name,...[x,y,z,yaw,w,h,d].map(x=>+x.toFixed(3)))
  }
}
