// Inline the release build into a single CSP-friendly, network-free page.
// The large binary payloads remain text nodes until the loader consumes
// them. V8 only compiles the game code, never a huge JavaScript literal.
import {readFileSync,readdirSync,renameSync,openSync,closeSync,readSync,writeSync,
  copyFileSync,constants,ftruncateSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {build} from 'vite'
const trial=process.argv.includes('--stage')
const low=process.argv.includes('--low')
const live=process.argv.includes('--live')
// Presentation build. Only the default solar elevation differs. The
// same query string still explicitly selects either lighting setup.
const daylight=process.argv.includes('--daylight')
const define={__EAGLE_DAYLIGHT__:JSON.stringify(daylight)}
const root=resolve(live?'output/live/dist':low?'output/low/dist':trial?'output/webgpu/dist':'dist')
const page='index.html'
const dest=live?'output/live/Tenochtitlan.html':low?'output/low/Tenochtitlan.html':trial?'output/webgpu/review.html':'Tenochtitlan.html'
if(trial||low||live)await build({define,base:'./',configFile:false,envFile:false,build:{copyPublicDir:!live,outDir:root,rollupOptions:{input:page}}})
const read=path=>readFileSync(path,'utf8')
const data=(type,file)=>'data:'+type+';base64,'+readFileSync(file).toString('base64')
const types={jpg:'image/jpeg',webp:'image/webp',gz:'application/gzip',json:'application/json'}
const media=[]
// Read the private art pack in place. A live build needs no second
// uncompressed directory full of copies of the same 100 resources.
const art=live?resolve('public'):root
for(const sub of ['art','env','modern']){
  if(!readdirSync(art).includes(sub))continue
  for(const file of readdirSync(art+'/'+sub).sort()){
    // The cloud volume replaces the old flat weather plate.
    if(sub==='art'&&file==='alto.bin.gz')continue
    const type=types[file.split('.').pop()]
    if(!type)continue
    const path=sub+'/'+file
    if(!/^[a-z0-9_./-]+$/i.test(path))throw Error('Unsafe asset name')
    media.push({type,path})
  }
}
if(!media.some(t=>t.path.endsWith('sculpt.bin.gz')))throw Error('Missing game geometry. Run npm run sculpt first.')
const notices=[
  read('LICENSE'),read('CREDITS.md'),read('notices/meshoptimizer.txt'),read('notices/three.txt'),
  'Kloofendal 38d Partly Cloudy Pure Sky, Greg Zaal and Jarod Guest (CC0) https://polyhaven.com/a/kloofendal_38d_partly_cloudy_puresky',
  'Flight of the Eagle. See README.md for sources, license details and reproduction instructions.',
  'Core human assets from MakeHuman, CC0. https://www.makehumancommunity.org/about/license.html',
  'LivePBR skin relief, CC0. https://livepbr.com/textures/fair-natural-pore-human-skin/',
  'CC0 materials and sky from Poly Haven. https://polyhaven.com/license',
  'Mexico terrain data source: INEGI, Continental relief, 2016. Modern elevations transformed for play. Shores, scale and land cover are artistic interpretations. Also uses USGS SRTM and GMTED2010 via Mapzen Terrain Tiles. https://registry.opendata.aws/terrain-tiles/',
  ...['gl-matrix','@fontsource/cinzel','@fontsource-variable/manrope'].map(name=>
    name+'\n'+read('node_modules/'+name+(name==='gl-matrix'?'/LICENSE.md':'/LICENSE')))
].join('\n\n')
let file=read(root+'/'+page).replace(/<script id="flight-assets"[^>]*>.*?<\/script>/,'')
file=file.replace(/<img id="loadScene"[^>]*>/,'')
let engine=''
file=file.replace(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)">/,(_,path)=>{
  const css=read(root+'/'+path).replace(/url\(\.\/([^)]*\.woff2?)\)/g,(_,font)=>'url('+data('font/'+font.split('.').pop(),root+'/assets/'+font)+')')
  return '<style>'+css+'</style>'
})
file=file.replace(/<script type="module"[^>]*src="\.\/([^"]+)"><\/script>/,(_,path)=>{
  engine=read(root+'/'+path).replaceAll('</script','<\\/script')
  return ''
})
if(!engine.includes('requestAdapter')||!engine.includes('createRenderPipelineAsync')||
   /WebGLRenderer|WebGPURenderer|THREE\.REVISION/.test(engine))throw Error('Expected only the native WebGPU engine')
