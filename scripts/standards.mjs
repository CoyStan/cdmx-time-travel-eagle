import {course} from './flight-bench.mjs'
import {standard} from '../src/native/obstacles.js'
import {flight} from '../src/flight.js'
import {raptor} from '../src/native/raptor.js'
import {Camera} from '../src/native/math.js'
import fs from 'node:fs'
const {sin,cos,abs,hypot}=Math
const limit=(x,max)=>Math.min(max,Math.max(0,x))
const {pack,city,ground}=course()
const samples=pack.temple.filter(([,m])=>m).map(([,m,p])=>standard(m,p))
// Compare a moving point to the pole, cap, crossbar and the displaced
// fabric. Iterate on local cloth coordinates using the vertex equations.
function probe(o,a,b,c,time,pad){
  const dx=a-o.x,dz=c-o.z,k=o.size
  if(abs(dx)>5||abs(dz)>5||b<o.base-pad||b>o.top+pad)return
  const x=o.c*dx-o.s*dz,z=o.c*dz+o.s*dx
  if(hypot(x,z)<.135*k+pad)return 'pole'
  if(abs(x)<1.12*k+pad&&hypot(z,b-o.y+.04*k)<.07*k+pad)return 'bar'
  if(b<o.y-5.74*k-pad||b>o.y+pad)return
  const height=(o.y-b)/(5.74*k)
  let u=x/(1.78*k),t=height
  for(let j=0;j<5;j++){
    const p=time*3.2-t*4+o.phase+u*1.4
    u=limit(x/(1.78*k)-t*(.49+.29*cos(.7*p))+.5,1)-.5
    t=limit(height+t*t*(.08+.073*cos(p+.74)),1)
  }
  const p=time*3.2-t*4+o.phase+u*1.4
  const xx=(u+t*(.49+.29*cos(.7*p)))*1.78*k
  const yy=o.y+(-t+t*t*(.08+.073*cos(p+.74)))*5.74*k
  const zz=.12+t*(.26+.22*sin(p)+.094*sin(2.2*p)+.061*cos(u*24+t*4+o.phase))*4*k
  if(hypot(xx-x,yy-b,zz-z)<pad+.072)return 'cloth'
}
function run(id,start,duration,ctrl){
  const camera=new Camera(),bird=raptor(pack.models.wings)
  const pilot=flight(city,ground,camera,bird),s=pilot.state
  pilot.reset(...start)
  const inputs={steer:0,vertical:0,soar:false,stoop:false,brake:false,look:0,tilt:0}
  const dt=1/120
  const findings=new Set()
  let deflection=0,maxTilt=0,rate=0
  for(let k=0;k<38;k++)pilot.update(dt,0,inputs,false,0)
  const old=camera.getWorldDirection()
  for(let k=0;k<duration*120;k++){
    const time=k*dt
    ctrl?.(time,inputs,pilot)
    pilot.update(dt,time,inputs,true,0)
    const p=s.p,e=camera.position
    const dir=camera.getWorldDirection()
    rate=Math.max(rate,dir.distanceTo(old)*120);old.copy(dir)
    deflection=Math.max(deflection,abs(s.slip||0))
    maxTilt=Math.max(maxTilt,abs(s.glide))
    for(const flag of samples){
      if(abs(p.x-flag.x)>10||abs(p.z-flag.z)>10||p.y<flag.base-5||p.y>flag.top+6)continue
      for(const [name,v,radius] of [['body',p,.304],['eye',e,.23]]){
        const hit=probe(flag,v.x,v.y,v.z,time,radius)
        if(hit)findings.add(name+'-'+hit)
      }
      if(abs(p.x-flag.x)>6||abs(p.z-flag.z)>6)continue
      for(const side of [-1,1])for(let j=0;j<=9;j++){
        const m=bird.palette,ix=(side<0?1:26)+Math.min(17,j*2),i=ix*16
        const u=(.115+j*.133)*side
        for(const z of [-.083,.093]){
          const x=m[i]*u+m[i+8]*z+m[i+12]
          const y=m[i+1]*u+m[i+9]*z+m[i+13]
          const a=m[i+2]*u+m[i+10]*z+m[i+14]
          const hit=probe(flag,x,y,a,time,.116)
          if(hit)findings.add('wing-'+hit)
        }
      }
    }
  }
  return {id,hit:[...findings],deflection,maxTilt,rate}
}
const tests=[]
for(const col of [-1,1]){
  for(const height of [3.74,7.32,10.3,12.98,15.2]){
    for(const side of [-3,-1.6,0,1.6,3]){
      tests.push(run([col,height,side].join('/'),[col*15.6+side,height,102,0,26],2.81))
    }
  }
}
tests.push(run('offline',[1.41,3.67,89,0,33],3.26,(t,i)=>{
  i.steer=t<.612?0:t<1.132?-1:t<1.33?0:t<1.712?1:0
  i.soar=t>.88&&t<2.14
}))
const name=process.argv[2]||'post'
const hits=tests.filter(t=>t.hit.length)
console.log(tests.length,'runs,',hits.length,'collisions',Math.max(...tests.map(t=>t.rate)),'max angular rate',Math.max(...tests.map(t=>t.deflection)))
console.log(hits.map(t=>t.id+' '+t.hit.join(',')).slice(0,15))
fs.writeFileSync('output/playwright/v4/bench/'+name+'-cloth.json',JSON.stringify(tests,null,2))
