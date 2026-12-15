// Metered heights for the near field. Run this from the Island root.
// Keep the existing direction and pigment images, including fine splits,
// tied to the same original seeded patterns. R is the exact splint height
// from the path tracer, G the kernels, B the clay, A the timber.
import {plait,harvest,burnishedClay,ahuehuete} from './surfaces.mjs'
import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
const {min,max,floor,round,sqrt}=Math
const N=1024
const field=new Uint8Array(N*N*4)
function plate(slot,source,mm){
 const {height}=source(),n=sqrt(height.length)
 if(n%1)throw Error('Expected square material plate')
 const sample=(x,y)=>height[(x+n)%n+n*((y+n)%n)]
 let lo=100,hi=-100,sum=0
 const pixel=u=>(u+.5)*n/N-.5
 for(let j=0;j<N;j++){
  const b=pixel(j),y=floor(b),t=b-y
  for(let i=0;i<N;i++){
   const a=pixel(i),x=floor(a),s=a-x
   const value=(1.-s)*((1.-t)*sample(x,y)+t*sample(x,y+1))+s*((1.-t)*sample(x+1,y)+t*sample(x+1,y+1))
   const h=mm(value)
   lo=min(lo,h);hi=max(hi,h);sum+=h
   field[(i+j*N)*4+slot]=round((.5+max(-.5,min(.5,h/6.)))*255)
  }
 }
 console.log(source.name,n,[lo,hi,sum/N/N].map(q=>q.toFixed(4)),'mm')
}
plate(0,plait,h=>min(2.33,max(-2.94,(h-.378)*2.43)))
plate(1,harvest,h=>1.813*(h-.44))
plate(2,burnishedClay,h=>1.169*h)
plate(3,ahuehuete,h=>1.729*h)
const data=gzipSync(field,{level:9})
console.log(data.length,createHash('sha256').update(data).digest('hex'))
writeFileSync('public/art/market_depth.bin.gz',data)
