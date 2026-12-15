import test from 'node:test'
import assert from 'node:assert/strict'
import {drape,drapePair,sections,strandPose,suspend,tension} from '../src/native/hanging.js'
import {dot} from '../src/native/pieces.js'
import {source} from '../src/native/scatter.js'

const {sin,cos,hypot}=Math
const close=(a,b,d=2e-7)=>assert.ok(Math.abs(a-b)<d,a+' vs '+b)
const place=(a,j,{x,y,z})=>[0,4,8].map(k=>dot(a,j+k,x,y,z)+a[j+k+3])
const distance=(a,b)=>hypot(...a.map((v,i)=>v-b[i]))
const world=(site,p)=>Object.values(source(site,p))
const stall=angle=>({x:-193.196,y:1.618,z:-208.99,c:cos(angle),s:sin(angle),w:1.072,h:.864,d:1.21})
function hanging(kind,x,w,y,length,z=-1.57){
  return {x,y:y-.5*length,z,w,h:length*.5,d:.03,kind,pivot:{x,y,z,length}}
}
function strike(site,u=-.2,v=1.22){
  const [x,y,z]=world(site,{x:u,y:v,z:-1.54})
  return {x,y,z,vx:16*site.s+5*site.c,vy:.341,vz:16*site.c-5*site.s,side:0,force:.97}
}
function hangingRow(site,g,e){
  return {at:1.2,base:source(site,g.pivot),pivot:g.pivot,items:[],until:3.88,swing:suspend(site,g,e)}
}

test('A struck length of cloth stays attached across the whole top and lifts its hem without stretching',()=>{
  const frames=new Float64Array(20*20)
  for(const angle of [0,-1.2,1.33,Math.PI,4.1]){
    const site=stall(angle),cloth=hanging('curtain',-.336,.332,2.193,1.646)
    const g=hangingRow(site,cloth,strike(site)),p=g.pivot
    const hem={...p,y:p.y-p.length}
    let lift=0,travel=0
    for(const t of [0,.017,.057,.096,.127,.18,.51,2.67,2.68,3.31]){
      drape(frames,0,site,g,g.at+t,0)
      for(const u of [-.31,0,.31])for(const v of [-.091,0,.046]){
        const knot={...p,x:p.x+u,z:p.z+v}
        close(distance(place(frames,0,knot),world(site,knot)),0)
      }
      let prior=world(site,p)
      for(let i=1;i<=sections;i++){
        const turn={...p,y:p.y-p.length*i/sections}
        const point=place(frames,40*i,turn)
        close(distance(point,place(frames,40*(i-1),turn)),0)
        close(distance(point,prior),site.h*p.length/sections)
        prior=point
      }
      const rest=world(site,hem)
      lift=Math.max(lift,prior[1]-rest[1])
      travel=Math.max(travel,distance(prior,rest))
      if(!t||t>=2.68)close(distance(prior,rest),0)
    }
    assert.ok(lift>.65&&travel>1.13)
  }
})

test('Interleaved previous and current cloth poses agree with direct sampling even after a rewind',()=>{
  const site=stall(1.31),cloth=hanging('curtain',-.02,.5,2.193,1.098)
  const g=hangingRow(site,cloth,strike(site))
  const frames=new Float64Array(21*20),one=frames.slice()
  function read(t){
    drapePair(frames,0,site,g,t,1/30,n=>{
      assert.equal(n,2*(sections+1))
      return {start:2}
    })
    for(const k of [0,1]){
      const j=k*20
      assert.equal(frames[j+12],2)
      assert.equal(frames[j+13],2+k)
      close(frames[j+14],g.pivot.y)
      close(frames[j+15],-sections/g.pivot.length)
      drape(one,2,site,g,t-k/30,k)
      for(let i=0;i<=sections;i++){
        const a=40+i*40+j
        assert.deepEqual(frames.slice(a,a+13),one.slice(a,a+13))
      }
    }
    return frames.slice()
  }
  const saved=read(1.38)
  read(3.1);read(.4)
  assert.deepEqual(read(1.38),saved)
  drapePair(frames,0,site,g,1.55,1/30,()=>null)
  assert.equal(frames[12]+frames[32],0)
})

test('Striking the cord or an individual cob sends a wave along a shared line and keeps every stem tied',()=>{
  const frames=new Float64Array(20*32)
  for(const strikeIndex of [0,2,4]){
    const site=stall(-.991)
    const rope=hanging('cord',-.87,1.01,2.09,.01)
    const shapes=[rope,...[-1.756,-1.37,-.573,-.252].map(x=>hanging('strand',x,.097,1.847,.349))]
    site.form={groups:shapes}
    const e=strike(site,shapes[strikeIndex].x,1.715)
    const groups=[]
    groups[strikeIndex]=hangingRow(site,shapes[strikeIndex],e)
    assert.equal(tension(site,groups,strikeIndex,e,1.2),31)
    let rise=0
    for(const dt of [0,.022,.088,.137,.296,1.37,2.81]){
      const t=1.2+dt
      drape(frames,0,site,groups[0],t,0)
      for(const [i,x] of [[0,rope.x-rope.w],[sections,rope.x+rope.w]]){
        const tie={...rope.pivot,x}
        close(distance(place(frames,i*40,tie),world(site,tie)),0)
      }
      for(let k=1;k<groups.length;k++){
        const g=groups[k],p=g.pivot
        const u=(p.x-rope.x+rope.w)/(2*rope.w)*sections
        const i=Math.floor(u)
        const a=place(frames,40*i,p),b=place(frames,40*(i+1),p)
        const knot=a.map((v,j)=>v+(u-i)*(b[j]-v))
        strandPose(frames,400,site,g,t)
        close(distance(place(frames,400,p),knot),0)
        const tip=place(frames,400,{...p,y:p.y-p.length})
        close(distance(knot,tip),site.h*p.length)
        if(k!==strikeIndex)rise=Math.max(rise,distance(knot,world(site,p)))
        assert.equal(g.items.length,0)
      }
    }
    assert.ok(rise>.043)
  }
})
