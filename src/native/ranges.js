// Local coefficients shared between sculpted geometry, pose generation
// and simulation. The roller translates in slab coordinates t in [-1,1].
export const slab={center:.519,width:.187,length:.244,drop:.048,level:.227,bowl:.016}
export const griddle={z:.627,top:.261,r:.316}
export const cauldron={z:.613,top:.467,r:.24}
export const millCode=`
const mill=vec4f(${slab.center},${slab.drop},${slab.level},${slab.bowl});
const millLength=${slab.length};\n`

