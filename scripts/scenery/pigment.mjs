// Four hand-drawn bands on lime wash. The same coat curves round a
// pier or continues across a sequence of lintels. The negative space
// is plaster, not paper. Exposure, grit and edge loss precede packing.
import {createCanvas} from '@napi-rs/canvas'
import {tile} from './surfaces.mjs'
import {colors,tau} from './workshop.mjs'
const {min,max,sin,cos,abs,floor,round,PI}=Math
const clamp=x=>min(1,max(0,x))
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const size=1536,side=size/4
const black='#352421',white='#efd7af',red='#ab3c28',sky='#49868f',amber='#d3872c'
function bands(){
  const c=createCanvas(size,size),p=c.getContext('2d')
  p.scale(side,side)
  p.lineWidth=.022;p.lineJoin='round'
  function brush(color,ink){
    if(color){p.fillStyle=color;p.fill()}
    if(ink){p.strokeStyle=ink;p.stroke()}
  }
  function poly(arr,color,ink=black){
    p.beginPath()
    for(const [i,[x,y]] of arr.entries())i?p.lineTo(x,y):p.moveTo(x,y)
    if(color)p.closePath()
    brush(color,ink)
  }
  function dot(x,y,r,color,ink){
    p.beginPath()
    p.arc(x,y,r,0,tau)
    brush(color,ink)
  }
  function rule(y,h,tone){p.fillStyle=tone;p.fillRect(0,y,4,h)}
  function border(bg,a,b){
    rule(0,1,b)
    rule(.022,.956,a)
    rule(.046,.908,black)
    rule(.057,.886,b)
    rule(.099,.802,black)
    rule(.119,.762,bg)
  }
  function spring(x,y,r){
    p.save();p.translate(x,y);p.scale(r,r)
    p.lineWidth=.073
    for(let i=0;i<4;i++){
      p.save();p.rotate(i*PI/2)
      p.beginPath()
      p.moveTo(.04,.33)
      p.bezierCurveTo(-.82,1.33,.76,1.36,.13,.21)
      brush(i&1?amber:red,black)
      p.restore()
    }
    dot(0,0,.384,white,black)
    dot(0,0,.147,sky,black)
    p.restore()
  }
  function bank(y){
    p.save();p.translate(0,y);p.beginPath();p.rect(0,.119,4,.762);p.clip()
  }
  // Worn half-discs, narrow dots and the two stepped paths beside them.
  border(white,red,white)
  bank(0)
  for(let j=-1;j<5;j++){
    const x=j+.5
    for(const [r,tone] of [[.408,red],[.338,white],[.25,red]])dot(x,.1,r,tone,black)
    for(let k=0;k<19;k++){
      const a=PI*k/18
      dot(x+.377*cos(a),.1+.377*sin(a),.017,black)
    }
    for(const s of [-1,1]){
      const path=[[.001,.57],[.146,.57],[.146,.517],[.281,.517],[.281,.44],[.4,.44],[.4,.374],[.487,.374],[.487,.83],[0,.83]]
      poly(path.map(([a,b])=>[x+s*a,b]),red)
      poly([[.048,.678],[.288,.678],[.288,.584],[.39,.584],[.39,.739],[.048,.739]].map(([a,b])=>[x+s*a,b]),white)
    }
  }
  p.restore()
  // Blue field, lozenges, small seed heads in the margins.
  p.save();p.translate(0,1);border(sky,black,white);p.restore()
  bank(1)
  for(let j=-1;j<=4;j++){
    const x=j+.5
    for(const [k,tone] of [[.967,black],[.883,white],[.676,red],[.411,amber]]){
      poly([[x-k*.497,.5],[x,.5-k*.401],[x+k*.497,.5],[x,.5+k*.401]],tone)
    }
    dot(x,.5,.086,black)
    dot(x,.5,.042,white)
    for(const y of [.232,.747]){
      dot(j,y,.093,white,black)
      dot(j,y,.034,black)
    }
  }
  p.restore()
  // Wing and folded plume. Individual vanes worn down to a spine.
  p.save();p.translate(0,2);border(red,white,black);p.restore()
  bank(2)
  for(let j=-1;j<5;j++){
    const x=j+.073
    for(let k=-1;k<4;k++){
      const x0=x+k*.25
      poly([[x0,.19],[x0+.231,.19],[x0+.058,.645],[x0-.065,.797],[x0-.099,.658]],k&1?sky:white)
      poly([[x0-.049,.691],[x0+.084,.318],[x0+.105,.281]],null)
      poly([[x0+.028,.192],[x0+.231,.192],[x0+.195,.291],[x0-.013,.291]],amber)
    }
    dot(x,.636,.231,white,black)
    dot(x,.636,.167,red,black)
    dot(x,.636,.078,black)
    dot(x,.636,.051,amber)
  }
  p.restore()
  // Flowers over a plaited stalk. Used on the covered workrooms.
  p.save();p.translate(0,3);border(white,red,black);p.restore()
  bank(3)
  for(let i=-1;i<5;i++){
    const x=i+.53
    p.beginPath()
    p.moveTo(x-.514,.744)
    p.bezierCurveTo(x-.15,.55,x-.07,.62,x+.526,.74)
    p.bezierCurveTo(x+.214,.933,x-.078,.721,x-.492,.845)
    p.closePath();brush(red,black)
    for(const s of [-1,1]){
      const a=(dx,dy)=>[x+dx*s,dy]
      p.beginPath()
      p.moveTo(x,.736)
      p.bezierCurveTo(...a(.189,.423),...a(.33,.745),...a(.449,.237))
      p.bezierCurveTo(...a(.536,.597),...a(.47,.72),x,.736)
      brush(sky,black)
      poly([a(.176,.638),a(.333,.588),a(.421,.47)],null)
      dot(x+s*.284,.265,.063,amber,black)
    }
    spring(x,.462,.293)
  }
  p.restore()
  return p.getImageData(0,0,size,size).data
}
export function frescos(){
  const bytes=bands()
  const {r}=colors(129139)
  // Multiscale periodic trowel ripples and older islands of whitewash.
  const field=n=>{
    const q=Float32Array.from({length:n*n},()=>r(-1,1))
    return (u,v)=>{
      const m=n-1
      let i=floor(u*n),j=floor(v*n),a=smooth(u*n-i),b=smooth(v*n-j)
      const x=i&m,X=(i+1)&m,y=(j&m)*n,Y=((j+1)&m)*n
      return ((1-a)*q[x+y]+a*q[X+y])*(1-b)+((1-a)*q[x+Y]+a*q[X+Y])*b
    }
  }
  const [brush,gap,etch,dent,flake,grit]=[8,32,64,128,256,512].map(field)
  return tile(size,(u,v,x,y)=>{
    const a=brush(u,v),b=gap(u,v),d=etch(u,v),e=flake(u,v),f=dent(u,v)
    const g=grit(u,v),j=r(-1,1)
    const h=brush(u*5,v*2)
    const X=x+round(d*1.97+h*2.41+.9*f+.78*g+j*.753)
    const Y=y+round(gap(1-u,v)*2.1+1.516*etch(1-u,v)+.8*e+j*.68)
    const k=4*((X+size)%size+(Y+size)%size*size)
    const chip=h*.21+a*.13+b*.247+d*.101+f*.226+e*.127+.099*g+j*.116
    const loss=smooth((chip-.258)*6.6)
    const powder=smooth((chip+.534)*.91)
    const pin=clamp((-.774-j-.21*f+.13*g)*3.6)
    const value=1.016+.086*a-.065*d+.071*g+j*.069-.241*pin
    const wash=clamp(.84*loss+powder*.334)
    const lime=[204,176,136]
    const rgb=lime.map((c,i)=>(bytes[k+i]*(1-wash)+c*wash)*value)
    const ht=.26*a+.131*b+.074*d+.019*f+.017*e+.011*g+.017*j-.169*loss-.089*pin
    return [...rgb,ht,.724+.056*g+.08*loss+.152*pin,1-.42*pin-.18*loss]
  },1.547)
}
