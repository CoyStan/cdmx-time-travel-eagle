import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {relief} from '../../src/native/landscape.js'
const name=process.argv.includes('--trial')?'output/sculpt/trial':'public/art'
const data=gunzipSync(readFileSync(name+'/valley.bin.gz'))
const {cols,rows,y,radius,elevation,codes}=relief(data)
let max=0,worst=[],hi=0
for(let i=0;i<cols;i++)for(let j=1;j<rows;j++){
  const p=i*rows+j,a=((i+1)%cols)*rows+j
  const u=radius(j)*Math.PI*2/cols,v=radius(j)-radius(j-1)
  const r=Math.max(Math.abs(y[p]-y[p-1])/v,Math.abs(y[p]-y[a])/u)
  if(r>max)max=r
  if(y[p]>hi)hi=y[p]
  if(r>2.7)worst.push([+r.toFixed(2),i,j,i*360/cols,Math.round(radius(j)),elevation[p],y[p],y[a],y[p-1],codes[p*8+7]])
}
console.log('Highest relief',hi,'max slope',max,'abrupt cliffs',worst.length)
worst.sort((a,b)=>b[0]-a[0])
console.log(worst.slice(0,10).map(r=>r.join(' ')).join('\n'))
