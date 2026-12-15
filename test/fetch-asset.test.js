import test from 'node:test'
import assert from 'node:assert/strict'
import {fetchAsset} from '../src/native/fetch-asset.js'

test('a temporary outage retries just the unavailable city pack', async () => {
  const seen = [], delays = []
  const path = './art/patio.bin.gz'
  const result = await fetchAsset(path, async url => {
    seen.push(url)
    if (seen.length === 1) return new Response('unavailable', {status: 503})
    if (seen.length === 2) throw new TypeError('fetch failed')
    return new Response('ready')
  }, ms => delays.push(ms))
  assert.equal(await result.text(), 'ready')
  assert.deepEqual(seen, [path, path, path])
  assert.deepEqual(delays, [750, 2000])
})

test('a missing file fails immediately and a persistent outage stops after four tries', async () => {
  for (const [status, expected] of [[404, 1], [503, 4]]) {
    let count = 0
    const response = await fetchAsset('test', () => {
      count++
      return new Response(null, {status})
    }, () => {})
    assert.equal(response.status, status)
    assert.equal(count, expected)
  }
})
