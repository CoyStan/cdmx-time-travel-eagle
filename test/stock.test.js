import test from 'node:test'
import assert from 'node:assert/strict'
import {clearEncounters} from '../src/native/encounters.js'
import {resetAirframe} from '../src/native/soaring.js'
import {stockField} from '../src/native/stock.js'
import {affectGoods,drawDamage} from '../src/native/breakage.js'
import {wareSweep} from '../src/native/ware-contact.js'
import {cover} from '../src/native/clearance.js'
import {source,posePiece} from '../src/native/scatter.js'
import {V3,Camera} from '../src/native/math.js'
import {sideStride} from '../src/native/feathers.js'
import {recording} from '../src/native/recording.js'
import {ruffle,windLoad} from '../src/native/market-breeze.js'
import {gustAim} from '../src/native/gust-view.js'
import {shedPetals} from '../src/native/debris.js'
import {resetLine} from '../src/native/lines.js'

const {sin,cos,abs,hypot}=Math
const close=(a,b,err=1e-6)=>assert.ok(abs(a-b)<err,a+' vs '+b)
function shelf(angle=0,ground=true){
  const p=[],faces=[],parts=[]
  const group={x:0,y:.45,z:0,w:.308,h:.45,d:.112,kind:'clay',parts}
  for(const [kind,x,y,z,w,h] of [
    ['clay',-.154,.2,0,.154,.2],['clay',.154,.2,0,.154,.2],
    ['flower',-.15,.811,0,.109,.088],['flower',.18,.755,0,.096,.085]
  ]){
    const id=parts.length,start=faces.length,k=p.length/3,d=.075
    for(const dz of [-d,d])for(const dy of [-h,h])for(const dx of [-w,w])p.push(x+dx,y+dy,z+dz)
    for(const [a,b,c,f] of [[0,1,2,3],[4,5,6,7],[0,1,4,5],[2,3,6,7],[0,2,4,6],[1,3,5,7]])
      faces.push(k+a,k+b,k+c,k+b,k+f,k+c)
    parts.push({kind,group:0,id,x,y,z,w,h,d,start,end:faces.length})
  }
  const form={p:new Float32Array(p),faces:new Uint16Array(faces),parts,groups:[group],layers:3}
  const stock=stockField({stock:{vase:form}})
  const site=stock.add('vase',9858,17,2,-14,angle,1.1,.911,.86,1)
  const s={speed:18,yaw:angle,glide:0,elapsed:1.25,p:new V3(),instinct:true}
  resetAirframe(s)
  clearEncounters(s)
  s.manual=true
  const walls=cover(),solids=[]
  if(ground)walls.block(site.x,0,site.z,35,1.62,35)
  walls.query(solids,17,2,-14,10)
  function hit(id,closing,side=0,speed=18){
    const p=parts[id],{px,py,pz}=source(site,p)
    const v=Math.sqrt(speed*speed-closing*closing)
    s.vx=cos(angle)*v-sin(angle)*closing;s.vy=0;s.vz=-sin(angle)*v-cos(angle)*closing
    return affectGoods(s,{site,index:0,group,piece:id,side,material:p.kind,probe:side?7:1,triangle:p.start,
      x:px,y:py,z:pz,nx:sin(angle),ny:0,nz:cos(angle),vx:s.vx,vy:0,vz:s.vz,closing},solids)
  }
  return {s,site,stock,group,solids,hit,get damaged(){return s.damage.get(site.id)}}
}

function breeze(angle=0,herbs=false){
  const q=shelf(angle),{s,site}=q
  const light=site.form.light=site.form.parts.slice(2)
  for(const p of light){
    if(herbs)p.kind='herb'
    else{
      p.bloom={x:p.x,y:p.y+p.h,z:p.z,hue:.381}
      p.root={x:p.x,y:p.y-p.h,z:p.z}
    }
  }
  resetLine(s)
  s.commandAt=1.048;s.vx=-18*sin(angle);s.vz=-18*cos(angle)
  const {px:x,py:y,pz:z}=source(site,light[0].bloom??light[0])
  const jet={x,y:y+.43,z,load:.894,stamp:2,dx:0,dz:0,u:cos(angle),v:-sin(angle),side:-1}
  q.blow=(patch={},solids=q.solids)=>ruffle(s,{...jet,...patch},[{site}],solids)
  return Object.assign(q,{jet})
}

