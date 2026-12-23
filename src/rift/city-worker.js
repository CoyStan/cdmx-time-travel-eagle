import {fetchAsset} from '../native/fetch-asset.js'
import {decodeCity,readCity} from './stream.js'

self.onmessage=async({data:base})=>{
  try{
    const [manifest,response]=await Promise.all(['city.json','city.bin.gz'].map(file=>fetchAsset(base+file)))
    if(!manifest.ok)throw Error('City manifest unavailable ('+manifest.status+')')
    const pack=await manifest.json()
    let percent=0
    const data=await readCity(response,pack,fraction=>{
      const next=Math.floor(fraction*60)
      if(next>percent)self.postMessage({progress:percent=next})
    })
    self.postMessage({progress:62})
    const city=await decodeCity(pack,data)
    const {vertices,indices,far,boxes,grid}=city
    self.postMessage({city},[vertices,indices,far,boxes,grid.offsets,grid.items].map(a=>a.buffer))
  }catch(error){
    self.postMessage({error:String(error)})
  }
}
