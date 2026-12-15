// North up, east right. Review actual level generation and travel lanes
// at a plan scale independent of the chase lens and the light.
import {course} from './flight-bench.mjs'
import {createCanvas} from '@napi-rs/canvas'
import {writeFileSync} from 'node:fs'
const [tag='ward',cx=0,cz=0,extent=780,pixels=1640]=process.argv.slice(2)
if(!/^[a-zA-Z0-9_-]+$/.test(tag))throw Error('Specify a simple file name')
const {city,life,scene}=course()
const c=createCanvas(+pixels,+pixels),p=c.getContext('2d')
const w=c.width,s=.5*w/extent
p.fillStyle='#265364';p.fillRect(0,0,w,w)
p.translate(w*.5+cz*s,w*.5-cx*s)
p.scale(s,s)
const box=(x,z,a,b,col)=>{p.fillStyle=col;p.fillRect(-z-.5*b,x-.5*a,b,a)}
const line=(x,z,u,v,col,width)=>{
  p.strokeStyle=col;p.lineWidth=width
  p.beginPath();p.moveTo(-z,x);p.lineTo(-v,u);p.stroke()
}
const dot=(x,z,r,col)=>{p.fillStyle=col;p.beginPath();p.arc(-z,x,r,0,2*Math.PI);p.fill()}
for(const [x,z,a,b,field]of city.islands)box(x,z,a,b,field?'#73966a':'#b59e7d')
for(const [x,z,u,v,d]of city.canals)line(x,z,u,v,'#93d1da',1.21)
for(const [x,z,u,v]of city.walks)line(x,z,u,v,'#f1dbaf',1.1)
for(const [x,z,a,b,height,reed]of city.houses)box(x,z,a,b,reed?'#736044':height>7.9?'#ffefd5':'#dcc8a7')
for(const [x,z]of city.markets)box(x,z,42,42,'#b45e37')
for(const [x,y,z]of city.towers)box(x,z,26,26,'#8e402d')
for(const t of city.civic||[])box(t.x,t.z,t.w,t.d,'#964c2d')
for(const [x,y,z,h,k]of city.trees)dot(x,z,h*(k%2?.17:.285),'#3a653c')
for(const b of city.bridges)box(b.x,b.z,b.rot?3:b.span,b.rot?b.span:3,'#fbb867')
for(const [x,z]of life.stalls)box(x,z,2.96,4.75,'#eed190')
for(const q of life.people)dot(q.x,q.z,.56,'#ac3025')
for(const [x,y,z,r,a,b]of chunks(city.occluders,8))if(y+r>10)box(x,z,2*a,2*b,'#f0e0c6')
function* chunks(arr,n){for(let j=0;j<arr.length;j+=n)yield arr.slice(j,j+n)}
p.strokeStyle='#c3e8d673';p.lineWidth=.85/s;p.beginPath();p.arc(0,0,835,0,Math.PI*2);p.stroke()
p.font=Math.round(12/s)+'px sans-serif'
p.textAlign='left';p.textBaseline='top'
const spacing=extent>350?100:extent>160?50:20
for(let k=-1000;k<=1000;k+=spacing){
  const width=(k===0?2.:1.)/s
  line(k,-1200,k,1200,'#1f2c433e',width)
  line(-1200,k,1200,k,'#1f2c433e',width)
  p.fillStyle='#fff'
  p.fillText(''+k,-k+3/s,+cx-extent+6/s)
  p.fillText(''+k,-cz-extent+6/s,k+3/s)
}
writeFileSync('output/playwright/v4/'+tag+'.jpg',c.toBuffer('image/jpeg',94))
const summary={people:life.people.length,boats:city.boats.length,objects:scene.total,rooms:city.houses.length,
  bridges:city.bridges.length,stalls:life.stalls.length,trees:city.trees.length,plots:city.islands.length}
console.log(summary)
writeFileSync('output/playwright/v4/'+tag+'.json',JSON.stringify({summary,parcels:city.islands,canals:city.canals,bridges:city.bridges}))
