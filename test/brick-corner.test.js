import test from 'node:test'
import assert from 'node:assert/strict'
import {cover,intersect} from '../src/native/clearance.js'
const {sqrt,hypot,cos,sin,abs}=Math
const near=(a,b,eps=2e-8)=>assert(abs(a-b)<eps,a+' != '+b)
const wall=cover().block(0,0,0,2,3,2)
function ray(x,z,u,v,{y=1.69,dy=0,r=.389,at=1,o=wall}={}){
  const hit={at}
  return intersect(hit,o,x,y,z,u,dy,v,r,.219)?hit:null
}
test('the two real calle walls leave air where two square margins overlapped',()=>{
  const q=cover()
  const long=q.block(7.9101,1.027,43.4802,9.7909,14.2032,.161,-.4933)
  const stop=q.block(5.2034,1.027,38.6924,6.0605,14.2032,.161,-2.1163)
  for(const o of [long,stop]){
    assert.equal(ray(3.932726,41.911713,-.222,-.1182,{o}),null)
    assert.equal(ray(3.932726,41.911713,-.664,-.3546,{o}),null)
  }
})
test('real corner hit gives a radial normal and the first time of contact',()=>{
  const h=ray(2,2,-2,-2)
  near(h.at,(1-.389/Math.SQRT2)*.5)
  near(h.nx,Math.SQRT1_2);near(h.nz,Math.SQRT1_2);near(h.ny,0)
  assert(!h.interior)
  assert.equal(ray(2,2,-2,-2,{at:h.at-1e-7}),null)
  assert.equal(ray(2,2,-.71,-.71),null)
})
test('start inside the square but outside the disk, height and flat faces',()=>{
  const h=ray(1.31,-1.31,-.6,.6)
  near(h.at,(.31-.389/Math.SQRT2)/.6)
  assert(!h.interior)
  near(ray(-2,0,9,0).at,.611/9)
  assert.equal(ray(1.31,-1.31,.5,-.5),null)
  assert.equal(ray(1.31,-1.31,0,0,{y:5,dy:-4}),null)
  near(ray(1.2,-1.2,0,0,{y:5,dy:-4}).at,(5-3-.219)/4)
  assert.equal(ray(0,1.52,0,-3,{y:4.1}),null)
  assert(ray(-.1,.2,0,.1).interior)
})
// Independent reference. Two axial strips plus four full circles form
// the rounded rectangle. Compare against starts outside the original box.
function union(x,z,u,v,w,d,r){
  let first=Infinity
  for(const [a,b] of [[w+r,d],[w,d+r]]){
    const lo=Math.max(0,(-a*Math.sign(u)-x)/u,(-b*Math.sign(v)-z)/v)
    const hi=Math.min(1,(a*Math.sign(u)-x)/u,(b*Math.sign(v)-z)/v)
    if(lo<=hi)first=Math.min(first,lo)
  }
  const speed=hypot(u,v)
  for(const c of [-w,w])for(const j of [-d,d]){
    const s=((c-x)*u+(j-z)*v)/speed
    const miss=hypot(c-x-u*s/speed,j-z-v*s/speed)
    if(miss>r)continue
    const ds=sqrt(r*r-miss*miss)
    if(s+ds>=0&&s-ds<=speed)first=Math.min(first,Math.max(0,(s-ds)/speed))
  }
  return first
}
test('swept wall against an independent union of strips and circles',()=>{
  let seed=521
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32)
  for(let i=0;i<2304;i++){
    const w=rand()*4+.025,d=.036+rand()**4*3,r=.04+.44*rand(),a=rand()*6.28
    const x=(rand()-.5)*2*(w+1),z=(rand()-.5)*2*(d+1)
    const u=(rand()-.5)*11,v=(rand()-.5)*11
    const o=cover().block(0,0,0,w*2,4,d*2,a)
    const h=ray(cos(a)*x+sin(a)*z,cos(a)*z-sin(a)*x,cos(a)*u+sin(a)*v,cos(a)*v-sin(a)*u,{o,r})
    const want=union(x,z,u,v,w,d,r)
    if(!isFinite(want))assert.equal(h,null)
    else near(h?.at,want,1e-6)
  }
})
