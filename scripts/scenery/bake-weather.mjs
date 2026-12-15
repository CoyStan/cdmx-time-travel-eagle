// Run from the source root. No network or third party imagery.
import {cloudPlate} from './cloud-deck.mjs'
import {gzipSync} from 'node:zlib'
import {writeFileSync} from 'node:fs'
const {data,width}=cloudPlate()
const packed=gzipSync(data,{level:8})
writeFileSync('public/art/alto.bin.gz',packed)
console.log('size',width,width,'bytes',packed.byteLength)
