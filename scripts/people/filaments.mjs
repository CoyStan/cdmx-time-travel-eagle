// Author a set of translucent locks, some straight and compact with
// clipped ends, others splayed or with flyaway hairs. The atlas is tinted
// per lock. The ends are radial, so none exposes the edge of a rectangle.
import {createCanvas} from '@napi-rs/canvas'
import {random} from '../../src/native/math.js'
const {sin,cos,PI,min,max,pow,abs,sqrt,floor}=Math
const mix=(a,b,u)=>a+(b-a)*u
export function fibers(){
  const size=1536,w=size/4,h=size/3
  const canvas=createCanvas(size,size),ctx=canvas.getContext('2d')
  const r=random(77161),R=(a,b)=>mix(a,b,r())
  for(let slot=0;slot<12;slot++){
    ctx.save()
    const family=floor(slot/4)
    const sparse=family===2,part=slot%4
    const count=sparse?[54,19,74,9][part]:family===1?184:294
    const fan=[.63,.25,.78,.33][part]*(family===1?1.53:1.)
    const chop=family===0&&part>1
    ctx.translate(w*(slot%4),h*family)
    ctx.beginPath();ctx.rect(3,3,w-6,h-6);ctx.clip()
    const wave=R(0,6),shift=R(-.072,.058)
    for(let i=0;i<count;i++){
      const across=R(-1,1)
      const outer=abs(across)
      const group=across+.031*sin(8.91*across)+.021*cos(28*across)
      const start=R(.007,.236)+.065*outer
      const stop=R(chop?.871:.642,.994)-(chop?.089:.239)*pow(outer,3)
      const loose=i%13===2||sparse
      const end=group*(.251+.056*fan)+R(-.053,.053)*(loose?2.3:1)
      const w0=(sparse?.149:.317)+(.5-fan)*.056
      const base=group*w0*(loose?1.119:1.)
      const bend=R(-.048,.048)*(loose?1.94:.72)
      const ripple=.011*(loose?2.04:.766)
      const phase=wave+R(-.79,.92)+across*3.43
      let gray=R(123,206)+24*sin(group*34)-12*outer
      if(part===3&&i%11===2)gray=R(221,254)
      const weight=R(.731,1.84)*(family===0?1.428:sparse?.829:1.017)
      ctx.strokeStyle='rgba('+[floor(gray+4),floor(gray+1),floor(gray-1),R(.623,1)].join(',')+')'
      ctx.lineCap='round'
      let x=0,y=0
      for(let j=0;j<=18;j++){
        const t=j/18,f=sin(PI*t)
        const side=mix(base,end+shift,t)+f*(bend+ripple*sin(t*6.15+phase)+.035*sin(group*6.69+wave+t*3.61))
        const nextX=w*(.5+side*1.062)
        const nextY=h*mix(start,stop,t)
        if(j){
          ctx.lineWidth=weight*(.211+.823*pow(f,.416))
          ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(nextX,nextY);ctx.stroke()
        }
        x=nextX;y=nextY
      }
    }
    ctx.restore()
  }
  return {image:canvas}
}
export function coordinates(slot,s,t){
  return [((slot%4)+.007+.986*s)*.25,1.-(floor(slot/4)+.004+.992*t)/3]
}
