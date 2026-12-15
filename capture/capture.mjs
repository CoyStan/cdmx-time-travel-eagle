import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { route } from './flight.mjs'
export default async function capture(rec, opts = {}) {
  const { g, read, validate } = rec
  const { outDir = 'frames', fps = 120, from = 0.825, seconds = 34, base = 'CDMX' } = opts
  const n = seconds * fps
  const w = 1920,
    h = 1080
  fs.mkdirSync(outDir, { recursive: true })
  const file = (tail) => path.join(outDir, base + tail)
  const t0 = Date.now()
  const create = await route(rec, fps, from)
  const stream = g.gpu.context.getCurrentTexture()
  const fmt = stream.format.slice(0, 4)
  assert.equal(stream.width, w)
  assert.equal(stream.height, h)
  assert(['bgra', 'rgba'].includes(fmt))
  const video = file('.part.mp4')
  const args = [
    '-nostdin',
    '-y',
    '-v',
    'error',
    '-f',
    'rawvideo',
    '-pixel_format',
    fmt,
    '-video_size',
    w + 'x' + h,
    '-framerate',
    String(fps),
    '-i',
    'pipe:0',
    '-map',
    '0:v:0',
    '-an',
    '-sn',
    '-dn',
    '-filter_threads',
    '2',
    '-vf',
    'scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '13',
    '-threads',
    '6',
    '-profile:v',
    'high',
    '-level:v',
    '5.2',
    '-pix_fmt',
    'yuv420p',
    '-g',
    String(2 * fps),
    '-colorspace',
    'bt709',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
    '-movie_timescale',
    '120000',
    '-video_track_timescale',
    '120000',
    '-metadata',
    'title=Tenochtitlan · CDMX',
    '-movflags',
    '+faststart',
    video,
  ]
  const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'inherit'] })
  const done = once(ff, 'close')
  const digest = new Set()
  let failure
  ff.stdin.on('error', (e) => (failure = e))
  const trace = fs.createWriteStream(file('-frames.ndjson'))
  try {
    const warm = Math.round(0.7 * fps)
    for (let i = -warm; i < 0; i++) {
      create.tick(from + i / fps)
      if (i % 6 === 0) await g.gpu.device.queue.onSubmittedWorkDone()
    }
    await validate()
    for (let i = 0; i < n; i++) {
      const t = from + i / fps
      const frame = create.tick(t)
      const rgb = await read()
      const hash = createHash('sha256').update(rgb).digest('hex')
      if (digest.has(hash)) throw Error('Repeated image at frame ' + i)
      digest.add(hash)
      trace.write(JSON.stringify({ i, t, ...frame, hash }) + '\n')
      if (failure) throw failure
      if (!ff.stdin.write(rgb)) await once(ff.stdin, 'drain')
      if (i % 120 === 0 || i === n - 1) {
        await validate()
        const elapsed = (Date.now() - t0) / 1000
        console.log(
          'render',
          i + 1,
          'of',
          n,
          'elapsed',
          elapsed.toFixed(1),
          's',
          ((i + 1) / elapsed).toFixed(1),
          'fps',
          JSON.stringify(frame.pos.map((c) => +c.toFixed(2))),
        )
      }
    }
    ff.stdin.end()
    const [code] = await done
    assert.equal(code, 0)
    assert.equal(digest.size, n)
    await validate()
    fs.renameSync(video, file('.mp4'))
    fs.writeFileSync(
      file('-info.json'),
      JSON.stringify(
        {
          game: rec.report.sha256,
          backend: rec.report.backend,
          materials: rec.report.adapter.materials,
          sun: 'low',
          quality: g.view.controls.quality,
          width: w,
          height: h,
          frames: n,
          rawUnique: digest.size,
          fps,
          duration: seconds,
          secondsToRender: (Date.now() - t0) / 1000,
        },
        null,
        2,
      ),
    )
  } finally {
    create.end()
    trace.end()
    ff.stdin.end()
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { init } = await import('./p.mjs')
  try {
    const rec = await init(1920, 1080)
    rec.g.view.quality(2)
    await capture(rec, {
      outDir: process.argv[2] || 'render',
      ...(process.env.CANELO_PROOF === '1' ? { base: 'Proof', seconds: 1 } : {}),
    })
    await rec.close()
    process.exit(0)
  } catch (e) {
    console.error(e)
    process.exit(1)
  }
}