test('The glance follows a real impulse and lands on the same pieces after a reverse seek',()=>{
  const frame={}
  for(const herbs of [false,true])for(const angle of [.43,-1.82])for(const score of [false,true]){
    const {s,blow}=breeze(angle,herbs)
    if(!score)s.line.broken=s.elapsed
    blow()
    const e=s.lastGoods
    assert.equal(e,s.moments[0])
    assert.equal(e.kind,herbs?'herbs':'petals')
    assert.equal(s.line.total>0,score)
    const sample=age=>({...gustAim(e,frame,{elapsed:e.at+age,damage:s.damage})})
    const start=sample(-.19)
    assert.deepEqual(start,{x:e.x,y:e.y+.068,z:e.z})
    const flight=sample(.27),end=sample(1.47)
    assert.ok(flight.y>e.y+.11)
    assert.ok(hypot(flight.x-e.x,flight.z-e.z)>.135)
    assert.ok(end.y<flight.y)
    assert.deepEqual(sample(.27),flight)
    assert.deepEqual(sample(-.19),start)
    assert.deepEqual(sample(1.47),end)
    clearEncounters(s)
    assert.equal(s.lastGoods,null)
  }
})

test('pressure bends only the stems, frees petals and leaves a later clay strike intact',()=>{
  for(const angle of [0,.49,-1.193,2.91]){
    const q=breeze(angle)
    const {s,site,blow}=q
    const initial=[s.speed,s.vx,s.vy,s.vz,s.bankRate,s.checkLeft,s.checkRight]
    blow()
    const e=s.moments[0],g=q.damaged.groups[0]
    assert.ok(e.kind==='petals'&&e.heads.length===2&&e.count===s.shedPetals)
    assert.equal(s.scattered+s.shards+s.broken+s.hitCount,0)
    assert.deepEqual([s.speed,s.vx,s.vy,s.vz,s.bankRate,s.checkLeft,s.checkRight],initial)
    assert.ok(g.gust&&s.line.counts.petals===1&&g.items.length===0)
    const drops=new Float32Array(12*18),again=drops.slice()
    assert.equal(shedPetals(drops,0,18,15,e,17),s.shedPetals)
    shedPetals(again,0,18,15,e,17)
    assert.deepEqual(drops,again)
    assert.ok(drops.every(Number.isFinite))
    for(let j=0;j<s.shedPetals;j++){
      const k=(15+j)%18*12
      assert.ok(drops[k+3]>=17&&drops[k+5]>0&&drops[k+11]===10)
    }
    blow()
    assert.equal(s.moments.length,1)
    const v=new Float64Array(20*8)
    const stem=site.form.parts[2],root=source(site,stem.root),tip=source(site,stem.bloom)
    const pose=t=>{
      s.elapsed=t
      drawDamage(s,site,1/60,()=>({values:v,start:0}),()=>{})
      return [...v]
    }
    const before=pose(e.at+.003)
    assert.equal(before[92],0)
    const time=g.stems[2].at+.058,mid=pose(time)
    assert.equal(mid[12],0)
    assert.equal(mid[92],1)
    const world=(k,p)=>mid[k]*p.x+mid[k+1]*p.y+mid[k+2]*p.z+mid[k+3]
    close(world(80,stem.root),root.px)
    close(world(84,stem.root),root.py)
    close(world(88,stem.root),root.pz)
    assert.ok(hypot(world(80,stem.bloom)-tip.px,world(88,stem.bloom)-tip.pz)>.026)
    pose(e.at+.825)
    assert.deepEqual(pose(time),mid)
    const knock=q.hit(0,15)
    assert.equal(knock.kind,'shatter')
    assert.equal(s.shards,2)
    assert.equal(s.scattered,2)
  }
})

test('a low requested stroke lifts loose greens, while height, a canopy and an automatic stroke protect them',()=>{
  const q=breeze(-.72,true),{s,jet,site,blow}=q
  const pt=source(site,site.form.light[0])
  assert.ok(windLoad(pt,jet,[])>.87)
  const awning=cover().block(jet.x,jet.y-.245,jet.z,2,.065,2,0,'shade')
  s.commandAt=-1
  blow()
  assert.equal(s.moments.length,0)
  s.rowing=true
  blow({},[awning])
  blow({y:jet.y+2.56})
  blow({load:.071})
  blow({x:jet.x-1.73})
  assert.equal(s.moments.length,0)
  blow()
  const e=s.moments[0]
  assert.equal(e.kind,'herbs')
  assert.equal(s.scattered,2)
  assert.ok(!s.broken&&!s.shards)
  const lifted=q.damaged.groups[0].items
  for(const i of [2,3]){
    const a=lifted[i]
    assert.ok(a.start>s.elapsed&&a.arcs[0].vy>1&&a.end.time>.14)
  }
  s.elapsed+=.267
  q.hit(0,16)
  assert.equal(s.scattered,2)
  assert.equal(s.shards,2)
  assert.equal(q.damaged.groups[0].items[2],lifted[2])
})

