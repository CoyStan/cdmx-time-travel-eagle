import assert from 'node:assert/strict'
import test from 'node:test'
import {deposits,retireFloorDust,cloudLimit,cloudRecords} from '../src/native/whiting.js'
const carve={kind:'scuff',id:17,at:4,x:3,y:2,z:0,fixed:true,surface:'wall',force:.53,side:1,nx:1,ny:0,nz:0,vx:0,vy:0,vz:20,closing:1}
const prior={...carve,id:16,at:3.925,z:-1.5}
const spring={...carve,id:18,force:.78,kick:true}
const direct={...carve,id:19,kind:'strike',grade:'hard',closing:16,vx:-16,vz:1,force:.86}
const window={kind:'shutter',at:4,id:1,x:3,y:2,z:0,side:1,room:'loft',u:.214,force:15.2,closing:-15.2,across:-8.613,up:-.067}
const sash={id:'loft',face:0,y:.43,front:{width:3,sill:.73,head:2.73}}
function clouds(moments,elapsed=4.087,rooms=[sash],slots=cloudLimit){
 const stop=Math.min(slots,cloudLimit)*24
 const a=new Float32Array(slots*24+25).fill(-17)
 const n=deposits(a.subarray(8,slots*24+14),{elapsed,moments},rooms)
 assert(n<=slots&&n<=cloudLimit)
 assert.equal(a[7],-17)
 assert.equal(a[stop+8],-17)
 assert.equal(a[n*24+8],-17)
 assert(a.every(Number.isFinite))
 return Array.from({length:n},(_,i)=>a.slice(i*24+8,(i+1)*24+8))
}
const total=a=>a.reduce((t,p)=>t+p[12],0)
test('carved dust follows a real score in space, with one common solid half-space',()=>{
 const line=clouds([prior,carve])
 assert(line.length>6&&line.some(p=>p[2]<-.56&&p[2]>-.94))
 assert(line.every(p=>p[0]>3&&p[8]===1&&p[9]===0&&p[10]===0&&Math.abs(p[11]+2.999)<.00001))
 assert(line.every(p=>Math.abs(Math.hypot(...p.slice(4,7))-1)<.00001&&p[7]>p[3]&&p[3]>0))
 assert.deepEqual(line,clouds([prior,carve]))
})
test('do not span a door, a vanished hand, a different surface or a kick',()=>{
 for(const a of [[{...prior,ahead:.22,tz:1,tx:0},{...carve,behind:.09}],
  [{...prior,at:3.7},carve],[prior,{kind:'push',at:3.97},carve],
  [{...prior,nx:-1},carve],[prior,{kind:'shutter',at:3.97},carve]]){
  const detached=[...clouds([a.at(-1)]),...clouds([a[0]])]
  assert.deepEqual(clouds(a),detached)
 }
})
test('hard, kick, skim, and wing responses have different spatial and temporal extent',()=>{
 const wing={...carve,kind:'wing',closing:.99}
 const [a,b,c,d]=[direct,spring,carve,wing].map(e=>clouds([e]))
 assert(a.length>b.length&&b.length>c.length&&c.length>d.length)
 assert(total(a)>total(c)&&total(c)>total(d))
 assert(clouds([wing],4.28).length===0&&clouds([direct],4.89).length>0)
 assert(clouds([direct],5.56).length===0)
})
test('support fades continuously and cannot precede contact',()=>{
 assert.equal(clouds([direct],3.98).length,0)
 assert.equal(clouds([direct],4).length,0)
 const a=clouds([direct],4.13),b=clouds([direct],4.131)
 assert.equal(a.length,b.length)
 a.forEach((p,i)=>{
  const q=b[i],step=Math.hypot(...q.slice(0,3).map((x,k)=>x-p[k]))
  assert(step>0&&step<.01&&q[3]>p[3]&&q[12]<p[12])
 })
})
test('glazed sashes emit sparse lead and frame dust, shutters and weak partitions shed more',()=>{
 const [glass,slat,wall]=['glazing','slats','partition'].map(screenStyle=>clouds([window],4.126,[{...sash,screenStyle}]))
 assert(glass.length>0&&glass.length<slat.length)
 assert(total(glass)<.052*total(slat)&&total(slat)<total(wall))
 assert(slat.every(p=>!p[8]&&!p[9]&&!p[10]&&p[11]===1))
 assert(slat.some(p=>p[2]<0)&&slat.some(p=>p[2]>0))
 assert(!clouds([window],4.12,[]).length)
 assert(!clouds([{...window,force:6}]).length)
})
test('reject water, moving hulls, future, degenerate and stale events',()=>{
 const events=[null,{kind:'wreck',at:4},{...carve,submerged:true},{...direct,fixed:false},
  {...carve,wet:true,y:.29},{...direct,nx:0},{...direct,vz:NaN},{...direct,at:5},{...window,at:2}]
 assert(!clouds(events).length)
 assert(!clouds([carve],NaN).length)
 assert(!deposits([],null))
})
test('newer events win under bounded storage without writing outside two-record pairs',()=>{
 const events=Array.from({length:48},(_,i)=>({...direct,at:4-.25*(1.-i/47),id:i}))
 assert.equal(cloudRecords,cloudLimit*2)
 const all=clouds(events,4.08,[],cloudLimit+5)
 assert.equal(all.length,cloudLimit)
 assert.deepEqual(clouds(events,4.08,[],3),all.slice(0,3))
 assert.deepEqual(clouds(events,4.08,[],0),[])
})
test('retiring floor puffs wraps without altering real flakes or the next particle',()=>{
 const a=new Float32Array(9*12).fill(.5)
 const at=i=>12*(1+i)
 const styles=[6,5,8,9,6,6,5]
 styles.forEach((kind,i)=>a[at(i)+11]=kind)
 retireFloorDust(a,12,7,5,6)
 assert.deepEqual(styles.map((_,i)=>a[at(i)+7]),[0,.5,.5,.5,.5,0,.5])
 retireFloorDust(a,12,7,5,6,true)
 assert.deepEqual(styles.map((_,i)=>a[at(i)+7]),[0,0,0,.5,.5,0,.5])
 assert([0,1,2,5].every(i=>a[at(i)+11]===0&&a[at(i)+8]===0))
 assert(a[at(6)+8]<.25&&a[at(3)+8]===.5&&a[7]===.5&&a[at(7)+7]===.5)
})
