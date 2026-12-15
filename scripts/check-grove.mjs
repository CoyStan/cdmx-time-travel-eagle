// Compare a reported contact location with the moving high detail
// seam rings or leaf card centres, then measure the swept support on
// the reported side. This cannot detect individual gaps in a leaf mask.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'
import {bendHistory,nearBranch} from '../src/native/boughs.js'
import {windPoint,crownWind,crownStrength} from '../src/native/foliage.js'
const {field,flights}=await import(pathToFileURL(resolve(process.env.BASE||'.','scripts/flight-lines.mjs')))
const {pilot,run,eagle}=field(),w=pilot.world,fly=w.fly,flex=w.flex,rig=w.rig
const {hypot,min,max,abs}=Math
const last=rig.slice(),start={},end={},tip={},events=new Float32Array(24),prior={p:{}}
const r=x=>+x.toFixed(5)
function inspect(s,e,time){
  const [x,y,z]=eagle.palette.subarray(12,15),body={p:{x,y,z},speed:s.speed}
  const wood=e.kind==='branch',hit={}
  const result={kind:e.kind,at:r(e.at),side:e.side,point:[e.x,e.y,e.z].map(r),depth:r(e.depth),
    before:r(hypot(e.vx,e.vy,e.vz)),after:r(hypot(s.vx,s.vy,s.vz)),axis:10,gap:10,reported:10}
  if(e.index!==undefined)result.impact={...e}
  bendHistory(events,0,{elapsed:s.elapsed,moments:s.moments.filter(q=>q.at<e.at)},time)
  const p=s.p,off=e.side>0?rig.length/2:0,n=e.side?rig.length/2:3
  let best=100,nearest=100
  for(const o of w.list){
    if(!o.grove||o.grove.type!==e.species)continue
    const tree=o.grove,drive=crownWind(tree,time)
    for(const [index,piece] of tree.shape.points.entries()){
      if(piece.wood!==wood)continue
      if(e.index!==undefined&&(index!==e.index||tree.x!==e.treeX||tree.z!==e.treeZ))continue
      const strength=piece.strength??crownStrength[wood?0:2]
      if(e.probe!==undefined){
        const j=6*e.probe
        function sample(at,pose){
          const p={x:0,y:0,z:0},drive=crownWind(tree,at)
          for(let l=0;l<3;l++){
            const v=windPoint(tip,piece.strip[piece.pattern[j+l]],o,drive,at,pose,events,strength)
            const weight=piece.pattern[j+3+l]
            p.x+=weight*v.x;p.y+=weight*v.y;p.z+=weight*v.z
          }
          return p
        }
        const from=sample(time-prior.dt,prior),to=sample(time,body)
        result.axis=r(hypot(e.x-to.x,e.y-to.y,e.z-to.z))
        result.radius=0
        result.tree=[tree.x,tree.z].map(r)
        for(let k=off;k<off+n;k+=3){
          const x=start.x+(e.side?last[k]:0)-from.x,y=start.y+(e.side?last[k+1]:0)-from.y,z=start.z+(e.side?last[k+2]:0)-from.z
          const dx=p.x+(e.side?rig[k]:0)-to.x-x,dy=p.y+(e.side?rig[k+1]:0)-to.y-y,dz=p.z+(e.side?rig[k+2]:0)-to.z-z
          const t=max(0,min(1,-(x*dx+y*dy+z*dz)/max(1e-15,dx*dx+dy*dy+dz*dz)))
          const d=hypot(x+dx*t,y+dy*t,z+dz*t)
          if(d<result.gap){result.gap=r(d);result.index=(k-off)/3}
          if(!e.side||e.support===k/3)result.reported=r(d)
        }
        return result
      }
      const q=windPoint(end,piece.root,o,drive,time,body,events,strength)
      windPoint(tip,piece.tip,o,drive,time,body,events,strength)
      q.u=tip.x-q.x;q.v=tip.y-q.y;q.w=tip.z-q.z
      q.dd=max(1e-7,q.u*q.u+q.v*q.v+q.w*q.w)
      q.radius=piece.radius*(tree.w+tree.d)*.5+(wood?.011:.017)
      if(!nearBranch(q,e.x,e.y,e.z,0,0,0,.65,hit))continue
      const axis=hypot(e.x-hit.x,e.y-hit.y,e.z-hit.z)
      let reach=100,support=null
      for(let k=off;k<off+n;k+=3){
        const x=start.x+(e.side?last[k]:0),y=start.y+(e.side?last[k+1]:0),z=start.z+(e.side?last[k+2]:0)
        const dx=p.x+(e.side?rig[k]:0)-x,dy=p.y+(e.side?rig[k+1]:0)-y,dz=p.z+(e.side?rig[k+2]:0)-z
        if(!nearBranch(q,x,y,z,dx,dy,dz,1,hit))continue
        const d=(1-hit.depth)*(q.radius+1)-q.radius
        if(d<reach){reach=d;support=(k-off)/3}
      }
      if(reach<best){
        best=reach
        result.gap=r(reach);result.index=support
      }
      if(axis<nearest){
        nearest=axis
        result.axis=r(axis);result.radius=r(q.radius);result.reported=r(reach)
        result.tree=[tree.x,tree.z].map(r)
      }
    }
  }
  return result
}
const [out,...names]=process.argv.slice(2),logs=[]
const rates=(process.env.RATES||'30,60,120').split(',').map(Number)
for(const name of names.length?names:['street','tree','quay','market'])for(const fps of rates){
  const tests=[],at=3
  w.fly=(s,dt,input,wind)=>{
    Object.assign(start,s.p);last.set(rig)
    const [x,y,z]=eagle.palette.subarray(12,15)
    Object.assign(prior,{p:{x,y,z},speed:s.speed,dt})
    fly(s,dt,input,wind)
  }
  w.flex=(s,dt)=>{
    flex(s,dt)
    for(let i=s.moments.length-1;i>=0;i--){
      const e=s.moments[i]
      if(abs(s.elapsed-e.at)>1e-6)break
      if(e.kind==='leaves'||e.kind==='branch')tests.push(inspect(s,e,at+s.elapsed))
    }
  }
  const tr=run({...flights[name],at,fps,plunge:true})
  const log={name,fps,hits:tr.hits,wing:tr.wing,contacts:tr.contacts,end:r(tr.end),tests}
  logs.push(log)
  console.log(name,fps,log.end,tests.map(q=>[q.kind,q.at,q.side,q.axis,q.reported,q.depth].join('/')).join(' '))
}
writeFileSync(out,JSON.stringify(logs,null,2))
