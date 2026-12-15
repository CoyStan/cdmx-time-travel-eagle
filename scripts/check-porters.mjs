// A one-second nudge, the high pass and a sustained dive on the same street.
// Use the live flight rig, street traffic and clock at each display rate.
import assert from 'node:assert/strict'
import {field} from './flight-lines.mjs'
import {launches} from '../src/native/courses.js'

const rates=(process.env.RATES||'24,30,45,50,60,75,90,120,144,165,240').split(',').map(Number)
const {run,s}=field()
let total=0
for(const fps of rates)for(const key of ['bowls','rolls','market']){
  const maize=key==='market',clay=key==='bowls'
  for(const release of maize?[1.5]:[0,.65,.82,4]){
    const hit=Number(release>0)
    const tr=run({start:launches[key],fps,duration:maize?1.5:4,plunge:true,
      input:t=>({stoop:true,vertical:t<release?-1:0})})
    const record={key,fps,release,end:tr.end,low:tr.low,blocked:tr.blocked,contacts:tr.contacts,wing:tr.wing,hits:tr.hits,
      lost:s.dropped,shards:s.packShards,groups:[...s.parcels.values()].map(q=>[q.actor,q.mask,q.count]),
      events:tr.events.map(e=>[e.kind,e.load,e.actor,e.dropped,e.at,e.wing,e.carry])}
    console.log(JSON.stringify(record))
    assert.equal(s.falling.size,0)
    assert.equal(s.packShards,clay?6*hit:0)
    assert.equal(s.dropped,maize?16:hit)
    assert.equal(s.parcels.size,maize?2:hit)
    const event=tr.events.find(e=>e.carry)
    if(maize){
      assert.equal(event.actor,391)
      assert.equal(event.carry,'maize')
      assert.equal(event.dropped,11)
      assert.ok(event.load&&!event.wing)
      assert.equal(s.parcels.get(391).mask,2047)
      assert.equal(s.parcels.get(390).count,5)
    }else{
      assert.equal(tr.contacts,hit)
      assert.equal(tr.wing,hit)
      assert.equal(tr.hits,Number(!clay&&release===4))
      assert.equal(tr.blocked,0)
      assert.ok(tr.end>(release===4?15:20))
      if(hit){
        assert.equal(event.kind,'stumble')
        assert.ok(event.load&&event.wing)
        assert.equal(event.carry,clay?'pottery':'cloth')
        assert.equal(event.dropped,1)
        assert.equal(s.parcels.get(event.actor).mask,clay?8:4)
        if(clay){
          const land=tr.events.find(e=>e.kind==='bowl')
          assert.ok(land.at-event.at>.34&&land.at-event.at<.73)
          assert.equal(land.shards,6)
        }
      }
    }
    total++
  }
}
console.error(total+' passes, '+rates.length+' display rates')
