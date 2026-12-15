// Recover the directional variation of diffuse skylight from the local
// panorama. Integrate a white Lambertian patch under the upper hemisphere
// for a sequence of orientations. Output is the *mean visible colour*.
// The game separately measures how much of that hemisphere each surface
// sees, including occlusion by trees, neighbouring buildings and awnings.
import {loadImage,createCanvas} from '@napi-rs/canvas'
import {writeFileSync} from 'node:fs'
const {max,min,hypot,sin,cos,PI,sqrt,pow,acos,asin,abs,floor,exp}=Math
const tau=2*PI
const H=512,W=H*2
const c=createCanvas(W,H).getContext('2d')
c.imageSmoothingEnabled=true
c.imageSmoothingQuality='high'
c.drawImage(await loadImage('public/env/sky.jpg'),0,0,W,H)
const a=c.getImageData(0,0,W,H).data
const clamp=t=>min(1,max(0,t))
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const linear=x=>x<=.04045?x/12.92:pow((x+.055)/1.055,2.4)
const solarElevation=Math.atan2(.169,hypot(.426,.86))
const sourceSun=[5068/8192,1914/4096]
const shift=solarElevation-(.5-sourceSun[1])*PI
const middayElevation=Math.atan2(1.19,hypot(.426,.86))
function sky(dir,high){
  const [x,y,z]=dir,el=asin(y)
  const h=Math.atan2(x,z)
  const u=sourceSun[0]+h/tau
  const v=.5-max(.002,el-shift*(1-smooth(.36,1.57,el)))/PI
  const index=(floor(v*H)*W+floor((u%1)*W))*4
  const q=smooth(.078,.169,y)
  const r=smooth(.002,.152,y)
  const alignment=max(0,z*cos(solarElevation)+y*sin(solarElevation))
  const forward=.157*pow(alignment,4)+.488*pow(alignment,24)+.814*pow(alignment,165)
  return [0,1,2].map(j=>{
    const rad=linear(a[index+j]/255)*[.721,.938,1.268][j]
    const ambient=[.84,.834,.779][j]*(1-r)+[.607,.733,.898][j]*r
    if(high){
      const mask=1-smooth(.178,.459,hypot(x,y-.17355,z-.98482))
      const away=(max(0,floor((v-.018)*H))*W+(floor((u-.244)*W)+W)%W)*4
      const col=[0,1,2].map(k=>linear(a[index+k]/255)*(1-mask)+linear(a[away+k]/255)*mask)
      const cosSun=max(0,z*cos(middayElevation)+y*sin(middayElevation))
      const path=exp(-[8.311,6.94,5.85][j]*y)
      const clear=([.055,.202,.537][j]*(1-path)+[.998,1.165,1.373][j]*path)*(.962+.104*cosSun*cosSun)
      const k=smooth(.051,.174,y)*smooth(.037,.212,col[0]-.388*col[2])
      const q=smooth(.213,.634,col[1])
      const scatter=(.026+2.684*pow(col[1],1.148))*([.572,.716,.942][j]*(1-q)+[1.056,1.026,.962][j]*q)
      return clear*(1-k)+scatter*k+[1,.962,.914][j]*(.153*pow(cosSun,9)+2.73*pow(cosSun,173))
    }
    const scattered=ambient*(1-q)+rad*q*(.937+.752*linear(a[index]/255))
    return scattered+forward*[1,.617,.278][j]
  })
}
const dirs=(n,above)=>Array.from({length:n},(_,i)=>{
  const y=1-(i+.5)/n*(above?1:1.979)
  const r=sqrt(1-y*y)
  return [r*sin(i*2.39996323),y,r*cos(i*2.39996323)]
})
function integrate(high){
const emitters=dirs(6144,true).map(d=>[...d,...sky(d,high)])
function incident([x,y,z]){
  let r=0,g=0,b=0,n=0
  for(let i=0;i<emitters.length;i++){
    const a=emitters[i]
    const weight=a[0]*x+a[1]*y+a[2]*z
    if(weight<=0)continue
    n+=weight
    r+=a[3]*weight;g+=a[4]*weight;b+=a[5]*weight
  }
  return [r/n,g/n,b/n]
}
// Reconstruct colour with the first three bands of real spherical
// harmonics. Fit after normalising by the unoccluded cosine integral.
// Scale to the grey reference of the existing irradiance cache.
const basis=([x,y,z])=>[1,x,y,z,x*y,y*z,x*z,3*y*y-1,z*z-x*x]
const white=high?[.317,.526,.882]:[.319,.461,.719]
const upwards=incident([0,1,0])
const spectrum=n=>incident(n).map((k,j)=>k*white[j]/upwards[j])
const training=dirs(670,false).map(n=>[basis(n),spectrum(n)])
const matrix=Array.from({length:9},(_,i)=>Array.from({length:12},(_,j)=>training.reduce((s,[a,b])=>s+a[i]*(j<9?a[j]:b[j-9]),0)))
for(let k=0;k<9;k++){
  const f=matrix[k][k]
  for(let j=0;j<12;j++)matrix[k][j]/=f
  for(let i=0;i<9;i++)if(i!==k){
    const r=matrix[i][k]
    for(let j=0;j<12;j++)matrix[i][j]-=r*matrix[k][j]
  }
}
const low=matrix.map(a=>a.slice(9))
if(!low.flat().every(Number.isFinite))throw Error('Non-finite sky integral')
const fitted=n=>[0,1,2].map(j=>basis(n).reduce((s,k,i)=>s+k*low[i][j],0))
const validation=dirs(469,false).flatMap(n=>spectrum(n).map((x,j)=>abs(x-fitted(n)[j])))
console.log({sourceSun,solarElevation,shift,upwards,max:max(...validation),rms:sqrt(validation.reduce((s,x)=>s+x*x,0)/validation.length)})
for(const n of [[0,1,0],[0,0,1],[0,0,-1],[1,0,0],[-1,0,0]])console.log(n,fitted(n).map(v=>v.toFixed(4)))
const L=['1.','x','y','z','(x*y)','(y*z)','(x*z)','(3.*y*y-1.)','(z*z-x*x)']
const expr=low.map((row,i)=>'vec3f('+row.map(v=>v.toFixed(6)).join(',')+')'+(i?'*'+L[i]:'')).join('\n      +')
return expr
}
const low=integrate(false)
const high=integrate(true)
const code=`// Integrated from public/env/sky.jpg by scripts/scenery/daylight.mjs.
// Local Z faces the sun, X is to its right. The visible sky area is
// measured independently in the three-dimensional irradiance volumes.
fn skySpectrum(dir:vec3f)->vec3f{
  let axis=normalize(f.sun.xz);
  let x=dot(dir.xz,vec2f(-axis.y,axis.x));
  let z=dot(dir.xz,axis);
  let y=dir.y;
  if(f.sun.y>.6){return ${high};}
  return ${low};
}
`
if(process.argv.includes('--write'))writeFileSync('src/native/shaders/skydome.wgsl',code)
