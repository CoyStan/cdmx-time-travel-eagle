// Offline file-only remux or down-encode. No device output. Every source
// frame is read from our silent AVC capture of live keyboard control.
import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync,existsSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'

const [dir,...selected]=process.argv.slice(2)
const manifest=JSON.parse(readFileSync(join(dir,'film.json')))
const tags=selected.length?selected:manifest.shots.map(q=>q.name)
const paths=[],out=join(dir,'Flight.mp4')
let total=0
assert.equal(existsSync(out),false,'Use a new private film directory')
for(const name of tags){
  assert.match(name,/^[a-z0-9]+$/)
  const q=manifest.shots.find(q=>q.name===name)
  const bytes=readFileSync(join(dir,q.name+'.h264'))
  assert.equal(bytes.length,q.bytes)
  assert.equal(q.hard,0)
  paths.push(bytes);total+=q.frames
}
const raw=Buffer.concat(paths)
const duration=total/60
const maxrate=Math.min(13500,Math.floor(26.1*8000/duration))
const copy=raw.length<28.8e6
const encode=copy?['-c:v','copy']:['-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-preset','medium','-crf','16',
  '-maxrate',maxrate+'k','-bufsize',Math.floor(maxrate*1.3)+'k','-g','120']
execFileSync('ffmpeg',['-nostdin','-n','-hide_banner','-loglevel','error','-fflags','+genpts','-r','60','-threads','2',
  '-f','h264','-i','pipe:0','-map','0:v:0','-an','-sn','-dn',...encode,'-movflags','+faststart','-video_track_timescale','60000',out],
  {input:raw,stdio:['pipe','ignore','pipe']})
const media=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type,codec_name,width,height,nb_frames,pix_fmt,r_frame_rate,duration:format=size',
  '-of','json',out],{encoding:'utf8',stdio:['ignore','pipe','pipe']}))
assert.deepEqual(media.streams.map(s=>s.codec_type),['video'])
const video=media.streams[0]
assert.equal(video.codec_name,'h264')
assert.equal(+video.nb_frames,total)
assert.equal(video.r_frame_rate,'60/1')
assert.ok(Math.abs(+video.duration-duration)<.002)
assert.ok(statSync(out).size<30e6)
console.log(JSON.stringify(media))
writeFileSync(join(dir,'media.json'),JSON.stringify({tags,total,duration,copy,maxrate,media},null,2))
