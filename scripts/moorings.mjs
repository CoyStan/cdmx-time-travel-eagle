// Traverse the waterfront with the actual player integrator and the same
// settle + start sequence as scripts/overpass.cjs. Read back exact weights
// from the packed meshes. Samples against hard contacts omit people and cloth.
import {course} from './flight-bench.mjs'
import {glide} from './arcade.mjs'
import {inspectBird} from './raptor/audit.mjs'
import {fileURLToPath} from 'node:url'
export const flights={
  north:{start:[14.137,3.773,211.644,-.004,14.77],at:5.32,frames:94},
  south:{start:[14.283,3.837,189.134,3.138,15.63],at:5.7,frames:119},
  crowd:{start:[14.462,3.667,185.44,3.134,16.22],at:3.3,frames:120},
  rail:{start:[-3.7,3.323,208.287,-1.576,13.41],at:2.612,frames:90},
  net:{start:[1.12,3.323,208.287,-1.576,13.41],at:2.612,frames:90},
  pots:{start:[7.996,1.042,211.18,-.123,16.08],at:3.6,frames:123},
  southbank:{start:[6.62,.27,241.04,-.027,22.33],at:13,frames:186,keys:[[0,186,'stoop']]},
  west:{start:[-6.969,.311,179.31,3.196,18.62],at:1.58,frames:221,keys:[[0,206,'stoop']]},
}
export function check(world,setup){
  const test=inspectBird(['mantle','feet','head','tail','wings'])
  let min=100,called=0
  const line=glide(world,{...setup,inspect(s,i,people,c,bird,list){
    test.check(bird.palette,s.p,list,i/60)
    min=Math.min(min,s.p.distanceTo(c.position))
    called=Math.max(called,world.life.stats.reacting)
  }})
  return {...line,called,minBoom:+min.toFixed(4),body:test.result()}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const w=course()
  const results={moored:w.city.boats.filter(o=>o.moored).length}
  for(const [id,v] of Object.entries(flights))results[id]=check(w,v)
  console.log(JSON.stringify(results,null,2))
}
