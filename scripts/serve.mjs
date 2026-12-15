// Small loopback player. Only the game file is served, even when run
// from inside a parent directory containing unrelated projects.
import {createServer} from 'node:http'
import {statSync,createReadStream} from 'node:fs'
const args=process.argv.slice(2)
const single=args.includes('--once')
const file=args.includes('--stage')?'output/webgpu/review.html':'Tenochtitlan.html'
const port=Number(args.find(a=>/^\d+$/.test(a))||5193)
const server=createServer((req,res)=>{
  if(!['/','/Tenochtitlan.html'].includes(req.url.split('?')[0])){
    res.writeHead(404).end()
    return
  }
  const headers={
    'Content-Type':'text/html; charset=utf-8',
    'Content-Length':statSync(file).size,
    'Cache-Control':'no-store',
    'Content-Security-Policy':"default-src 'none'; img-src data:; media-src data: blob:; style-src 'unsafe-inline'; font-src data:; script-src 'unsafe-inline'; connect-src 'none'"
  }
  res.writeHead(200,headers)
  if(req.method==='HEAD'){res.end();return}
  if(single)res.once('finish',()=>server.close())
  createReadStream(file).pipe(res)
})
server.listen(port,'127.0.0.1',()=>console.log('Serving',file,'at http://127.0.0.1:'+port+'/'))
if(single)setTimeout(()=>server.close(),60000).unref()
