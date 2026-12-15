// A pair of curved, keeled blades. Size, aspect ratio and spin vary at
// release. Use the same alpha charts as the terminal shoots.
import {specimens} from './leaflets.mjs'
import {workshop} from './workshop.mjs'
import {surf as S,role} from '../../src/native/materials.js'
export function looseLeaves(mesh){
  for(const k of [0,1]){
    const g=workshop(4457+k*1231)
    const [left,top,right,bottom,root]=specimens[k?6:0]
    const span=k?.044:.072,L=k?.178:.134
    const blade=[.368,.471,k?.722:.431]
    g.sheet(6,7,(u,t)=>{
      const along=left+(right-left)*u
      const x=(along-root)*span/(right-left)
      const ridge=Math.sqrt(x*x+.000006)-.00245
      const curve=Math.sin(t*Math.PI)
      const z=L*(t-.475)
      return [[x,.014*curve+.234*ridge+x*(t-.43)*.77,z],
        [along,1-(bottom+(top-bottom)*t)],.836+.242*t]
    },S.blade,blade,true)
    const spine=[0,.246,.5,.749,.964].map(t=>[0,.014*Math.sin(t*Math.PI)+.00055,(t-.475)*L,.0012-.00106*t])
    g.tube([[0,-.004,-.581*L,.00144],...spine],4,S.plain,0x93a443)
    mesh('windfall'+k,g.finish(),S.blade,role.windfall)
  }
}
