import {createCanvas} from '@napi-rs/canvas'
import {surf as S} from '../../src/native/materials.js'
import {colors,tau} from './workshop.mjs'
const {floor,sin,cos,abs,min,max,pow,sqrt,round,hypot,exp}=Math
const fract=x=>x-floor(x)
const sat=x=>max(0,min(x,1))
const wrap=(i,n)=>(i%n+n)%n
const smooth=x=>sat(x)*sat(x)*(3-2*sat(x))
const fade=(a,b,x)=>smooth((x-a)/(b-a))
function noiseField(seed){
  const {r}=colors(seed)
  const table=Float32Array.from({length:65536},()=>r(-1,1))
  return (u,v,n=8,m=n)=>{
    const x=u*n,y=v*m
    const i=floor(x),j=floor(y)
    const a=smooth(x-i),b=smooth(y-j)
    const x0=wrap(i,n)&255,x1=wrap(i+1,n)&255
    const y0=(wrap(j,m)&255)*256,y1=(wrap(j+1,m)&255)*256
    return (1-b)*(table[y0+x0]*(1-a)+a*table[y0+x1])+b*(table[y1+x0]*(1-a)+a*table[y1+x1])
  }
}
// Output albedo plus a linear RG normal, blue roughness and alpha cavity.
// Evaluate a periodic height field before sampling either derivative.
export function tile(size,fn,scale=1){
  const image=createCanvas(size,size),relief=createCanvas(size,size)
  const a=image.getContext('2d'),p=relief.getContext('2d')
  const paint=a.createImageData(size,size),trace=p.createImageData(size,size)
  const c=paint.data,t=trace.data,h=new Float32Array(size*size)
  for(let y=0,i=0;y<size;y++)for(let x=0;x<size;x++,i++){
    const [r,g,b,d,rough,occlusion=1,alpha=1]=fn((x+.5)/size,1-(y+.5)/size,x,y)
    const k=i*4
    c[k]=r;c[k+1]=g;c[k+2]=b;c[k+3]=alpha*255
    h[i]=d
    t[k+2]=255*rough;t[k+3]=255*occlusion
  }
  for(let y=0,i=0;y<size;y++)for(let x=0;x<size;x++,i++){
    const dx=(h[wrap(x-1,size)+y*size]-h[wrap(x+1,size)+y*size])*scale
    const dy=(h[x+wrap(y-1,size)*size]-h[x+wrap(y+1,size)*size])*scale
    const f=127/sqrt(1+dx*dx+dy*dy)
    t[4*i]=128+dx*f;t[4*i+1]=128+dy*f
  }
  a.putImageData(paint,0,0);p.putImageData(trace,0,0)
  return {image,relief,height:h}
}

