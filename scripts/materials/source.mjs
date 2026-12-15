// Source copies stay in game-local scratch. The build and browser have no
// dependency on the network, the Poly Haven API or image processing software.
import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
import {readFileSync,existsSync,mkdirSync,renameSync} from 'node:fs'
import {createHash} from 'node:crypto'
const dir='output/sculpt/quarry/'
mkdirSync(dir,{recursive:true})
const run=promisify(execFile)
async function request(url,path){
  if(!existsSync(path)){
    await run('curl',['-fsSL','--max-time','45','--retry','2','-H','User-Agent: FlightOfTheEagle-LocalArt/1.0',url,'-o',path+'.part'])
    renameSync(path+'.part',path)
  }
  return readFileSync(path)
}
const args=process.argv.slice(2),all=args.includes('--maps')
const ids=args.filter(a=>/^[a-z0-9_]+$/.test(a))
const names={Diffuse:'diff',arm:'arm',nor_gl:'nor_gl'}
async function fetchSet(id){
  const files=JSON.parse(await request('https://api.polyhaven.com/files/'+id,dir+id+'.json'))
  for(const mode of all?Object.keys(names):['Diffuse']){
    const meta=files[mode]?.['1k']?.jpg
    if(!meta||!meta.url.startsWith('https://dl.polyhaven.org/file/ph-assets/'))throw Error('Missing texture '+id+' '+mode)
    const file=id+'_'+names[mode]+'.jpg'
    const data=await request(meta.url,dir+file)
    if(createHash('md5').update(data).digest('hex')!==meta.md5)throw Error('Integrity check failed for '+file)
    console.log(file,createHash('sha256').update(data).digest('hex'))
  }
}
async function work(){
  while(ids.length)await fetchSet(ids.shift())
}
await Promise.all([work(),work(),work()])
