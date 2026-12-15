// Measure the completed compounds using the same seeds and order as the
// playable city. Two listeners exist only in this offline, one-shot compiler.
// No layout, collider, art index or random draw changes in the game.
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
export async function households(){
  const plans=[]
  const plots=pathToFileURL(resolve('src/native/patios.js')).href
  const hooks=registerHooks({load(url,context,next){
    const part=next(url,context)
    if(url!==plots)return part
    let source=String(part.source)
    const cut=(a,b)=>{
      assert.equal(source.split(a).length,2,a)
      source=source.replace(a,b)
    }
    cut('    const wing=(u,v,b,l,dir,large=false,street=false)=>{',
      '    const notes={x,z,angle,W,D,elite,pale,frontage,straw,paint:style.paint,band:style.band,rooms:[],walls:[],gate:null}\n'+
      '    const wing=(u,v,b,l,dir,large=false,street=false)=>{\n      notes.rooms.push({u,v,b,l,dir})')
    cut('    const panel=(u,v,b,l,tall)=>{',
      '    const panel=(u,v,b,l,tall)=>{\n      notes.walls.push({u,v,b,l,tall})')
    cut('      for(const s of [-1,1]){\n        const l=W/2-s*gate-space/2',
      '      notes.gate=[gate,space]\n      for(const s of [-1,1]){\n        const l=W/2-s*gate-space/2')
    cut('    if(chance(.31))tree(cx+', '    globalThis.__patioMeasure({...notes,left,rightWidth,rear,frontDepth,center,length,width,cx,cz})\n    if(chance(.31))tree(cx+')
    return {...part,source}
  }})
  globalThis.__patioMeasure=p=>plans.push(p)
  try {
    const {course}=await import('../flight-bench.mjs')
    const world=course({cast:true})
    assert(plans.length>200)
    return {...world,plans}
  } finally {
    hooks.deregister()
    delete globalThis.__patioMeasure
  }
}
