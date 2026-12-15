import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {sunBank,weatherBase} from '../src/native/sun-bank.js'
import {sunlight} from '../src/native/surface-light.js'
const path=name=>new URL('../'+name,import.meta.url)
test('light follows one moving column in street, roof, smoke and lake coordinates',()=>{
  const directions={
    mexica:[[-.426,.169,-.86],[-.426,1.19,-.86]],
    venice:[[-.733,.409,.619],[-.713,1.013,.396],[.874,.192,-.58]],
    london:[[.938,.372,.231],[.793,1.134,.486],[-.822,.214,-.571]]
  }
  const columns=new Set()
  const close=(x,y)=>assert.ok(Math.abs(x-y)<.00025)
  for(const [city,dirs] of Object.entries(directions))for(const d of dirs){
    const f=new Float32Array(318).fill(-1)
    const ray=d.map(a=>a/Math.hypot(...d))
    sunBank(f,ray,city)
    assert.ok(f.subarray(0,304).every(x=>x===-1)&&f.subarray(312).every(x=>x===-1))
    assert.ok(f[304]>f[305]&&f[305]>f[306]&&f[306]>2)
    const column=(x,y,z,t)=>[x+f[308]+(weatherBase-y)*f[310]-4.271*t,z+f[309]+(weatherBase-y)*f[311]+.133*t]
    const index=column(0,0,0,0)
    for(const i of index){
      assert.ok(0<=i&&i<1728)
      close(i/4.5%1,.5)
    }
    columns.add(index.map(Math.round).join('/'))
    for(const t of [0,3,17,208])for(const h of [-2,.2,8,20,51,196,339]){
      const [x,y,z]=ray
      const hit=column(h*x/y+t*4.271,h,h*z/y-t*.133,t)
      close(hit[0],index[0]);close(hit[1],index[1])
    }
  }
  assert.equal(columns.size,8)
})
test('light setup rejects missing sun and city, accepts the game directions',()=>{
  const f=new Float32Array(312)
  assert.throws(()=>sunBank(f,[1,0,0],'mexica'))
  assert.throws(()=>sunBank(f,[0,1,0],'elsewhere'))
  for(const t of ['low','high','dawn'])sunBank(f,sunlight('?sun='+t),'mexica')
})
test('release weather is one detailed volume with both clear and dense regions',()=>{
  const rho=gunzipSync(readFileSync(path('public/art/convection.bin.gz')))
  assert.equal(rho.length,384*384*48)
  const bins=new Uint32Array(256)
  for(let i=0;i<rho.length;i++)bins[rho[i]]++
  assert.ok(bins[0]>.5*rho.length&&bins[0]<.96*rho.length)
  assert.ok(bins.filter(n=>n>0).length>240)
  assert.ok(bins.subarray(170).reduce((a,b)=>a+b,0)>5000)
})
