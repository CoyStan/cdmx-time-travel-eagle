import {STRIDE} from './materials.js'

// Neutral pupil to palpebral aperture centroid, in millimetres, averaged
// over both sides. Measured from the fitted head triangles by
// scripts/review/sightlines.mjs. The spare lanes of the two pivot
// records carry the horizontal and vertical correction angles.
export const centres=[
  [0.987,-1.043],[0.601,-0.339],[1.018,-1.174],[0.897,-0.801],
  [1.048,-1.165],[0.304,-0.574],[0.986,-0.881],[1.004,-1.006],
  [0.393,-0.525],[1.038,-1.079],[1.034,-1.360],[1.032,-1.258],
  [0.412,-0.736]
]
// Recover each visual axis from the fitted iris, including asymmetric
// morphs. Only read the original full head, before any LOD is selected.
export function irisPositions(pack,vertices){
  const values=new Float32Array(vertices.buffer,vertices.byteOffset,vertices.byteLength/4)
  const eyes=[]
  const uv=[[.145,.355],[.353,.149]]
  for(const [kind,body] of pack.performers.entries()){
    if(body.length!==17)throw Error('Actor table requires seventeen pivots')
    const {v,nv}=pack.models['actor'+kind+'0']
    const sum=[[0,0,0,0],[0,0,0,0]]
    for(let i=v*STRIDE;i<(v+nv)*STRIDE;i+=STRIDE){
      if(vertices[i+27]!==22)continue
      const j=i>>2
      const which=+(values[j]<0),[u,w]=uv[which]
      const distance=(values[j+4]-u)**2+(values[j+5]-w)**2
      if(distance>.023**2)continue
      const a=sum[which]
      for(let k=0;k<3;k++)a[k]+=values[j+k]-body[4][k]
      a[3]++
    }
    const [x,y]=centres[kind]??[.737,-.8]
    const bias=[Math.atan(.921*x/11.3),Math.atan(-.57*y/11.3)]
    for(const [k,a] of sum.entries()){
      if(a[3]<2)throw Error('No fitted pupil on actor '+kind)
      eyes.push([a[0]/a[3],a[1]/a[3],a[2]/a[3],bias[k]])
    }
  }
  return eyes
}
