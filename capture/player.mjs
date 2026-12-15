// Canelo's headless game loader, adapted from scripts/headless/player.mjs.
// Uses the packaged assets and Dawn on Metal in memory. No window, network or sound.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { parseHTML } from 'linkedom'
import { create, globals, software, backend } from './dawn.mjs'
process.env.DISABLE_SYSTEM_FONTS_LOAD = '1'
const { createCanvas, loadImage } = await import('@napi-rs/canvas')
const hash = (a) => createHash('sha256').update(a).digest('hex')

function unpack(file) {
  const bytes = readFileSync(file)
  const source = bytes.toString('utf8')
  const start = source.indexOf('<script type="application/octet-stream"')
  const end = source.lastIndexOf('<script type="module">')
  assert.ok(start > 0 && end > start, 'no embedded assets')
  const code = source.slice(end + 22, source.indexOf('</script>', end))
  const page = source.slice(0, start)
  assert.doesNotMatch(
    code + page,
    /AudioContext|HTMLMediaElement|new Audio\b|createOscillator|id="sound"|<audio\b|data:audio|navigator\.mediaDevices/,
  )
  assert.doesNotMatch(page, /(?:src|href)="(?!#|data:)|url\((?!data:)/)
  assert.match(page, /connect-src 'none'/)
  const assets = new Map()
  const tags = source
    .slice(start, end)
    .replace(
      /(<script type="application\/octet-stream" data-asset="([a-zA-Z0-9_./-]+)">)(data:[^<]+)<\/script>/g,
      (_, tag, name, value) => {
        assert.match(name, /^(art|env)\/[\w.-]+$/)
        assert.ok(!assets.has(name))
        const bin = Buffer.from(value.slice(value.indexOf(',') + 1), 'base64')
        assert.ok(bin.byteLength)
        assets.set(name, value)
        return tag + '</script>'
      },
    )
  const expected =
    process.env.CANELO_SHA256 || 'fdd1cedafbd963acbea07c81319b7acd4d054d6c9a0375e9fa0c74383c0f9666'
  assert.match(expected, /^[0-9a-f]{64}$/)
  assert.equal(
    hash(bytes),
    expected,
    'Use the original Canelo build or supply the hash of a trusted rebuild.',
  )
  const { window, document } = parseHTML(page + tags + '</body></html>')
  // Keep the original payloads out of HTML tokenisation only. The
  // embedded loader still consumes and removes its original script tags.
  for (const el of document.querySelectorAll('script[data-asset]')) {
    Object.defineProperty(el, 'textContent', { value: assets.get(el.dataset.asset) })
  }
  return {
    window,
    document,
    code,
    report: {
      bytes: bytes.length,
      sha256: hash(bytes),
      resources: assets.size,
      matchedArt: true,
      sound: false,
      backend: 'Metal',
      images: 0,
      uploads: 0,
    },
  }
}

function dom(window, document, report, width, height, touch) {
  const canvases = new WeakMap()
  const canvas = (el) => {
    if (!canvases.has(el)) canvases.set(el, createCanvas(el.width, el.height))
    return canvases.get(el)
  }
  window.HTMLCanvasElement.prototype.getContext = function (type) {
    if (type === 'webgpu') {
      let config, screen
      return {
        configure(o) {
          config = o
        },
        getCurrentTexture: () => {
          const width = this.width,
            height = this.height
          if (screen?.width !== width || screen?.height !== height) {
            screen?.destroy()
            screen = config.device.createTexture({
              size: [width, height],
              format: config.format,
              usage: config.usage,
            })
          }
          return screen
        },
      }
    }
    assert.equal(type, '2d')
    const ctx = canvas(this).getContext('2d')
    const draw = ctx.drawImage.bind(ctx)
    ctx.drawImage = (img, ...args) => draw(canvases.get(img) || img, ...args)
    return ctx
  }
  Object.defineProperty(document, 'activeElement', { writable: true, value: document.body })
  document.addEventListener(
    'focus',
    (e) => {
      document.activeElement = e.target
    },
    true,
  )
  window.HTMLElement.prototype.setPointerCapture = () => {}
  Object.defineProperty(window.HTMLElement.prototype, 'innerText', {
    set(v) {
      this.textContent = v
    },
    get() {
      return this.textContent
    },
    configurable: true,
  })
  const saves = new Map()
  const frames = []
  const last = { value: 0 }
  const iface = {
    document,
    window,
    MutationObserver: window.MutationObserver,
    innerWidth: width,
    innerHeight: height,
    devicePixelRatio: 1,
    performance: { now: () => last.value },
    matchMedia: () => ({ matches: touch }),
    requestAnimationFrame: (cb) => frames.push(cb),
    localStorage: {
      getItem: (key) => saves.get(key) ?? null,
      setItem: (key, value) => saves.set(key, String(value)),
    },
    fetch() {
      throw Error('offline test tried to fetch a resource')
    },
    WebSocket: undefined,
    XMLHttpRequest: undefined,
    AudioContext: undefined,
    webkitAudioContext: undefined,
    Audio: undefined,
    async createImageBitmap(blob) {
      const bitmap = await loadImage(Buffer.from(await blob.arrayBuffer()))
      report.images++
      return {
        width: bitmap.width,
        height: bitmap.height,
        bitmap,
        close() {
          this.bitmap = null
        },
      }
    },
  }
  Object.assign(globalThis, globals, iface)
  // Dawn expects numeric shader constants. Convert the game's Boolean options.
  for (const name of [
    'createComputePipelineAsync',
    'createRenderPipelineAsync',
    'createRenderPipeline',
    'createComputePipeline',
  ]) {
    const createPipeline = GPUDevice.prototype[name]
    GPUDevice.prototype[name] = function (spec) {
      for (const key of ['compute', 'vertex', 'fragment']) {
        let stage = spec[key]
        if (stage?.constants) {
          const constants = Object.fromEntries(
            Object.entries(stage.constants).map(([k, v]) => [k, Number(v)]),
          )
          spec = { ...spec, [key]: { ...stage, constants } }
        }
      }
      return createPipeline.call(this, spec)
    }
  }
  const gpu = create(['backend=' + backend])
  Object.defineProperty(navigator, 'gpu', { value: gpu, configurable: true })
  report.retiredBuffers = []
  // The Node binding lacks DOM image copies. Send the decoded pixels
  // in strips through WebGPU's normal writeTexture path.
  GPUQueue.prototype.copyExternalImageToTexture = function ({ source }, target, [w, h]) {
    const stripe = createCanvas(w, Math.min(256, h))
    const ctx = stripe.getContext('2d')
    assert.ok(source.width === w && source.height === h)
    for (let y = 0; y < h; y += 256) {
      const rows = Math.min(256, h - y)
      ctx.clearRect(0, 0, w, rows)
      ctx.drawImage(source.bitmap, 0, y, w, rows, 0, 0, w, rows)
      const image = ctx.getImageData(0, 0, w, rows)
      this.writeTexture({ ...target, origin: [0, y, 0] }, image.data, { bytesPerRow: 4 * w }, [
        w,
        rows,
      ])
    }
    report.uploads++
  }
  return { saves, frames, last }
}

export async function open({
  file = 'output/live/Tenochtitlan.html',
  width = 1280,
  height = 720,
  touch = false,
  buffer = software,
  late = software && process.env.FORWARD !== '1',
  observe,
} = {}) {
  const { window, document, code, report } = unpack(file)
  const { saves, frames, last } = dom(window, document, report, width, height, touch)
  globalThis.location = new URL(pathToFileURL(resolve(file)) + '?review=' + (buffer ? 'buffer' : '1'))
  if (buffer && late) location.searchParams.set('lighting', 'late')
  if (process.env.EAGLE_MATERIALS) location.searchParams.set('materials', process.env.EAGLE_MATERIALS)
  location.searchParams.set('sun', process.env.EAGLE_SUN || 'low')
  if (process.env.EAGLE_TRANSPORT === 'off') location.searchParams.set('transport', 'off')
  observe?.()
  Function('"use strict";\n' + code)()
  const limit = Date.now() + (software ? 1800000 : 180000)
  const $ = (id) => document.getElementById(id)
  let status = ''
  while (!frames.length && !window.flightErrors?.length && Date.now() < limit) {
    const step = $('loadStep')?.textContent
    if (step !== status) {
      status = step
      console.error(step)
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  const ok = () => {
    assert.deepEqual(window.flightErrors, [])
    assert.deepEqual(window.game?.info.errors, [])
  }
  ok()
  const game = window.game,
    s = game.pilot.state
  const draw = (dt = 1 / 60) => {
    last.value += dt * 1000
    const step = frames.splice(0)
    assert.ok(step.length)
    for (const cb of step) cb(last.value)
    return s
  }
  const emit = (type, code) => {
    const event = new window.Event(type, { bubbles: true, cancelable: true })
    Object.assign(event, { code, repeat: false, metaKey: false, ctrlKey: false, altKey: false })
    window.dispatchEvent(event)
  }
  const down = (code) => emit('keydown', code),
    up = (code) => emit('keyup', code)
  const press = (code) => {
    down(code)
    up(code)
  }
  async function validate() {
    await game.gpu.device.queue.onSubmittedWorkDone()
    await new Promise((r) => setImmediate(r))
    ok()
    assert.ok(game.eagle.palette.every(Number.isFinite))
  }
  if (!buffer) for (let i = 0; i < 3; i++) draw()
  await validate()
  if (software) assert.equal(report.retiredBuffers.length, 0)
  report.adapter = {
    vendor: game.info.vendor,
    architecture: game.info.architecture,
    description: game.info.description,
    textures: game.gpu.device.limits.maxSampledTexturesPerShaderStage,
    display: game.info.display,
    lighting: game.info.lighting,
    materials: game.info.materials,
    surfaceFallback: game.info.surfaceFallback,
    materialBytes: game.info.materialBytes,
  }
  assert.ok(game.ready)
  assert.equal(Object.keys(window.nativeAssets).length, 0)
  assert.equal(report.images, report.uploads)
  report.shaders = game.info.shaders
  report.size = game.info.size
  report.lighting = {
    sun: game.info.sun,
    surfaces: game.info.surfaceLight,
    mobile: game.info.compass,
  }
  report.hullSamples = game.info.hullSamples
  report.city = { ...game.life.stats }
  report.palette = game.eagle.palette.length / 16
  const close = async () => {
    await validate()
    report.frames = game.info.frames
    report.errors = [...window.flightErrors, ...game.info.errors]
    game.gpu.device.destroy()
    delete navigator.gpu
    return report
  }
  return { game, s, window, document, $, draw, press, down, up, saves, validate, close, report }
}
