// Recheck an archived single take independently of the encoder. A
// separate keyboard run with no renderer must reach every same state.
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {join} from 'node:path'

const [folder,keycheck,name,option]=process.argv.slice(2)
assert.ok(name&&keycheck&&folder,'Specify film folder, CHECK_KEYS folder and take')
const read=(dir,ext)=>readFileSync(join(dir,name+'.'+ext),'utf8')
const rows=(dir,ext)=>read(dir,ext).trim().split('\n').map(x=>JSON.parse(x))
const film=JSON.parse(read(folder,'json')),dry=JSON.parse(read(keycheck,'json'))
assert.ok(dry.completed)
let recovery
if(option==='--timescale'){
  // The original recording ended after the last frame was validated
  // and written but before the encoder's duration assertion passed.
  // Leave that sidecar and bitstream intact. Check the remux packet by
  // packet, including all timestamps, decode order, lengths and bytes.
  assert.ok(!film.completed&&!film.file&&!film.replay)
  const packets=ext=>{
    const path=join(folder,name+'.'+ext+'mp4')
    const result=spawnSync('ffprobe',['-v','error','-threads','1','-show_data_hash','sha256','-show_entries',
      'packet=pts,dts,duration,size,data_hash:stream=codec_type,time_base,duration,codec_name','-of','json',path],
    {stdio:['ignore','pipe','pipe'],encoding:'utf8',maxBuffer:16*1024*1024})
    assert.equal(result.status,0,result.stderr)
    const {streams,packets}=JSON.parse(result.stdout)
    assert.equal(streams.length,1)
    assert.equal(streams[0].codec_type,'video')
    assert.equal(streams[0].codec_name,'h264')
    assert.equal(packets.length,Math.round(film.seconds*film.fps))
    for(const p of packets)assert.match(p.data_hash,/^SHA256:[0-9a-f]{64}$/i)
    return {stream:streams[0],packets,sha256:createHash('sha256').update(readFileSync(path)).digest('hex')}
  }
  const original=packets('partial.'),fixed=packets('')
  assert.equal(original.stream.time_base,fixed.stream.time_base)
  assert.deepEqual(original.packets,fixed.packets)
  assert.ok(Math.abs(Number(original.stream.duration)-film.seconds)<.001)
  assert.ok(Math.abs(Number(fixed.stream.duration)-film.seconds)<.000002)
  film.file={sha256:fixed.sha256,frames:fixed.packets.length}
  recovery={original:original.sha256,duration:[original.stream.duration,fixed.stream.duration],
    identicalPackets:fixed.packets.length,deviceClose:'not reached after original container duration assertion'}
}else{
  assert.equal(option,undefined)
  assert.ok(film.completed)
  assert.deepEqual(film.device.errors,[])
}
assert.equal(film.trace,dry.trace)
assert.equal(film.report.sha256,dry.report.sha256)
assert.equal(film.report.sound,false)
assert.equal(film.report.retiredBuffers.length,0)
assert.deepEqual(film.keys,dry.keys)
assert.deepEqual(film.result,dry.result)
const trace=createHash('sha256')
function check(video,ext=''){
  const cut=rows(folder,ext+'jsonl'),keys=rows(keycheck,ext+'jsonl')
  assert.equal(cut.length,keys.length)
  assert.equal(cut.length,video.frames)
  const samples=new Set()
  let last=-Infinity,maxJump=0
  for(const [i,{image,...state}] of cut.entries()){
    assert.equal(state.frame,i+1)
    assert.ok(state.time>last)
    if(!ext){
      assert.ok(Math.abs(state.time-state.frame/film.fps)<1e-6)
      trace.update(JSON.stringify(state)+'\n')
    }
    last=state.time
    assert.deepEqual(state,keys[i])
    assert.match(image.sha256,/^[0-9a-f]{64}$/)
    samples.add(image.sha256)
    if(i>0)maxJump=Math.max(maxJump,Math.hypot(...state.camera.map((v,k)=>v-cut[i-1].camera[k])))
  }
  assert.equal(samples.size,cut.length)
  const path=join(folder,name+'.'+ext+'mp4')
  assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'),video.sha256)
  const probe=spawnSync('ffprobe',['-v','error','-threads','1','-show_streams','-show_frames','-show_entries',
    'stream=codec_type,avg_frame_rate,width,height:frame=best_effort_timestamp_time','-of','json',path],
    {stdio:['ignore','pipe','pipe'],encoding:'utf8',maxBuffer:16*1024*1024})
  assert.equal(probe.status,0,probe.stderr)
  const {streams,frames}=JSON.parse(probe.stdout)
  assert.equal(streams.length,1)
  const [stream]=streams
  assert.equal(stream.codec_type,'video')
  assert.equal(stream.width,film.width)
  assert.equal(stream.height,film.height)
  assert.equal(stream.avg_frame_rate,film.fps+'/1')
  assert.equal(frames.length,cut.length)
  for(const [i,f] of frames.entries())assert.ok(Math.abs(+f.best_effort_timestamp_time-i/film.fps)<.000002)
  return {path,frames:cut.length,unique:samples.size,seconds:cut.length/film.fps,maxJump,sha256:video.sha256}
}
const result={manual:check(film.file)}
if(film.plan.course){
  assert.deepEqual(film.course,dry.course)
  assert.equal(film.course.key,film.plan.course)
  const {key,passes,finish}=film.course
  if(finish)assert.deepEqual(passes.map(p=>p.time),finish.splits)
  result.course={key,passed:passes.length,finish}
}
if(film.replay)result.replay=check(film.replay.file,'replay.')
assert.equal(trace.digest('hex'),film.trace)
const {min,peak,bank,depth,score,distance,hits,touches,capsized,goods,wing,shards,scattered}=film.result
console.log(JSON.stringify({edition:film.report.sha256,trace:film.trace,audio:false,errors:film.device?.errors,recovery,
  ...result,min,peak,bank,depth,score,distance,hits,touches,capsized,goods,wing,shards,scattered,
  events:film.result.events.map(x=>[x.kind,Math.round(x.at*1000)/1000])},null,2))
