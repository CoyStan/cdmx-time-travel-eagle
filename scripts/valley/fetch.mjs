// Public AWS Open Data, Terrain Tiles / Terrarium. Offline generation only.
// King-sized coverage for the peaks; cache every source for subsequent bakes.
import {mkdirSync,existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
import {createHash} from 'node:crypto'
import {PNG} from 'pngjs'

const cache='output/sculpt/relief'
mkdirSync(cache,{recursive:true})
const run=promisify(execFile)
const inventory=[]
for(let y=906;y<=915;y++)for(let x=455;x<=464;x++){
  const name='11-'+x+'-'+y+'.png'
  const url='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/11/'+x+'/'+y+'.png'
  inventory.push({name,url})
}
let next=0,total=0
async function worker(){
  while(next<inventory.length){
    const row=inventory[next++],file=cache+'/'+row.name
    if(!existsSync(file)){
      await run('curl',['--retry','3','--max-time','30','-fsSL',row.url,'-o',file+'.part'])
      renameSync(file+'.part',file)
    }
    const buf=readFileSync(file)
    const {width,height}=PNG.sync.read(buf)
    if(width!==256||height!==256)throw Error('Invalid terrain tile '+file)
    row.sha256=createHash('sha256').update(buf).digest('hex')
    total+=buf.length
    if(next%20===0)console.log('Checked',row.name)
  }
}
await Promise.all(Array.from({length:5},worker))
const manifest='scripts/valley/tiles.sha256'
const lines=inventory.map(r=>r.sha256+'  '+r.name).join('\n')+'\n'
if(existsSync(manifest)&&lines!==readFileSync(manifest,'utf8'))throw Error('A terrain tile changed. Review the source before updating the manifest.')
if(!existsSync(manifest))writeFileSync(manifest,lines)
console.log(inventory.length,'tiles',total,'bytes')
