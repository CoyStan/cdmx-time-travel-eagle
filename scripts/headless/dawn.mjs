// An optional locally built Vulkan Dawn binding enables offscreen CPU
// captures on machines with no display adapter. No browser profile or
// audio component is involved. Default to validation, never to hardware.
import {createRequire} from 'node:module'
import {strict as assert} from 'node:assert'
export const software=process.env.EAGLE_SOFTWARE==='1'
if(software){
  assert.match(process.env.VK_DRIVER_FILES||'',/\/vk_swiftshader_icd\.json$/)
  assert.equal(process.env.VK_DRIVER_FILES,process.env.VK_ICD_FILENAMES)
}
export const {create,globals}=software
  ? createRequire(import.meta.url)('../../output/low/runtime/build/dawn.node')
  : await import('webgpu')
export const backend=software?'vulkan':'null'
