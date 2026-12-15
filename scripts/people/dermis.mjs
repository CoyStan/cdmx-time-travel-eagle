// Detail for the facial island of the fitted hm08 topology. Coordinates
// below are in approximately mm from the centre of the bridge of the nose.
// U runs down the face. V runs towards the actor's right. The feature
// masks follow this unwrap so they survive a blink, expression or head turn.
import {createCanvas} from '@napi-rs/canvas'
import {PNG} from 'pngjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {smooth,random} from '../../src/native/math.js'

const {sin,cos,abs,floor,ceil,exp,sqrt,min,max,hypot,PI}=Math
const tau=PI*2
const side=1024,S=side/240
const sq=x=>x*x,bell=x=>exp(-x*x)
const sat=x=>min(1,max(0,x))
const blend=(a,b,t)=>a+t*(b-a)
function makeNoise(r){
  const n=512,values=Float32Array.from({length:n*n},()=>r()*2-1)
  const cell=(x,y)=>values[(x&511)+((y&511)<<9)]
  return (x,y)=>{
    const i=floor(x),j=floor(y),a=x-i,b=y-j,u=a*a*(3-2*a),v=b*b*(3-2*b)
    return blend(blend(cell(i,j),cell(i+1,j),u),blend(cell(i,j+1),cell(i+1,j+1),u),v)
  }
}
function detail(mature,pores){
  const r=random(mature?85401:43506)
  const noise=makeNoise(r)
  const R=(a,b)=>blend(a,b,r())
  const height=new Float32Array(side*side),cavity=height.slice(),blood=height.slice(),oil=height.slice(),stain=height.slice()
  const pigment=createCanvas(side,side),relief=createCanvas(side,side)
  const map=pigment.getContext('2d'),micro=relief.getContext('2d')
  const rgb=map.createImageData(side,side),tr=micro.createImageData(side,side)
  const xx=x=>(120-x)*S,yy=y=>(91+y)*S
  // Work at subpixel resolution when crossing the curve, and vary
  // pressure along its length. A crease has a trough and two shoulders.
  function etch(profile,w,amount,color=.09){
    const points=Array.from({length:81},(_,i)=>profile(i/80))
    const seen=new Map()
    for(let l=1;l<points.length;l++){
      const a=points[l-1],b=points[l]
      const x0=xx(a[0]),y0=yy(a[1]),x1=xx(b[0]),y1=yy(b[1])
      const dx=x1-x0,dy=y1-y0,inv=1/max(.0001,dx*dx+dy*dy)
      const radius=w*S*2.86
      for(let j=max(0,floor(min(x0,x1)-radius));j<=min(side-1,ceil(max(x0,x1)+radius));j++)
        for(let i=max(0,floor(min(y0,y1)-radius));i<=min(side-1,ceil(max(y0,y1)+radius));i++){
          const t=sat(((j-x0)*dx+(i-y0)*dy)*inv)
          const u=(t+l-1)/80
          const edge=(.39+.63*sin(u*PI))*(1.+.271*noise(u*8,amount*2.6))
          const q=(sq(j-x0-t*dx)+sq(i-y0-t*dy))/(w*w*S*S*edge*edge)
          if(q>10)continue
          const k=j*side+i
          if(!seen.has(k)||q<seen.get(k).q)seen.set(k,{q,edge,u})
        }
    }
    for(const [k,{q,edge,u}] of seen){
      const fade=Math.pow(sin(PI*u),.574)*edge*(.849+.316*noise(29*u,81.7*amount))
      const contact=exp(-q)
      const trough=contact-.337*exp(-q*.21)
      height[k]-=amount*trough*fade
      cavity[k]+=color*contact*fade
    }
  }
  // Forehead, glabella, lower lids, cheek, philtrum, corner of the
  // mouth and spaces around the alae. Break bilateral symmetry in the
  // paths themselves, rather than adding turbulence in the shader.
  const age=mature?1:.12
  for(let j=0;j<(mature?8:3);j++){
    const width=R(13,44),x=R(-23,23),slope=R(-2.63,2.53)
    const y=-21-j*(mature?5.1:11.7)+R(-2.6,1.9)
    const phase=R(.0,tau),bend=R(-2.2,3.)
    etch(t=>[x+width*(t*2-1),y+bend*cos(t*tau)+slope*t+.86*sin(12*t+phase)+.52*noise(t*13,j)],R(.29,.77),age*R(.132,.241),.107*age)
  }
  for(const s of [-1,1]){
    const near=mature?.921:1.14
    const f=R(-.8,.6)
    etch(t=>[s*(3.+t*4.5+sin(4.34*t+f)),.6-t*R(19.97,20.24)],.77,age*.369,age*.139)
    etch(t=>[s*(7.4+t*4+1.471*cos(4*t+f)),-8.9-t*12.7],.547,.193*age,.121*age)
    etch(t=>[s*(15.6+34.2*t),4.45-8.92*Math.pow(sin(PI*t),.73)-1.91*t+f],.611,.272*near,.246)
    etch(t=>[s*(17.4+32.4*t),5.2+4.24*sin(PI*t)-4.*t+f*.62],.589,.207,.191)
    etch(t=>[s*(16.8+36.8*t),6.4+9.27*sin(PI*t)-3.51*t+f],1.173,.193+age*.189,.103+.132*age)
    etch(t=>[s*(18.8+25.6*t),10.+10.92*sin(2*t)+f],.61,.187*age,age*.149)
    for(let j=0;j<7;j++){
      const slope=-11+j*3.59
      const len=R(8.1,28.3),y=R(-1.61,1.01)+j*.845
      const start=R(39.6,46.1)
      etch(t=>[s*(start+len*t),y+slope*t+.83*sin(5*t+j)+.61*noise(t*6,j*1.61)],R(.284,.693),R(.106,.319)*age,.173*age)
      if(mature){
        const tip=R(-4.21,4.38)
        etch(t=>[s*(start+len*(.314+.489*t)),y+slope*(.314+.489*t)+tip*t+.276*sin(6*t+j)],.39,.116,.113)
      }
    }
    const high=f*.799
    etch(t=>[s*(8.+9.48*sin(t*PI*.852)),29.+16.7*t+high],.854,.423,.237)
    etch(t=>[s*(6.66+8.37*sin(PI*t*.592)),39.26+3.6*sin(t*3.87)+f],.993,.294,.229)
    etch(t=>[s*(11.51+17.68*t+4*sin(t*PI)),36.+43.41*t+f],1.46,.241+.361*age,.091+.162*age)
    etch(t=>[s*(21.14+12.64*t+1.23*sin(t*4)),50.+32.1*t+f],.481,.28*age,.191*age)
    etch(t=>[s*(20.7+8.31*t),65.6+22.71*t+high],.869,.37*age,.141*age)
    etch(t=>[s*(3.99+3.21*t),44.9+t*14.24],1.031,-.105,-.062)
    for(let j=0;j<16;j++){
      const x=R(4.,19.),slope=R(.61,2.),y=R(55.,60.)
      etch(t=>[s*(x+t*slope+.176*sin(8.*t)),y+9.11*t],.21,.071*age,.081*age)
    }
  }
  for(let j=0;j<48;j++){
    const x=R(-24.,24.),y=R(78.,82.1)
    etch(t=>[x+.98*t*sin(x*4.71)+.21*cos(t*6.83+x),y+7.41*t],.228,R(.035,.103),R(.071,.153))
  }

  // Concentrations of pigment on the exposed upper planes of the face.
  for(let l=0;l<(mature?1467:561);l++){
    const x=R(-82,82)
    const y=R(-53,110)
    const a=abs(x),density=.162+.8*bell((y+28)/16)+.58*bell((a-38)/24)*bell((y-25)/8)
    if(density<r()||y>53&&y<86&&a<34)continue
    const size=R(.36,1.72)*(l%18?.558:1.),weight=R(.055,.324)*density
    const u=xx(x),v=yy(y),span=ceil(size*2.4*S)
    for(let j=floor(u)-span;j<=u+span;j++)for(let i=floor(v)-span;i<=v+span;i++){
      const k=j*side+i
      const value=exp(-((j-u)**2+.73*(i-v)**2)/(S*S*size*size))*(1+.274*noise(j*.191,i*.217))
      stain[k]+=weight*value
      height[k]+=.074*weight*value
    }
  }
  // Tiny depressions around follicles, mostly along the jaw, the
  // temples, and where the pores turn under the cheek. Keep the warm
  // flush broader than the high-frequency slope and specular breakup.
  for(let l=0;l<27631;l++){
    const x=R(-88,88),y=R(-61,119)
    const edge=bell((abs(x)-48)/24)*bell((y-39)/33)
    const oil=bell(x/21)*bell((y-26)/14)
    if(y>54&&y<84&&abs(x)<27||y<8&&y>-4&&abs(abs(x)-32)<16)continue
    const size=R(.146,.353)+.059*edge
    const depth=R(.018,.062)*(.683+.389*age+.321*oil+.361*edge)
    const u=xx(x),v=yy(y),span=ceil(1.81*size*S)
    const aspect=R(.5,1.239)
    for(let j=floor(u)-span;j<=u+span;j++)for(let i=floor(v)-span;i<=v+span;i++){
      const k=j*side+i
      const a=j-u,b=i-v
      const q=(a*a+sq(b+.21*a)*aspect)/(S*S*size*size)
      const pore=exp(-q)
      height[k]-=depth*(pore-.209*exp(-.382*q))
      stain[k]+=depth*2.24*pore
    }
  }
  for(let j=0,k=0;j<side;j++)for(let i=0;i<side;i++,k++){
    const x=120-j/S,y=i/S-91,w=abs(x)
    const speck=noise(x*1.163,y*1.163)
    const medium=noise(x*.388+94.9,y*.388-18.6)
    const here=noise(x*.053+13.7,y*.053+6.7)
    const diffuse=noise(x*.139,y*.139)
    const patches=here*.67+.334*diffuse+.144*medium+.066*speck
    const tone=patches+speck*.216+medium*.313
    const warm=bell((w-40)/17)*bell((y-26)/19)
    const nose=bell(x/14)*bell((y-35)/13)
    const bags=bell((w-32.3)/17.8)*bell((y-6.17)/9.1)
    const brow=bell((w-32.1)/23.9)*bell((y+10.)/6.78)
    const temple=bell((w-67)/14.2)*bell((y+4.)/22.)
    const ear=bell((w-101)/17.)*bell((y-13)/39.)
    const forehead=bell(x/47.)*bell((y+35)/18.)
    const smile=bell((w-21.)/2.97)*bell((y-69.)/3.99)
    const eye=bell((w-31.)/15.)*bell((y-2.7)/5.13)
    const lid=bell((w-33.)/15.93)*bell((y+.7)/4.38)
    const lip=smooth(1.18,.72,hypot(x/23.,(y-71.5+2.9*sq(x/24))/14.1))
    const beard=bell((max(0,w-13))/23)*bell((y-99.)/11.)
    const tear=bell((w-15.7)/3.91)*bell((y-5.21)/3.31)
    const marrow=bell((w-44.3)/23.7)*bell((y-44.+.167*x)/29.)
    const crescent=bell((y+12.9-.0041*sq(w-31))/5.87)*bell((w-31)/17.)
    const sun=bell((w-32)/32.1)*bell((y-24.7)/13.2)+.71*forehead+.277*ear
    const peri=bell((y-19.-.0067*sq(w-13))/3.33)*bell((w-31.)/10.41)
    const shadow=bell((w-10.3)/6)*bell((y-41.6)/2.8)
    const groove=bell((y-87.8+.0027*x*x)/3)*bell(x/16)
    oil[k]=.557+.108*patches+.115*speck+.057*medium-.103*nose-.024*forehead+
      .031*temple+.053*cavity[k]-.073*lip-.134*eye-.042*warm+.027*age-.041*marrow-.028*crescent
    blood[k]=.103*patches+.105*warm+.124*nose+.172*ear+.084*lip+.087*smile+.142*eye+
      .143*tear+.057*marrow+.074*noise(7.+x*.207,y*.19)+.077*peri-.048*groove
    const fold=age*(.079+.027*medium)
    cavity[k]+=.147*bags+.156*eye+.148*lid+.249*shadow+.179*smile+.137*groove+
      (.068+fold)*temple+(.132+.061*age)*brow+.059*beard-.029*forehead-.046*warm+.052*peri+.067*crescent
    const sy=(floor(8.53*y+9.13*diffuse)&1023),sx=(floor(8.53*x+7.76*here)&1023)
    const nib=(pores[(sy*1024+sx)*4]-147)*.0071
    const poreWeight=.89+.62*age+.47*nose+.29*warm-.46*eye
    height[k]+=poreWeight*(nib+speck*.011+(r()-.5)*.0153)+medium*.031+.09*diffuse+.15*here
    stain[k]+=.112*tone+.168*min(.114,-nib)-.037*medium+sun*(.016+.062*medium+.043*diffuse)
    // Store multiplicative reflectance so different characters can share
    // the regional detail with different base pigments. 188 sRGB is unity.
    const color=exp(-stain[k]-.94*cavity[k])
    const gain=188*Math.pow(color,.445)
    const red=blood[k]
    rgb.data[k*4]=gain*(1+.097*red-.036*bags+.017*diffuse-.027*lip)
    rgb.data[k*4+1]=gain*(1-.327*red+.013*forehead+.024*lip)
    rgb.data[k*4+2]=gain*(1-.246*red+.128*bags+.049*temple+.037*patches+.04*lip-.018*sun)
    rgb.data[k*4+3]=255
  }
  const at=(x,y)=>height[(x&1023)+((y&1023)<<10)]
  for(let j=0,k=0;j<side;j++)for(let i=0;i<side;i++,k++){
    const a=at(i+1,j),b=at(i-1,j),c=at(i,j+1),d=at(i,j-1)
    const h=height[k]
    const local=(a+b+c+d)*.25
    const thick=(at(i+4,j)+at(i-4,j)+at(i,j-4)+at(i,j+4))*.25
    tr.data[k*4]=128+231*max(-.513,min(.513,(b-a)*S*.543))
    tr.data[k*4+1]=128+231*max(-.513,min(.513,(d-c)*S*.543))
    tr.data[k*4+2]=255*max(.234,min(.73,oil[k]))
    tr.data[k*4+3]=255*sat(1.-.59*max(0,cavity[k])-.859*max(0,.51*local+.49*thick-h))
  }
  map.putImageData(rgb,0,0);micro.putImageData(tr,0,0)
  return {image:pigment,relief}
}
export function dermis(dir='public/art/'){
  const pores=PNG.sync.read(readFileSync('art/skin/Height.png')).data
  for(const mature of [false,true]){
    const {image,relief}=detail(mature,pores)
    const name=mature?'expressionB':'expressionA'
    writeFileSync(dir+name+'.webp',image.toBuffer('image/webp',96))
    writeFileSync(dir+'trace_'+name+'.webp',relief.toBuffer('image/webp',97))
  }
}
if(process.argv[1]===fileURLToPath(import.meta.url))dermis()