test('Closing speed and probe distinguish a brush, a rattle and an actual fracture',()=>{
  for(const angle of [0,.61,-1.117,2.66]){
    const q=shelf(angle),{s,hit}=q
    assert.equal(hit(0,.15,0,.75),undefined)
    assert.equal(s.damage.size,0)
    const scrape=hit(0,1.071,-1)
    assert.equal(scrape.kind,'rattle')
    assert.equal(q.damaged.empty,0)
    assert.equal(s.shards+s.broken+s.scattered,0)
    assert.ok(s.checkLeft>0&&s.checkRight===0&&s.brushSide===-1&&s.bankRate<0)
    assert.equal(hit(0,1.072,-1),undefined)
    const early=q.damaged
    s.elapsed+=.19
    const knock=hit(1,16)
    assert.equal(knock.kind,'shatter')
    assert.equal(early.groups[0].gone,false)
    assert.equal(early.groups[0].items.length,0)
    assert.equal(q.damaged.empty,1)
    assert.equal(s.shards,2)
    assert.equal(s.scattered,2)
    assert.equal(s.broken,1)
    assert.ok(knock.energy>scrape.energy*15)
    close(knock.energy+.5*(s.vx*s.vx+s.vy*s.vy+s.vz*s.vz),.5*18*18)
    close(s.brakingWork,knock.energy+scrape.energy)
    s.elapsed+=3
    assert.equal(hit(0,11),undefined)
    assert.equal(s.shards,2)
    clearEncounters(s)
    assert.equal(s.damage.size+s.shards+s.broken+s.scattered,0)
    assert.equal(s.lastGoods,null)
  }
})
test('A flower twitches the wrist but carries off much less momentum than a gourd',()=>{
  const bloom=shelf(),gourd=shelf()
  gourd.site.form.parts[2].kind='gourd'
  const a=bloom.hit(2,16,1),b=gourd.hit(2,16,1)
  assert.equal(a.kind,'pluck')
  assert.equal(b.kind,'pluck')
  assert.equal(a.count,b.count)
  assert.ok(a.mass*50<b.mass)
  assert.ok(a.energy*37<b.energy)
  assert.ok(bloom.s.checkRight>.092&&bloom.s.checkLeft===0)
  assert.ok(bloom.s.bankRate>0&&gourd.s.bankRate>bloom.s.bankRate)
})
test('Taking a flower from the neck of a vase leaves a hittable ceramic surface behind',()=>{
  const a=shelf(),{s,hit}=a
  const bloom=hit(2,15)
  const early=a.damaged
  assert.equal(bloom.kind,'pluck')
  assert.equal(s.shards,0)
  assert.equal(s.scattered,1)
  assert.equal(early.mask,1)
  assert.equal(early.empty,0)
  const first=early.groups[0].items[2]
  s.elapsed+=1/120
  assert.equal(hit(2,13),undefined)
  const broken=hit(0,13)
  assert.equal(broken.kind,'shatter')
  assert.equal(broken.count,3)
  assert.equal(s.shards,2)
  assert.equal(s.scattered,2)
  assert.equal(a.damaged.groups[0].items[2],first)
  assert.deepEqual(early.groups,a.damaged.recent[0].groups)
  assert.equal(early.groups[0].items.filter(Boolean).length,1)
  const v=new Float32Array(1200)
  let mask=0,base=0
  const mark=(site,m,b)=>{mask=m;base=b}
  drawDamage(s,{x:3,y:2,z:1},1/60,()=>({values:v,start:7}),mark)
  assert.equal(mask,1);assert.equal(base,7)
  for(let i=7;i<15;i++)assert.equal(v[20*i+12],1)
  drawDamage(s,{x:100,y:2,z:1},1/60,()=>assert.fail('distant poses'),mark)
  assert.equal(mask,1);assert.equal(base,0)
  drawDamage(s,{x:17,y:2,z:1},1/60,()=>null,mark)
  assert.equal(mask,1);assert.equal(base,0)
})

