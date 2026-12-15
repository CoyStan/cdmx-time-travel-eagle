// Full-population route regressions. All measurements come from the same
// moving pilot and city as the native player. No browser or playback.
import assert from 'node:assert/strict'
import {field,flights} from './flight-lines.mjs'

const expected={
  canal:{moves:['vault','vault','skim','span'],min:20},
  vault:{moves:['vault','vault','skim'],min:20,perfect:true},
  crew:{touches:1,moves:['overboard','splash','clamber','span'],min:15},
  turn:{moves:['vault','vault','skim'],min:18},
  street:{moves:['leaves','branch'],min:19},
  // The low departure then rises clear of both trees. See the independent
  // full-surface separation test in headless/market-grove.mjs.
  market:{touches:3,wing:1,moves:['sit','sit','stumble','wing'],clearCrown:true,min:15},
  tree:{moves:['leaves','branch','cloth','thread','vault'],min:19},
  quay:{moves:['thread','graze','thread'],min:18}
}
const {run,pilot,camera}=field()
const rates=(process.env.RATES||'30,60,120').split(',').map(Number)
const labels=process.argv.length>2?process.argv.slice(2):Object.keys(expected)
let failures=0
for(const name of labels)for(const fps of rates){
  let previous,peak=0,at,extent=0
  const trial=run({...flights[name],plunge:true,fps,after(s){
    camera.update()
    const r=pilot.world.rig,m=camera.matrix
    for(let i=0;i<r.length;i+=3){
      const x=s.p.x+r[i],y=s.p.y+r[i+1],z=s.p.z+r[i+2]
      const w=m[3]*x+m[7]*y+m[11]*z+m[15]
      const u=m[0]*x+m[4]*y+m[8]*z+m[12]
      const v=m[1]*x+m[5]*y+m[9]*z+m[13]
      extent=Math.max(extent,w>0?Math.max(Math.abs(u/w),Math.abs(v/w)):Infinity)
      if(!previous)continue
      const speed=Math.hypot(r[i]-previous[i],r[i+1]-previous[i+1],r[i+2]-previous[i+2])*fps
      if(speed>peak){peak=speed;at=s.elapsed}
    }
    previous??=new Float32Array(r.length)
    previous.set(r)
  }})
  const rule=expected[name]
  try{
    assert.equal(trial.hits,0,'hard impact')
    assert.equal(trial.wing,rule.wing||0,'wing contact')
    assert.equal(trial.contacts,rule.touches||0,'actor contact')
    if(rule.clearCrown)assert.ok(!trial.events.some(e=>e.kind==='branch'||e.kind==='leaves'),'false tree contact')
    for(const e of trial.events){
      if(e.kind==='leaves')assert.ok(e.probe!==undefined&&e.closing>0,'leaf outside occupied pattern')
    }
    assert.ok(trial.end>rule.min,'exit speed')
    assert.ok(extent<1,'wing outside frame')
    assert.ok(peak<21,'check hand travel at '+at.toFixed(3)+' s')
    if(rule.perfect)assert.ok(trial.events.some(e=>e.precise),'timed vault')
    let j=0
    for(const e of trial.events)if(e.kind===rule.moves[j])j++
    assert.equal(j,rule.moves.length,'expected '+rule.moves[j]+' in '+trial.events.map(e=>e.kind).join(', '))
  }catch(err){
    console.error(name,fps,err.message)
    failures++
  }
  console.log(name,fps,trial.end.toFixed(2)+' m/s',trial.best,'pt','edge',extent.toFixed(3),'peak hand',peak.toFixed(2)+' m/s at '+at.toFixed(3)+' s')
}
if(failures)process.exitCode=1
