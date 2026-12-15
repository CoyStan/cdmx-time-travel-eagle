// Give the golden nape and the leading coverts their own reflectance.
// Work in the unposed feather tracts at upload. Their existing shaft,
// barb, occlusion and wetness maps still pick up the light of the street.
import {STRIDE,surf} from './materials.js'
import {smooth} from './math.js'
const {abs,round,min}=Math
export function cutSurfaces(pack,v){
  const all=new DataView(v.buffer,v.byteOffset,v.byteLength)
  for(const name of ['head','mantle','wings','tail']){
    const mesh=pack.models[name]
    if(!mesh)continue
    const head=name==='head',back=name==='mantle',tail=name==='tail'
    const start=mesh.v*STRIDE,end=start+mesh.nv*STRIDE
    for(let k=start;k<end;k+=STRIDE){
      const layer=v[k+27],flight=layer===surf.plumage
      if(!flight&&layer!==surf.down&&layer!==surf.covert&&layer!==surf.rachis)continue
      const x=abs(all.getFloat32(k,true)),y=all.getFloat32(k+4,true),z=all.getFloat32(k+8,true)
      const dorsal=smooth(-.023,.068,y)
      const neck=head?dorsal*smooth(-.352,-.269,z)*smooth(-.067,-.165,z):
        back?dorsal*smooth(.011,-.147,z)*smooth(.121,.064,x):0
      const tracts=flight?Math.floor(8*all.getFloat32(k+16,true)):-1
      const soft=layer===surf.down
      const tip=soft||flight?all.getFloat32(k+20,true)*(soft?3:4):0
      const fringe=smooth(.53,.984,tip-Math.floor(tip))
      const crown=neck*(.862+.279*fringe)
      const shoulder=tail?0:(back?1:smooth(.965,.283,x))*(1-neck)
      const arm=shoulder*dorsal
      const wear=tracts===4||tracts===5?.344:tracts===3?.247:.114
      // Stored tint is proportional to the square root of reflectance.
      // Burnished hackles grade to bronze and the longer pinions retain
      // a cool, dark edge. Keep the socket, cere and toes untouched.
      const covert=arm*(soft?.246:wear)*(.843+.518*fringe)
      const lift=1+.069*dorsal+.083*fringe
      v[k+24]=min(255,round(v[k+24]*(lift+1.04*crown+covert)))
      v[k+25]=min(255,round(v[k+25]*(lift+.842*crown+.874*covert)))
      v[k+26]=min(255,round(v[k+26]*(lift+.423*crown+.52*covert)))
    }
  }
}