test('Fragments tumble, bounce, rest on actual corners and rewind deterministically. Water swallows clay',()=>{
  for(const dry of [true,false])for(const angle of [-1.717,.59,3.131]){
    const q=shelf(angle,dry)
    q.hit(0,17)
    const {form}=q.site
    for(const shard of q.damaged.groups[0].items){
      const {end,arcs,part}=shard
      assert.equal(shard.water,!dry)
      assert.ok(end.time>.1&&end.time<3)
      if(dry&&shard.clay)assert.ok(arcs.length>1)
      function pose(t){
        const a=new Float64Array(20)
        posePiece(a,0,q.site,shard,t+shard.start)
        return a
      }
      const before=pose(.132)
      const final=pose(end.time+13)
      assert.deepEqual(pose(.132),before)
      if(!dry){assert.equal(final[12],-1);continue}
      assert.equal(final[12],1)
      let low=Infinity
      for(let j=part.start;j<part.end;j++){
        const k=form.faces[j]*3,p=form.p
        low=Math.min(low,final[4]*p[k]+final[5]*p[k+1]+final[6]*p[k+2]+final[7])
      }
      close(low,1.62)
      for(const b of [...arcs.slice(1),end]){
        const left=pose(b.time-.000001),right=pose(b.time+.000001)
        for(let k=0;k<12;k++)close(left[k],right[k],.00011)
      }
    }
  }
})

test('A single tip at swept speed can strip the petals. The breast clears the air between and above them',()=>{
  const sample=(angle,height,wing,side)=>{
    const {s,site,stock}=shelf(angle),sweep=wareSweep(stock)
    const rig=new Float64Array(2*sideStride).fill(0)
    s.slope=0
    const position=z=>{
      const {px,py,pz}=source(site,{x:wing?1.06:-.14,y:height,z})
      s.p.set(px,py,pz)
      if(wing){
        const j=side<0?sideStride-3:sideStride*2-3
        rig[j]=-1.21*site.w*site.c
        rig[j+2]=1.21*site.w*site.s
      }
    }
    position(.81)
    sweep.gather(s,1/24);sweep.begin(s,rig,.016)
    position(-.75)
    const hits=[]
    sweep.finish(s,rig,(_,e)=>hits.push(e))
    return hits
  }
  for(const a of [-2.3,-.43,0,1.4,Math.PI]){
    assert.ok(!sample(a,1.43,false).length)
    assert.ok(!sample(a,.593,true,1).length)
    for(const side of [-1,1]){
      const [touch]=sample(a,.812,true,side)
      assert.equal(touch.material,'flower');assert.equal(touch.side,side)
      assert.equal(touch.probe,side<0?23:44)
      close(touch.nx,sin(a));close(touch.nz,cos(a))
      close(touch.closing,.86*1.56/.016)
    }
    const [bump]=sample(a,.17,false)
    assert.equal(bump.material,'clay')
    assert.equal(bump.probe,0)
    close(hypot(bump.nx,bump.ny,bump.nz),1)
  }
})

test('Replay shows the exact order of two impacts within one display frame and restores a stopped walker',()=>{
  const q=shelf(),{s,hit}=q
  const camera=new Camera(),v=()=>new V3()
  const bird={root:{position:v(),rotation:v(),visible:true},talons:[v(),v()],palette:new Float32Array(32)}
  const p={id:0,drawX:5,drawZ:5,y:1.61,stoppage:.327,audience:.81}
  const tape=recording(bird,camera,{boats:[],near:[p],people:[p],population:1})
  s.elapsed=1;tape.capture(s,3)
  s.elapsed=1.20;tape.capture(s,3.2)
  s.elapsed=1.208;hit(2,14)
  s.elapsed=1.216;hit(0,16)
  s.elapsed=1.226;tape.capture(s,3.226)
  s.elapsed=1.72;tape.capture(s,3.72)
  const take=tape.open(s,3.72)
  const snap=t=>{
    take.read(t)
    const person=take.s.replay.actors[0]
    close(person.stoppage,.327)
    const entry=take.s.damage.get(q.site.id)
    return [take.s.moments.length,entry?.groups[0]?.items.filter(Boolean).length||0,entry?.empty||0]
  }
  for(let i=0;i<3;i++){
    assert.deepEqual(snap(1.237),[2,4,1])
    assert.deepEqual(snap(1.205),[0,0,0])
    assert.deepEqual(snap(1.211),[1,1,0])
    assert.deepEqual(snap(1.218),[2,4,1])
  }
  take.close()
  close(s.elapsed,1.72)
  assert.equal(s.shards,2)
})
