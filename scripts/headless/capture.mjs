// Replay the keys collected by routes.mjs against the embedded game.
// The renderer sees either every frame or just selected windows after
// temporal history resets. Skipped draws never skip a pilot/life step.
import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {PNG} from 'pngjs'
import {open} from './player.mjs'
import {takes} from './takes.mjs'
import {software} from './dawn.mjs'
import {inspect,prepare} from './visibility.mjs'

export async function save(page,path){
  if(!software)return null
  const {device,context}=page.game.gpu
  const source=context.getCurrentTexture()
  const {width,height,format}=source
  assert.match(format,/^(bgra|rgba)8unorm$/)
  const bytesPerRow=Math.ceil(width/64)*256
  const buffer=device.createBuffer({size:bytesPerRow*height,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
  const encoder=device.createCommandEncoder()
  encoder.copyTextureToBuffer({texture:source},{buffer,bytesPerRow},[width,height])
  device.queue.submit([encoder.finish()])
  await buffer.mapAsync(GPUMapMode.READ)
  const raw=new Uint8Array(buffer.getMappedRange())
  const png=new PNG({width,height})
  const b=format==='bgra8unorm'?2:0
  let lo=255,hi=0,sum=0
  for(let y=0,i=0;y<height;y++)for(let x=0,j=y*bytesPerRow;x<width;x++,j+=4){
    const g=raw[j+1]
    lo=Math.min(lo,g);hi=Math.max(hi,g);sum+=g
    png.data[i++]=raw[j+b]
    png.data[i++]=g
    png.data[i++]=raw[j+2-b]
    png.data[i++]=255
  }
  buffer.unmap()
  buffer.destroy()
  await page.validate()
  writeFileSync(path,PNG.sync.write(png))
  assert.ok(hi-lo>12,'flat readback')
  return {width,height,format,range:[lo,hi],meanGreen:sum/(width*height)}
}

async function main(){
  assert.ok(software||process.env.DRY==='1','Pixel capture requires the local software adapter')
  const [out,records,...wanted]=process.argv.slice(2)
  mkdirSync(out,{recursive:true})
  const file=process.env.STANDALONE,width=+(process.env.WIDTH||960),height=+(process.env.HEIGHT||540)
  const warmup=+(process.env.WARMUP??2)
  const start=Date.now()
  const page=await open({width,height,file,buffer:true,observe:inspect})
  const {game,s,press,down,up,document,draw,validate,report}=page
  const log={report,warmup,pixels:software,bootSeconds:(Date.now()-start)/1000,runs:[]}
  log.probes=await prepare()
  assert.equal(log.probes.N,51)
  const dump=()=>writeFileSync(join(out,'display.json'),JSON.stringify(log,null,2))
  console.error('Boot',log.bootSeconds,report.adapter,report.size)
  const view=game.view,render=view.render.bind(view)
  let painting=true
  view.render=(...args)=>{if(painting)render(...args)}
  const ids={canal:0,vault:0,crew:0,capsize:0,turn:0,market:1,street:1,quay:4,tree:5,potters:6,drapes:6,blooms:7,bowls:8,rolls:9,breach:0,plunge:0,duck:0,rebound:0}
  ids.petals=7;ids.herbs=9
  const held=new Set()
  game.lab.release()
  for(const request of wanted.length?wanted:['opening']){
    if(request==='opening'){
      const png=await save(page,join(out,'opening.png'))
      log.runs.push({name:'opening',png})
      dump()
      continue
    }
    const [name,...marks]=request.split(',')
    const frames=new Set()
    for(const mark of marks){
      const [from,to=from,stride=1]=mark.split('-').map(Number)
      assert.ok(from>0&&to>=from&&stride>0)
      for(let i=from;i<=to;i+=stride)frames.add(i)
    }
    const last=Math.max(...frames)
    assert.ok(last>0&&/^(course|free)-[a-z]+$/.test(name))
    const record=JSON.parse(readFileSync(join(records,name+'.json'),'utf8'))
    assert.ok(last<=record.run.frames)
    for(const k of held)up(k)
    held.clear()
    press('Tab')
    const key=name.split('-')[1]
    const where=name.startsWith('free-')?'start="'+(ids[key]??takes[key]?.start)+'"':'route="'+game.nav.trials.courses.findIndex(c=>c.key===key)+'"'
    const button=document.querySelector('[data-'+where+']')
    assert.ok(button,'Unknown capture route '+name)
    button.click()
    const run={name,frames:[],skipped:0,rendered:0,maxDrift:0}
    log.runs.push(run)
    let at=0
    function keys(t){
      while(at<record.keys.length&&record.keys[at][0]<=t+.00001){
        const [,code,on]=record.keys[at++]
        if(on){held.add(code);down(code)}
        else{held.delete(code);up(code)}
      }
    }
    keys(0)
    press('KeyR')
    assert.equal(s.elapsed,0)
    painting=false
    const display=new Set()
    for(const f of frames)for(let i=0;i<=warmup;i++)display.add(f-i)
    for(let i=1;i<=last;i++){
      keys(s.elapsed)
      if(display.has(i)&&!painting)view.resetHistory()
      painting=display.has(i)
      const before=Date.now()
      draw(1/60)
      const expected=record.timeline[i-1]
      const drift=Math.max(...[s.elapsed,...s.p.array(),s.speed].map((v,k)=>Math.abs(expected[k]-v)))
      run.maxDrift=Math.max(drift,run.maxDrift)
      assert.ok(drift<.0001,name+' frame '+i+' drift '+drift)
      if(!painting){run.skipped++;continue}
      run.rendered++
      await validate()
      const seconds=(Date.now()-before)/1000
      console.error(name,i,seconds,'CPU seconds')
      if(!frames.has(i))continue
      const visibility=await page.window.visibilityAt(i)
      const path=software?name+'-'+String(i).padStart(4,'0')+'.png':null
      const png=await save(page,path&&join(out,path))
      run.frames.push({path,i,seconds,png,visibility:software?visibility:null,t:s.elapsed,xyz:s.p.array(),speed:s.speed,bank:s.bank,
        tuck:s.tuck,skim:s.skim,wingDip:s.wingDip,brush:s.brush,events:s.moments.map(e=>[e.kind,e.at])})
      dump()
    }
  }
  await page.close()
  dump()
  console.log(JSON.stringify(log,null,2))
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().then(()=>process.exit(0),e=>{console.error(e.stack?.slice(0,3000)||e);process.exit(1)})
