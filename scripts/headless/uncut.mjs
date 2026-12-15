// One keyboard-controlled take of the packaged HTML. All frames, in
// order, at the stated wall-clock step. Only the WebGPU canvas is filmed.
// No browser, system profile, network, sound or HTML HUD capture.
import assert from 'node:assert/strict'
import {appendFileSync,existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {spawn,spawnSync} from 'node:child_process'
import {once} from 'node:events'
import {createHash} from 'node:crypto'
import {open} from './player.mjs'
import {software} from './dawn.mjs'
import {takes,schedule} from './takes.mjs'
const sha=b=>createHash('sha256').update(b).digest('hex')
const [out,name]=process.argv.slice(2)
const width=Number(process.env.WIDTH||1280),height=Number(process.env.HEIGHT||720)
const fps=Number(process.env.FPS||30)
const validated=process.env.CHECK_KEYS==='1'
assert.ok(software!==validated,'Use the isolated CPU renderer or CHECK_KEYS=1 for input validation')
assert.ok([24,25,30,48,50,60].includes(fps))
assert.ok(width>=640&&width%2===0&&height>=360&&height%2===0)
const plan=takes[name]
assert.ok(plan&&out,'Specify output directory and take')
const count=Math.round(plan.duration*fps)
const keys=schedule(plan,fps)
const filename=ext=>join(out,name+'.'+ext)
const json=(x)=>JSON.stringify(x,null,2)+'\n'
const round=x=>+x.toFixed(7)

function verify(path,count){
  const cmd=(bin,args)=>{
    const p=spawnSync(bin,args,{encoding:'utf8',stdio:['ignore','pipe','pipe']})
    assert.equal(p.status,0,p.stderr)
    return p.stdout
  }
  const {streams}=JSON.parse(cmd('ffprobe',['-v','error','-threads','1','-count_frames','-show_entries',
    'stream=codec_type,codec_name,width,height,avg_frame_rate,nb_read_frames,duration,pix_fmt,color_space','-of','json',path]))
  assert.equal(streams.length,1)
  const [video]=streams
  assert.equal(video.codec_type,'video')
  assert.equal(video.codec_name,'h264')
  assert.equal(video.width,width)
  assert.equal(video.height,height)
  assert.equal(+video.nb_read_frames,count)
  assert.equal(video.avg_frame_rate,fps+'/1')
  assert.ok(Math.abs(Number(video.duration)-count/fps)<.0001)
  cmd('ffmpeg',['-nostdin','-v','error','-xerror','-threads','1','-i',path,'-map','0:v','-an','-f','null','-'])
  return {video,decoded:true,sha256:sha(readFileSync(path))}
}

function encoder(game,suffix=''){
  const {device,context}=game.gpu
  const source=context.getCurrentTexture(),format=source.format
  assert.equal(source.width,width)
  assert.equal(source.height,height)
  assert.match(format,/^(bgra|rgba)8unorm$/)
  const stride=Math.ceil(width/64)*256
  const data=device.createBuffer({size:stride*height,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
  const codec=['-nostdin','-n','-v','error','-f','rawvideo','-pixel_format',format.slice(0,4),
    '-video_size',width+'x'+height,'-framerate',String(fps),'-i','pipe:0','-map','0:v','-an','-sn','-dn',
    '-filter_threads','1','-vf','scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p',
    '-c:v','libx264','-preset','slow','-threads','2','-crf','14','-colorspace','bt709',
    // Millisecond rounding in the default movie timebase loses fractional
    // frames at 30 Hz. Give every supported rate an integer frame duration.
    '-color_primaries','bt709','-color_trc','bt709','-movie_timescale',String(fps*1000),
    '-movflags','+faststart',filename(suffix+'partial.mp4')]
  const child=spawn('ffmpeg',codec,{stdio:['pipe','ignore','inherit']})
  let error
  child.stdin.on('error',e=>error=e)
  const done=once(child,'close')
  const seen=new Set(),rawDigest=createHash('sha256')
  async function write(){
    const copy=device.createCommandEncoder()
    const texture=context.getCurrentTexture()
    assert.equal(texture.width,width)
    assert.equal(texture.height,height)
    copy.copyTextureToBuffer({texture},{buffer:data,bytesPerRow:stride},[width,height])
    device.queue.submit([copy.finish()])
    await data.mapAsync(GPUMapMode.READ)
    const raw=Buffer.from(data.getMappedRange())
    const pixels=Buffer.allocUnsafe(width*height*4)
    for(let j=0;j<height;j++)raw.copy(pixels,j*width*4,j*stride,j*stride+width*4)
    data.unmap()
    let lo=255,hi=0,total=0
    for(let i=1;i<pixels.length;i+=4){
      const g=pixels[i]
      lo=Math.min(lo,g);hi=Math.max(hi,g);total+=g
    }
    assert.ok(hi-lo>12,'Empty image')
    rawDigest.update(pixels)
    const digest=sha(pixels)
    assert.ok(!seen.has(digest),'Identical frame')
    seen.add(digest)
    if(error)throw error
    if(!child.stdin.write(pixels))await once(child.stdin,'drain')
    return {sha256:digest,green:[lo,hi,round(total/(width*height))]}
  }
  async function finish(count){
    data.destroy()
    child.stdin.end()
    const [code]=await done
    if(error)throw error
    assert.equal(code,0)
    assert.equal(seen.size,count)
    const checked=verify(filename(suffix+'partial.mp4'),count)
    renameSync(filename(suffix+'partial.mp4'),filename(suffix+'mp4'))
    return {...checked,frames:seen.size,input:format,sourceSHA256:rawDigest.digest('hex')}
  }
  return {write,finish,abort:()=>child.stdin.end()}
}

async function run(){
  mkdirSync(out,{recursive:true})
  for(const ext of ['mp4','partial.mp4','json','jsonl','replay.mp4','replay.partial.mp4','replay.jsonl'])
    assert.ok(!existsSync(filename(ext)),filename(ext)+' exists')
  const start=Date.now()
  const page=await open({width,height,file:process.env.STANDALONE,buffer:true})
  const {s,game,document,press,down,up,draw,validate,report}=page
  const record={mode:software?'All WebGPU frames in one flight':'Standalone key validation only',
    seconds:count/fps,width,height,fps,name,plan,keys,report,boot:(Date.now()-start)/1000}
  const save=()=>writeFileSync(filename('json'),json(record))
  save()
  console.error('Ready',record.boot,report.sha256,report.adapter,report.size)
  game.lab.release()
  press('Tab')
  if(plan.course){
    const index=game.nav.trials.courses.findIndex(c=>c.key===plan.course)
    assert.ok(index>=0)
    if(index>=10)page.$('skill').click()
    const row=document.querySelector('[data-route="'+index+'"]')
    assert.ok(!row.hidden)
    row.click()
  }else document.querySelector('[data-start="'+plan.start+'"]').click()
  let cursor=0
  const held=new Set()
  function apply(i){
    while(cursor<keys.length&&keys[cursor][0]===i){
      const [,code,on]=keys[cursor++]
      if(on){held.add(code);down(code)}else{held.delete(code);up(code)}
    }
  }
  apply(0)
  press('KeyR')
  assert.equal(s.elapsed,0)
  assert.equal(game.replay.active,false)
  let video=software?encoder(game):null
  const before=game.info.frames
  const check=createHash('sha256')
  let t0=Date.now(),peak=0,min=1e5,bestDepth=0,bank=0
  try{
    for(let i=0;i<count;i++){
      apply(i)
      draw(1/fps)
      assert.ok(s.manual&&!game.replay.active&&!game.status.paused&&!game.status.guide)
      assert.ok(Math.abs(s.elapsed-(i+1)/fps)<.00001,'Time discontinuity at '+i)
      assert.equal(game.info.frames-before,i+1)
      const state={frame:i+1,time:round(s.elapsed),keys:[...held],p:s.p.array().map(round),
        v:[s.vx,s.vy,s.vz].map(round),speed:round(s.speed),camera:game.camera.position.array().map(round),
        bank:round(s.bank),tuck:round(s.tuck),depth:round(s.depth),skim:round(s.skim),hit:s.hitCount,
        touches:s.touches,spills:s.spills,capsizes:s.capsizes,goods:s.lostGoods,last:s.sequence}
      const jumping=s.leaps?.filter(e=>s.elapsed>=e.at&&s.elapsed<=e.at+e.flight)
      if(jumping?.length)state.jumps=jumping.map(e=>[e.id,e.i,round(s.elapsed-e.at)])
      const line=JSON.stringify(state)
      assert.ok(!line.includes('null'))
      check.update(line+'\n')
      if(video)state.image=await video.write()
      if(video||i%30===0)await validate()
      appendFileSync(filename('jsonl'),JSON.stringify(state)+'\n')
      peak=Math.max(peak,s.speed);min=Math.min(min,s.speed);bank=Math.max(bank,Math.abs(s.bank))
      bestDepth=Math.max(bestDepth,s.depth)
      if(!(i%15)||i===count-1)console.error(i+1,'/',count,round(s.elapsed),'s',round(s.speed),'m/s',
        state.p,'elapsed',Math.round((Date.now()-t0)/1000),'s')
    }
    assert.equal(cursor,keys.length)
    for(const key of held)up(key)
    record.trace=check.digest('hex')
    record.result={min,peak,bank,depth:bestDepth,score:s.line.best,distance:s.distance,hits:s.hitCount,
      touches:s.touches,capsized:s.capsizes,goods:s.lostGoods,events:s.moments,wing:s.wingHits,
      shards:s.shards,scattered:s.scattered}
    if(plan.course){
      const r=game.nav.trials.run
      record.course={key:r.course.key,passes:r.passes,finish:r.finish}
      save()
      assert.equal(r.finish?.medals,7)
    }
    save()
    if(video)record.file=await video.finish(count)
    save()
    if(process.env.AFTER==='X'){
      // A second continuous clip records the built-in replay, beginning
      // on the first X frame and ending when the progress bar fills.
      const first=game.info.frames
      press('KeyX')
      const replay=game.replay
      assert.ok(replay.active)
      const end=Number(page.$('seek').max)
      const take=record.replay={key:'X',event:replay.shot,from:replay.cursor,to:end}
      video=software?encoder(game,'replay.'):null
      let j=0,at=-Infinity
      while(at<end-1e-6){
        draw(1/fps)
        assert.ok(replay.active&&replay.cursor>at&&j<fps*21)
        assert.equal(game.info.frames-first,++j)
        at=replay.cursor
        const state={frame:j,time:round(at),p:replay.state.p.array().map(round),
          camera:game.camera.position.array().map(round)}
        if(video)state.image=await video.write()
        if(video||j%30===0)await validate()
        appendFileSync(filename('replay.jsonl'),JSON.stringify(state)+'\n')
        if(j%15===1)console.error('X',j,round(at),'s',round(end),'end')
      }
      take.frames=j
      press('KeyX')
      assert.ok(!game.replay.active)
      if(video)take.file=await video.finish(j)
    }
    record.device=await page.close()
    record.completed=true
    record.wallSeconds=(Date.now()-t0)/1000
    save()
    console.log(json({name,trace:record.trace,count,peak,min,bank,bestDepth,file:record.file}))
  }catch(e){video?.abort();throw e}
}
try{await run();process.exit(0)}
catch(e){console.error(e.stack?.slice(0,1800)||e);process.exit(1)}
