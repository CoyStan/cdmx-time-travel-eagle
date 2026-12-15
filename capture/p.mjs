import { open } from './player.mjs'
import { writeFileSync } from 'fs'
import { createCanvas, ImageData } from '@napi-rs/canvas'
export async function init(width = 1024, height = 576) {
  let pg = await open({
    file: process.env.CANELO_HTML || 'Tenochtitlan.html',
    width,
    height,
    buffer: true,
    late: false,
  })
  console.log(
    'Dawn',
    pg.report.adapter.architecture,
    'materials',
    pg.report.adapter.materials,
    'size',
    pg.report.size,
  )
  const { game: g, s } = pg
  const { device, context } = g.gpu
  const src = context.getCurrentTexture()
  console.log('surface', src.width, src.height, src.format)
  const stride = Math.ceil(src.width / 64) * 256
  let buf = device.createBuffer({
    size: stride * src.height,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  })
  async function read(name) {
    const source = context.getCurrentTexture()
    const enc = device.createCommandEncoder()
    enc.copyTextureToBuffer({ texture: source }, { buffer: buf, bytesPerRow: stride }, [
      source.width,
      source.height,
    ])
    device.queue.submit([enc.finish()])
    await buf.mapAsync(GPUMapMode.READ)
    const raw = Buffer.from(new Uint8Array(buf.getMappedRange()))
    buf.unmap()
    if (name) {
      const canvas = createCanvas(source.width, source.height),
        ctx = canvas.getContext('2d')
      const rgba = new Uint8ClampedArray(source.width * source.height * 4)
      const b = source.format.startsWith('bgra') ? 2 : 0
      for (let y = 0, i = 0; y < source.height; y++)
        for (let x = 0, j = y * stride; x < source.width; x++, j += 4) {
          rgba[i++] = raw[j + b]
          rgba[i++] = raw[j + 1]
          rgba[i++] = raw[j + 2 - b]
          rgba[i++] = 255
        }
      ctx.putImageData(new ImageData(rgba, source.width, source.height), 0, 0)
      writeFileSync(name, canvas.toBuffer('image/jpeg', 94))
    }
    return raw
  }
  return { ...pg, g, read }
}