if(/src="\.\/assets|href="\.\/assets|url\(\.\//.test(file))throw Error('Unbundled external resource')
file=file.replaceAll('href="./CREDITS.txt"', 'href="'+data('text/plain;charset=utf-8','CREDITS.md')+'" download="CREDITS.txt"')
const policy="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; img-src data: blob:; font-src data:; media-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'"
file=file.replace('<head>',()=>'<head>\n<meta http-equiv="Content-Security-Policy" content="'+policy+'">')
const load=`window.nativeAssets=Object.create(null)
for(const tag of document.querySelectorAll('script[data-asset]')){
  nativeAssets[tag.dataset.asset]=tag
}
`
// Keep the inline page addressable even with large lighting caches. A
// single concatenated UTF-16 string duplicates the whole art collection.
// Full chunks always end on a base64 triplet, including after short reads.
// Most edits change only the script at the very end of the page.
// Where supported, share the untouched art blocks with the last
// release. Never write to an existing playable file or its hard links.
const part=dest+'.'+process.pid+'.part'
let shared=false
if(live&&existsSync(dest)&&process.platform==='darwin'){
  // Node's forced clone flag is unimplemented on this platform.
  if(existsSync(part))throw Error('Pending standalone page '+part)
  execFileSync('/bin/cp',['-cn',dest,part],{stdio:['ignore','ignore','inherit']})
  shared=true
}else if(live&&existsSync(dest)&&constants.COPYFILE_FICLONE_FORCE){
  try{
    copyFileSync(dest,part,constants.COPYFILE_FICLONE_FORCE|constants.COPYFILE_EXCL)
    shared=true
  }catch(e){
    if(!['ENOSYS','ENOTSUP','EOPNOTSUPP','EXDEV','EINVAL'].includes(e.code))throw e
  }
}
const out=openSync(part,shared?'r+':'wx')
const hash=createHash('sha256')
const chunk=Buffer.allocUnsafe(3*262144)
const prior=shared?Buffer.allocUnsafe(1048576):null
let bytes=0,reused=0
function append(text){
  const b=Buffer.from(text)
  if(shared&&b.length<=prior.length&&readSync(out,prior,0,b.length,bytes)===b.length&&
    prior.subarray(0,b.length).equals(b)){
    reused+=b.length
  }else{
    let offset=0
    while(offset<b.length){
      const n=writeSync(out,b,offset,b.length-offset,bytes+offset)
      if(!n)throw Error('Could not finish the standalone page')
      offset+=n
    }
  }
  bytes+=b.length
  hash.update(b)
}
function asset({path,type}){
  append('<script type="application/octet-stream" data-asset="'+path+'">data:'+type+';base64,')
  const input=openSync(art+'/'+path,'r')
  try{
    let used=0
    for(;;){
      const n=readSync(input,chunk,used,chunk.length-used)
      used+=n
      if(used===chunk.length||!n){
        append(chunk.toString('base64',0,used))
        used=0
      }
      if(!n)break
    }
  }finally{closeSync(input)}
  append('</script>\n')
}
try{
  const end=file.indexOf('</body>')
  if(end<0)throw Error('Missing page body')
  // Keep the art at a stable offset as the menu grows. The first slot
  // matches existing editions, so even this change can share the images.
  // Leave line breaks in place between controls and in help text.
  append(file.slice(0,end).replace(/\n[ \t]+/g,'\n'))
  const firstSlot=180051,step=32768
  const extra=Math.max(0,Math.ceil((bytes-firstSlot)/step))
  append(' '.repeat(firstSlot+extra*step-bytes))
  for(const item of media)asset(item)
  append('<script type="module">'+load+engine+'</script>\n'+file.slice(end))
  append('\n<!--\n'+notices.replaceAll('--','·')+'\n-->')
  if(shared)ftruncateSync(out,bytes)
}finally{closeSync(out)}
renameSync(part,dest)
if(shared)console.log('Kept',reused,'unchanged bytes across editions')
console.log('Created',dest,(bytes/1048576).toFixed(1),'MiB,',media.length,'embedded files')
console.log('SHA-256',hash.digest('hex'))
