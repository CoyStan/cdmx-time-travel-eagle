// Pack topology alone. Vertex positions, normals, land use, elevation and
// the original height queries are shared with the full-res survey. Each
// radial sector locks all border vertices to its neighbours before reducing.
import {readFileSync,writeFileSync,renameSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import {MeshoptSimplifier as reduce} from 'meshoptimizer'
import {landscape} from '../../src/native/landscape.js'
import {STRIDE} from '../../src/native/materials.js'
const dir=process.argv.includes('--trial')?'output/sculpt/trial/':'public/art/'
const pack={models:{},nv:0,ne:0}
const {e,v}=landscape(pack,gunzipSync(readFileSync('public/art/valley.bin.gz')))
const f=new Float32Array(v.buffer),n=new Int8Array(v.buffer)
const factors=process.argv.filter(arg=>Number(arg)>0).map(Number)
const tolerances=factors.length===3?factors:[.162,.652,3.67]
const byBand=tolerances.map(()=>({input:0,output:0,error:0}))
const sectors=pack.reliefNames.length,file=[Uint32Array.of(0x32455342,v.length,sectors)]
const header=new Uint32Array(sectors)
file.push(header)
await reduce.ready
for(let i=0;i<sectors;i++){
  const name=pack.reliefNames[i]
  const band=i%3
  const {nv,v:base,e:index,ne}=pack.models[name]
  if(nv>=65536)throw Error('Sector too large')
  const ids=e.subarray(index,index+ne),stats=byBand[band]
  const pos=new Float32Array(nv*3),details=new Float32Array(nv*6)
  for(let j=0;j<nv;j++){
    const k=(base+j)*STRIDE
    for(let d=0;d<3;d++){
      pos[3*j+d]=f[k/4+d]
      details[6*j+d]=n[k+12+d]/127
      details[6*j+3+d]=v[k+24+d]/255
    }
  }
  const budget=tolerances[band]
  const [result,error]=reduce.simplifyWithAttributes(ids,pos,3,details,6,
    [.019,.01,.019,.013,.012,.017].map(t=>t*budget),null,3*726,budget,['Sparse','LockBorder','ErrorAbsolute'])
  stats.input+=ne/3
  stats.output+=result.length/3
  stats.error=Math.max(error,stats.error)
  const delta=new Uint16Array(result.length)
  for(let j=0,last=0;j<delta.length;j++){
    delta[j]=result[j]-last;last=result[j]
  }
  file.push(delta)
  header[i]=result.length
}
const bytes=gzipSync(Buffer.concat(file.map(x=>Buffer.from(x.buffer))),{level:6})
const out=dir+'contour.bin.gz'
writeFileSync(out+'.part',bytes)
renameSync(out+'.part',out)
console.log(tolerances,byBand,bytes.length)
