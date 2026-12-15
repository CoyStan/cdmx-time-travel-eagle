import {createCanvas} from '@napi-rs/canvas'
import {random} from '../../src/native/math.js'
// Four independently finished lengths. Width repeats around the wrap.
// Hand drawn stepped frets, indigo diamonds, narrow bands and a restrained
// undyed weave. These are designs for this reconstruction.
export function brocade(){
  const width=1536,h=384
  const image=createCanvas(width,4*h),c=image.getContext('2d')
  const pale='#fff5dc',red='#9e3924',claret='#722a25',earth='#876041',pitch='#392a24',gold='#dca037',blue='#295566',aqua='#429086'
  const rng=random(61805)
  const bar=(y,d,tone)=>{c.fillStyle=tone;c.fillRect(0,y,width,d)}
  const shape=(points,tone,stroke=0)=>{
    c.beginPath();points.forEach(([x,y],k)=>k?c.lineTo(x,y):c.moveTo(x,y))
    c.closePath()
    if(stroke){c.strokeStyle=tone;c.lineWidth=stroke;c.stroke()}
    else{c.fillStyle=tone;c.fill()}
  }
  function steps(x,y,s,tone){
    const q=[[0,-5],[1,-5],[1,-3],[3,-3],[3,-1],[5,-1],[5,1],[3,1],[3,3],[1,3],[1,5],[-1,5],[-1,3],[-3,3],[-3,1],[-5,1],[-5,-1],[-3,-1],[-3,-3],[-1,-3],[-1,-5]]
    shape(q.map(([a,b])=>[x+a*s,y+b*s]),tone)
  }
  for(let k=0;k<4;k++){
    c.save();c.translate(0,h*k)
    c.beginPath();c.rect(0,0,width,h);c.clip()
    bar(0,h,['#f9f0df','#f2dfc3','#fff3df','#f6e5be'][k])
    if(k===3){
      for(let j=0;j<6;j++){
        for(let i=-1;i<17;i++){
          const x=i*96+(j%2)*48,y=31+j*64
          steps(x,y,3.4,claret)
          steps(x,y,2.45,j%2?gold:blue)
          shape([[x-6,y],[x,y-7],[x+6,y],[x,y+7]],pale)
        }
      }
    }
    for(let side=0;side<2;side++){
      c.save()
      if(side){c.translate(0,h);c.scale(1,-1)}
      if(k===0){
        for(const [y,d] of [[5,2],[10,4],[21,2]])bar(y,d,side?earth:'#b77644')
        for(let i=0;i<width;i+=32){
          bar(17,1,claret)
          c.fillStyle=red;c.fillRect(i+4,13,12,6)
        }
      }else if(k===1){
        bar(3,41,claret)
        for(const [y,tone] of [[3,gold],[9,pitch],[39,gold],[47,red],[53,earth]])bar(y,2,tone)
        for(let i=-1;i<=24;i++){
          c.save();c.translate(i*64,0)
          c.fillStyle=pale
          c.fillRect(3,14,6,20);c.fillRect(3,14,39,6)
          c.fillRect(36,14,6,20);c.fillRect(16,28,24,6)
          c.fillRect(16,22,6,7);c.fillRect(17,22,12,4)
          for(let j=0;j<3;j++)c.fillRect(45+6*j,29-j*7,6,5)
          c.restore()
        }
      }else if(k===2){
        bar(2,69,blue)
        for(const [y,tone] of [[6,aqua],[15,pale],[59,gold],[65,aqua],[76,blue],[84,red]])bar(y,3,tone)
        for(let x=0;x<=width;x+=64){
          shape([[x-32,39],[x,16],[x+32,39],[x,60]],pale,4)
          steps(x,38,2.7,gold);steps(x,38,1.6,claret)
        }
      }else{
        bar(2,37,red);bar(6,2,pale);bar(12,6,pitch);bar(20,10,gold);bar(28,3,blue);bar(32,3,aqua)
        for(let x=0;x<width;x+=24){c.fillStyle=pitch;c.fillRect(x,19,6,5);c.fillRect(x+12,24,6,5)}
      }
      c.restore()
    }
    c.restore()
  }
  const relief=createCanvas(1024,1024),r=relief.getContext('2d')
  const stamp=r.createImageData(1024,1024)
  const data=c.getImageData(0,0,width,width)
  const warp=Array.from({length:width},()=>rng()-.5)
  const {sin,cos,PI}=Math
  const f=2*PI/width
  const ground=data.data.slice()
  // Follow the weft on each pass of the shuttle. The turned thread
  // catches on the selvedge. Interrupted raised rows and small changes
  // in yarn thickness break up the perfectly straight drawn border.
  const bobbin=Array.from({length:width},()=>rng()-.5)
  const shift=Array.from({length:width},(_,i)=>{
    const u=f*i
    return 1.54*sin(6*u)+.919*cos(13*u+.37)+.378*sin(49*u)+.291*warp[i]
  })
  for(let j=0;j<width;j++){
    const t=j*f,s=(rng()-.5)*.086
    const pick=1.31*cos(14*t)+.678*sin(35*t)+.714*bobbin[j]
    const bottom=j-j%h
    for(let i=0;i<width;i++){
      const u=i*f,k=(i+j*width)*4
      const xx=i+width+pick+.67*cos(9*u+6*t)+.79*warp[i]
      const yy=Math.min(bottom+h-1.001,Math.max(bottom,j+shift[i]+1.334*cos(6*u+11*t)+.713*sin(17*u-9*t)))
      const x=Math.floor(xx),y=Math.floor(yy)
      const k0=(x%width+width*y)*4,k1=((x+1)%width+width*y)*4
      const dx=xx-x,dy=yy-y
      const shot=cos(u*371+sin(3*t)+.458*sin(14*t)+.33*warp[i])
      const yarn=sin(t*502+sin(67*u)+.311*cos(5*u+12*t))
      const angle=u*27+.67*sin(t*7)+.856*cos(u*11-9*t)
      const grain=.97+s*.587+.095*warp[i]+.047*shot+.084*(rng()-.5)+.057*yarn+.031*shot*yarn+.023*sin(angle)
      const slub=.031*(1.+cos(21*u+19*t))*sin(13*u+22*t)+.018*sin(37*u-14*t+.093*angle)
      const fleck=rng()<.011?.057+rng()*.44:.0
      for(let a=0;a<3;a++){
        const c0=ground[k0+a]*(1.-dx)+ground[k1+a]*dx
        const c1=ground[k0+a+width*4]*(1.-dx)+ground[k1+a+width*4]*dx
        const sample=(c0*(1.-dy)+c1*dy)
        const tone=grain+slub*(1.+a*.31)
        data.data[k+a]=sample*tone+fleck*(201.-sample)+.021*(187.-sample)
      }
    }
  }
  c.putImageData(data,0,0)
  for(let j=0;j<1024;j++){
    const t=j*2*PI/1024
    for(let i=0;i<1024;i++){
      const u=i*2*PI/1024,k=(i+j*1024)*4
      const wave=u*27+.67*sin(t*7)+.856*cos(u*11-9*t)
      const ox=sin(371*u+sin(3*t)+.458*sin(14*t))
      const oy=cos(t*502+sin(67*u)+.311*cos(5*u+12*t))
      const grain=sin(u*83+sin(18*t)+cos(u*9-t*22))
      const l=4*(Math.floor(1.5*i)+width*Math.floor(1.5*j))
      const turn=(data.data[l]-data.data[l+4])/255
      const cross=(data.data[l]-data.data[l+4*width])/255
      const face=.411*data.data[l]+.589*data.data[l+1]
      stamp.data.set([127+24*ox+15*sin(wave)+6*grain+61*turn,127-17*oy+9*cos(17*t+11*u)+52*cross,181+17*oy+7*grain+.106*face,228+17*cos(wave)-8*grain],k)
    }
  }
  r.putImageData(stamp,0,0)
  return {image,relief}
}
