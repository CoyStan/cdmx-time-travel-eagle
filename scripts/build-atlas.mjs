import {build} from 'esbuild'
import {readFile,writeFile} from 'node:fs/promises'
const {outputFiles}=await build({entryPoints:['src/atlas/main.js'],bundle:true,format:'iife',write:false,minify:true})
const html=await readFile('atlas.html','utf8')
await writeFile(process.argv[2]||'Eagle-Atlas.html',html.replace(/<script type="module".*?<\/script>/,()=>'<script>'+outputFiles[0].text+'</script>'))