// A metre across, three along the fibres. The growth bands bend around
// the same knots as the fine grain, tool scars and small drying checks.
// Colours are for the dry wood. Moving wetting and sheen are in WGSL.
export function ahuehuete(){
  const seed=colors(12846)
  const N=noiseField(8762)
  const knots=[[.217,.642,.057],[.758,.888,.046],[.554,.166,.091],[.272,.075,.024],[.903,.329,.039]]
  return tile(1536,(u,v)=>{
    let path=u+.011*N(u,v,5,4)+.0041*N(u,v,12,7)+.00176*N(u,v,24,12)
    let heart=0,halo=0,split=0
    for(const [s,t,r] of knots){
      const x=fract(path-s+.5)-.5,y=(fract(v-t+.5)-.5)*2.515
      if(abs(x)>r*4||abs(y)>r*6)continue
      const d=hypot(x/r,y/r)
      path-=.754*x*exp(-d*d*.47)
      heart+=exp(-1.93*d*d)+.38*exp(-30*(d-.73)*(d-.73))
      halo+=.5*(.92+.47*sin(d*16.))*exp(-2.13*d*d)
      split+=exp(-6.*(x/r)**2-.083*(y/r)**2)
    }
    const line=N(path,v,77,5),broad=N(path,v,27,4)
    const thread=N(path,v,233,16),spall=N(path,v,31,137)
    const fibre=N(path,v,241,43)
    const curve=path*59+line*.342+broad+thread*.051
    const band=(.5+.5*sin(tau*curve))**7
    const grain=seed.r(-1,1)+.37*N(path,v,211,235)
    const roughCut=N(path+.013*sin(tau*v),v,37,66)
    const chips=smooth((roughCut-.441)*3.87)*(.666+.38*spall)
    const gouge=1-smooth(abs(fract(curve*.139)-.5)*37)
    const check=gouge*smooth((line+split+.19)*2.04)
    const pores=max(0,-fibre*.96+.29*spall+.16*grain-.671)*2.31
    const tree=.63*heart+.76*check+.137*band+.263*pores+.035*split
    const diffuse=.874+.219*broad+.067*line+.106*thread+.041*fibre+.047*grain-.031*chips-tree
    const h=.045*grain+.123*thread+.244*line+.095*fibre+.027*spall-.419*chips-.324*pores-.918*check-.227*band-.123*heart
    const rough=.661+.137*line+.108*spall+.09*grain-.15*chips
    const age=.084*halo+.081*chips+.023*line
    const m=1-max(0,tree-.16)*.46
    return [max(43,188*(diffuse+age)),max(27,134*(diffuse+age*.89+.031*spall)),max(17,92*(diffuse+age*.68+.041*broad)),h,rough,m]
  },.847)
}
// Four local clays. Slip, brushwork, abrasion and firing share a surface.
// The long axis wraps the whole vessel. Each band meets itself at the seam.
export function burnishedClay(){
  const {r}=colors(481319),N=noiseField(8273)
  const body=[[204,153,103],[227,143,67],[161,67,37],[223,168,98]]
  const dark=[[123,44,26],[48,26,18],[78,22,17],[54,26,21]]
  const slip=[[165,71,36],[160,56,25],[215,155,86],[163,54,27]]
  return tile(1024,(u,v)=>{
    const k=floor(4*v),w=fract(4*v)
    const broad=N(u,v,7,13),stain=N(u,v,13,27),bodySlip=N(u,v,28,43)
    const oxides=N(u,v,63,91),grain=r(-1,1),drag=N(u,v,23,542)
    const streak=N(u,v,65,461),rub=N(u,v,182,33),pin=N(u,v,284,291)
    const x=u+.00116*oxides+.00225*N(u,v,33,41)+.0032*N(u,v,21,12)
    const y=w+.0087*N(u,v,11,13)+.0043*bodySlip+.00255*oxides
    const line=(a,b,t=y,s=.0029)=>fade(a-s,a+s,t)*fade(b+s,b-s,t)
    const stroke=(a,t,radius)=>fade(radius+.003,radius-.003,abs(t-a))
    const dot=(x,y,sz)=>fade(sz+.053,sz-.053,hypot(x,y))
    let ink=0,dip=0
    // A washed red shoulder on the unslipped cooking clay.
    if(k===0){
      const sweep=.025*broad+.013*bodySlip+.016*rub
      dip=.638*fade(.695,.758,y+sweep)+.579*line(.566,.606,y+sweep*.367,.012)
      ink=.576*line(.902,.968)+.364*line(.82,.831)
    }else if(k===1){
      // Paired tapering arches, brush dots, small strokes on the return.
      const a=abs(fract(x*13)-.5),b=y-.428
      const arch=.144*(1.-(2.22*a)**2)
      const tick=abs(fract(x*65)-.5)
      const cap=dot(5.6*a,10.3*(b+.025),.367)
      const edge=line(.297,.571)*stroke(arch,b,.012+.0034*drag)
      const bud=stroke(.53,hypot(2.7*a,5.613*(b+.124)),.058)
      const ray=line(.303,.552)*line(.426,.492,a,.017)
      ink=cap+edge+bud*line(.322,.471)+ray
      ink+=line(.218,.224)+line(.247,.287)+line(.304,.316)
      ink+=line(.584,.592)+line(.612,.636)+line(.704,.718)+line(.819,.835)
      ink+=line(.649,.698)*fade(.141,.044,tick)+line(.914,.953)
      dip=.892*line(.114,.203)+line(.724,.814)+line(.944,1.04)
    }else if(k===2){
      // Deep iron-rich red. Broad worn lines run under the rim.
      const a=fract(x*16+y*.21),zig=abs(a-.5)
      const band=.39+.157*(.5-zig)
      dip=line(.263,.276)+line(.491,.507)+line(.694,.711)+line(.822,.836)
      dip+=stroke(band,y,.0084)*.849
      ink=line(.301,.336)+line(.527,.592)+line(.611,.621)+line(.84,.931)
      ink+=stroke(band-.029,y,.0115)*.826+line(.713,.816)*line(.321,.614,fract(x*66+y*2.79),.079)
    }else{
      // A central lozenge and a fine crossed band under a short red neck.
      const a=abs(fract(x*11)-.5),b=(y-.428)*3.58
      const d=2.3*a+abs(b)
      const dots=dot(3.4*(a-.488),1.17*b,.126)
      ink=line(.214,.231)+line(.258,.266)+line(.581,.596)+line(.612,.629)
      ink+=line(.685,.694)+line(.728,.737)+line(.929,.961)
      ink+=line(.265,.576)*(fade(.164,.123,d)+stroke(.341,d,.037)+stroke(.6,d,.063)+dots)
      ink+=line(.776,.893)*sat(line(.19,.273,fract(x*42-3.24*y),.061)+line(.37,.468,fract(x*42+3.24*y),.048))
      dip=line(.136,.204)+line(.635,.68)+line(.904,.984)
    }
    // Warm ash patches, fire clouds, trapped grit and a loss of paint where
    // the lip, foot or widest part rub against a mat or another bowl.
    const reducing=fade(.346,.896,.669*broad+.451*stain+.15*bodySlip-.182*w+.058*oxides)
    const soot=fade(.459,.978,.483*broad-.513*stain+.151*rub+.187*oxides+.079-.434*w)
    const pinHole=fade(.869,1.142,pin+.206*grain)
    const temper=fade(.813,1.008,grain*.67+.553*pin)
    const edge=max(fade(.81,.993,y),1.-fade(.012,.194,y),line(.412,.548,y,.07)*.462)
    const abrasion=fade(.237,.694,.306*edge+.269*streak+.247*rub+.208*bodySlip+.139*grain)
    const flow=.906+.097*stain+.061*oxides+.089*drag+.039*grain
    const wear=sat(flow)*(1.-.754*abrasion-.167*pinHole)
    ink=sat(ink)*wear
    dip=sat(dip)*sat(.976+.074*drag-.49*abrasion)
    const polished=sat(.591+.261*stain-.189*drag+.146*pin+.061*grain+.151*w-.382*abrasion)
    const gain=.971+.061*stain+.052*broad+.057*drag+.045*grain+.059*oxides+.041*streak+.031*rub
    const rgb=body[k].map((c,i)=>{
      const tone=(1.-ink)*((1.-dip)*c+dip*slip[k][i])+dark[k][i]*ink
      const fired=tone*gain*(1.-[.349,.229,.056][i]*reducing)*(1.-[.491,.46,.397][i]*soot)
      return fired*(1.-pinHole*.546)+[37,42,36][i]*temper+abrasion*[12,9,5][i]
    })
    const h=.073*drag+.067*streak+.112*oxides+.136*bodySlip+.513*stain+.037*pin+.021*grain
    const height=h-.268*pinHole+.109*temper+.021*dip+.034*ink
    const rough=[.728,.58,.53,.607][k]-.202*polished+.153*abrasion+.064*soot+.093*drag+.039*oxides
    return [...rgb,height,rough,1.-.476*pinHole]
  },.708)
}
// A continuous over-under pattern. The vertical stakes flatten where the
// crossing splint passes outside. The two have distinct longitudinal fibre.
export function plait(){
  const {r}=colors(4147),N=noiseField(2341)
  return tile(768,(u,v)=>{
    const x=u*24+.104*N(u,v,19,4),y=v*32+.161*N(u,v,5,21)+.036*sin(6.2831853*u)
    const a=fract(x)-.5,b=fract(y)-.5
    const over=cos((x-.5)*Math.PI)*cos((y-.5)*Math.PI)
    const fibreA=N(u,v,227,14)+.47*N(u,v,86,12)
    const fibreB=N(u,v,17,239)+.44*N(u,v,18,137)
    const warp=1.31*(1-abs(a*2)**3.3)-1.1+over*.484+fibreA*.045
    const weft=1.23*(1-abs(b*2)**2.47)-.763-over*.62+fibreB*.065
    const h=max(warp,weft)
    const t=warp>weft?fibreA:fibreB
    const shade=.836+.078*floor(2.02*h)+.128*h+.082*t+.082*N(u,v,13,29)+.057*N(u,v,5,4)+.07*r(-1,1)
    return [228*shade,(176+13*t)*shade,(112+8*t)*shade,h,.754+.06*t,.47+.47*sat(.47+h)]
  },2.92)
}
// Shell, waxy skin and four colour families of maize. The kernels of
// neighbouring rows are displaced a little relative to one another.
export function harvest(){
  const N=noiseField(1089),{r}=colors(1913)
  return tile(768,(u,v)=>{
    const n=N(u,v,15,32),freckle=N(u,v,82,83),fleck=r(-1,1)
    if(v>.5){
      const x=u*16+.045*freckle+.123*n
      const y=(v*2-1)*23+.141*sin(7*floor(x))+.124*n
      const a=abs(fract(x)-.5)*2,b=abs(fract(y)-.5)*2
      const e=pow(a**3+b**3,.333),gain=1-fade(.62,1.144,e)
      const value=.835+.173*gain+.046*fleck+.077*n
      return [241*value,221*value,178*value,1.3*gain+.06*freckle,.373,.549+.437*gain]
    }
    const scar=fade(.63,.817,freckle+.155*fleck)
    const gain=.916+.077*n+.04*fleck-.264*scar-.037*cos(38*u)*(.37+freckle)
    return [251*gain,247*gain,242*gain,.035*fleck+.124*n+.077*freckle-scar*.23,.473+.11*freckle+.08*fleck]
  },1.46)
}
export function ceramics(paint){
  paint(S.slip,burnishedClay(),95)
  paint(S.plait,plait(),94)
  paint(S.harvest,harvest(),94)
}

