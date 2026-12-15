// Keep the standalone edition byte-for-byte reproducible. Add credits to the site only.
import {cpSync, readFileSync, writeFileSync} from 'node:fs'
const root = 'dist/'
cpSync('notices',root+'notices',{recursive:true})
cpSync('LICENSE',root+'LICENSE.txt')
cpSync('CREDITS.md',root+'CREDITS.txt')
const file = root+'index.html'
const html = readFileSync(file,'utf8')
const caption = 'An imagined flight over the Mexica capital in 1519'
if (!html.includes(caption)) throw new Error('Missing guide footer')
writeFileSync(file,html.replace(caption,caption+' · <a href="./CREDITS.txt" target="_blank" rel="noopener" style="color:inherit">Credits</a>'))
writeFileSync(root+'.nojekyll','')

