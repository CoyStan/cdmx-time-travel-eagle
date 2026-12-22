// -Z points east in the island renderer. Align Tacuba with the main canal.
// Heights and distances use the same scale, including the 37 m Museo Jumex.
export const scale=.245,base=1.2
const angle=.062
export function offset(east,south,bearing=0){
  const a=angle+bearing*Math.PI/180
  return [scale*(south*Math.cos(a)-east*Math.sin(a)),scale*(-east*Math.cos(a)-south*Math.sin(a))]
}
export function project(lon,lat){
  const [x,z]=offset((lon+99.131434)*105000,(19.434927-lat)*110700)
  return [x,z-49]
}
