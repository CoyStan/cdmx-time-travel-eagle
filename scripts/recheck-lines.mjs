// Replay a subset of a recorded neighbourhood test by its original
// specifications. This is useful for diagnosis between complete runs.
import {field} from './flight-lines.mjs'
import {trial} from './check-neighbourhood.mjs'
import {lines,clean} from './compare-lines.mjs'
import {writeFileSync,appendFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
const [out,file,...names]=process.argv.slice(2)
const {run}=field()
mkdirSync(out,{recursive:true})
const target=join(out,'recheck.jsonl')
writeFileSync(target,'')
const baseline=lines(file)
for(const q of baseline){
  if((!names.length||names.includes(q.name))&&(!clean(q)||process.env.EVERY)){
    const {name,spec,fps}=q
    const value=trial(run,name,{...spec,fps:+process.env.RATE||fps})
    appendFileSync(target,JSON.stringify({...value,spec})+'\n')
    console.log(JSON.stringify(spec),value.hard,value.wing,value.contacts,value.end,value.tip)
  }
}
