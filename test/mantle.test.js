import test from 'node:test'
import assert from 'node:assert/strict'
import {cutSurfaces} from '../src/native/nape-cut.js'
import {surf,STRIDE} from '../src/native/materials.js'

test('the nape picks up warm colour within the skin while eyes, bill and vertex bindings stay exact',()=>{
 const rows=[
   [surf.down,.02,.1,-.23],
   [surf.down,.01,-.07,-.21],
   [surf.down,.046,.071,-.362],
   [surf.horn,0,.08,-.35],
   [surf.cornea,.063,.042,-.33],
   [surf.down,.05,.09,-.21]
 ]
 const v=new Uint8Array(new ArrayBuffer(64+STRIDE*rows.length),64)
 const view=new DataView(v.buffer,v.byteOffset,v.byteLength)
 v.fill(73)
 for(const [i,[m,x,y,z]] of rows.entries()){
   const k=i*STRIDE
   for(const [j,u] of [x,y,z,0,.35,.636].entries())view.setFloat32(k+4*j,u,true)
   v.set([36,25,18,m],k+24)
 }
 const raw=v.slice()
 cutSurfaces({models:{head:{v:0,nv:rows.length-1},shop:{v:rows.length-1,nv:1}}},v)
 assert.ok(v[24]>60&&v[25]>38&&v[26]<35)
 assert.ok(v[STRIDE+24]<v[24]*.72&&v[2*STRIDE+24]<v[24]*.8)
 for(let k=0;k<v.length;k++)if(k>=3*STRIDE||k%STRIDE<24||k%STRIDE>26)assert.equal(v[k],raw[k])
})