// Waxy, veined pad in the lower half and four strips of striated blade
// above. The normal and roughness mark both sun damage and central ribs.
export function aquaticSurface(){
  const N=noiseField(4071),{r}=colors(1724)
  const wedge=x=>abs(fract(x)-.5)
  return tile(1024,(u,v)=>{
    const grain=r(-1,1)
    const cloud=N(u,v,13,10),fine=N(u,v,123,139)
    if(v<.5){
      const x=(u-.5)*2,y=(v-.25)*4
      const radius=hypot(x,y),a=Math.atan2(y,x)/tau
      const mottle=N(u,v,34,34)
      const turn=a*21+.173*radius+.038*mottle
      const veins=wedge(turn)
      const main=exp(-((veins*37*radius)**2))
      const spokes=radius*22-veins*1.76+fine*.094
      const secondary=exp(-((wedge(spokes)*13.2)**2))
      const scar=fade(.498,.779,mottle+.197*fine+.11*grain)
      const edge=fade(.827,.987,radius+.061*cloud+.032*mottle)
      const k=.862+.086*cloud+.048*fine+.067*mottle+.077*veins+.079*main+.03*secondary+.031*grain
      return [230*k+16*edge-39*scar,242*k-53*edge-119*scar,197*k-43*edge-82*scar,
        .316*main-.141*secondary+.066*grain+.196*mottle-.16*scar,.332+scar*.374+.114*edge+.067*mottle,.91+.064*cloud]
    }
    const local=fract(4*u),edge=abs(local-.5)
    const fibres=N(u,v,193,17),root=N(u,v,47,8)
    const path=local+.016*cloud+.037*root
    const ribs=sin(tau*path*11.)*.058+.032*sin(tau*path*33.)
    const back=exp(-((path-.5)**2)*649.)
    const stripe=fade(.802,.994,fract(v*2)+.078*fibres)
    const burnt=fade(.462,.917,.77*root+.35*fine+.213*grain+stripe*.44)
    const gain=.907+.077*fibres+.092*root+.019*grain+.097*back+.051*cloud+ribs*.31
    const glint=.109*edge+.052*grain
    return [gain*237+17*stripe,243*gain-67*burnt-39*stripe,223*gain-38*burnt-61*stripe,
        ribs+.36*back+.057*grain+.107*root,.521+glint+.14*burnt,.951-.117*burnt]
  },1.66)
}
