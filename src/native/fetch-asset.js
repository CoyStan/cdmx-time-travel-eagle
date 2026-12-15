const transient = new Set([408, 429, 500, 502, 503, 504])
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

// Retry a single static file, keeping every other completed download.
export async function fetchAsset(path, request = globalThis.fetch, pause = wait) {
  const delays = [750, 2000, 5000]
  for (let attempt = 0; ; attempt++) {
    const last = attempt === delays.length
    let response
    try {
      response = await request(path)
    } catch (error) {
      if (last || !(error instanceof TypeError)) throw error
    }
    if (response) {
      if (last || !transient.has(response.status)) return response
      await response.body?.cancel().catch(() => {})
    }
    await pause(delays[attempt])
  }
}
