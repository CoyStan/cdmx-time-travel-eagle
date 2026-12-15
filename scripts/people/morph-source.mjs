// Reassemble the small facial subset of MPFB's CC0 targets from the
// pinned source tree. This is an optional authoring task only.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {execFileSync} from 'node:child_process'
const ref='3dd4b202ab5c2f1ac47e391d89302e0258ca3803'
const repo='makehumancommunity/mpfb2'
const prefs={
  head:'round diamond rectangular square oval triangular fat-incr fat-decr age-incr',
  mouth:'scale-horiz-incr scale-horiz-decr scale-vert-decr angles-up angles-down upperlip-volume-incr upperlip-volume-decr',
  nose:'base-up curve-convex scale-depth-incr scale-depth-decr point-up point-down point-width-incr nostrils-width-incr width1-incr hump-incr',
  chin:'width-incr width-decr prominent-incr height-decr height-incr bones-incr',
  eyebrows:'angle-down angle-up trans-up trans-down',
  eyes:'bag-incr corner1-up corner1-down corner2-up corner2-down eyefold-concave height2-decr height2-incr',
  cheek:'bones-incr bones-decr trans-up volume-incr volume-decr'
}
const states='eye-left-closure eye-right-closure eye-left-slit eye-right-slit eyebrows-left-down eyebrows-right-down eyebrows-left-extern-up eyebrows-right-extern-up eyebrows-left-inner-up eyebrows-right-inner-up mouth-open mouth-parling mouth-corner-puller mouth-depression mouth-pursing mouth-compression nose-left-dilatation nose-right-dilatation'.split(' ')
const base='src/mpfb/data/targets/'
const root='output/sculpt/face'
mkdirSync(root+'/data',{recursive:true})
const tree=root+'/hm-morphs.json'
if(!existsSync(tree))execFileSync('curl',['-fLsS','https://api.github.com/repos/'+repo+'/git/trees/'+ref+'?recursive=1','-o',tree])
const meta=JSON.parse(readFileSync(tree))
if(meta.sha!==ref||meta.truncated)throw Error('Unexpected source revision')
const names=new Set()
for(const [category,list] of Object.entries(prefs))for(const key of list.split(' ')){
  const both=category==='eyes'||category==='cheek'
  for(const side of both?['l-','r-']:['']){
    const stem=side+(category==='eyes'?'eye':category)+'-'
    names.add(category+'/'+stem+key)
  }
}
for(const variant of ['asian','caucasian','african'])for(const key of states)names.add('expression/units/'+variant+'/'+key)
const rows=Array.from(names,name=>{
  const path=base+name+'.target.gz',m=meta.tree.find(t=>t.path===path)
  if(!m)throw Error(path)
  const url='https://raw.githubusercontent.com/'+repo+'/'+ref+'/'+path
  return {name,url,sha:m.sha,out:root+'/data/'+m.sha+'.gz'}
})
const todo=rows.filter(({out})=>!existsSync(out)).map(({url,out})=>'url = "'+url+'"\noutput = "'+out+'"\n').join('')
if(todo){
  writeFileSync(root+'/links.txt',todo)
  execFileSync('curl',['--silent','--show-error','--fail','--location','--parallel','--parallel-max','4','--retry','2','--max-time','26','--config',root+'/links.txt'])
}
const targets={}
for(const {name,sha,out} of rows){
  const b=readFileSync(out)
  const hash=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')
  if(hash!==sha)throw Error('Mismatch for '+name)
  const data=gunzipSync(b).toString().split(/\r?\n/).filter(s=>/^\d+ /.test(s)).map(s=>s.trim().split(/\s+/).map(Number))
  if(!data.length||data.some(a=>a.length!==4||!a.every(Number.isFinite)))throw Error('Invalid shape '+name)
  targets[name.split('/').slice(name.startsWith('expression')?-2:-1).join('/')]=data
}
const file=gzipSync(JSON.stringify(targets),{level:9})
writeFileSync('art/mh/portrait.bin.gz',file)
writeFileSync('art/mh/portrait-sources.txt',rows.map(m=>m.sha+' '+m.url+'\n').join(''))
console.log(rows.length+' targets verified and packed, '+file.byteLength+' bytes')
