// Find the brows exposed above the basin and the interrupted first rise
// behind the towns. This sampling happens once at scene build. The bounds
// include the entire flight envelope, so a bank cannot pop trees in or out.
import {random,smooth} from './math.js'
export function highgrove(valley,place){
 const {cols,rows,y,elevation,codes,radius,height}=valley
 const {min,max,abs,sin,cos,PI,hypot}=Math
 const rnd=random(26171891),radii=Float32Array.from({length:rows},(_,i)=>radius(i))
 const pitches=[2,91,183]
 const horizon=new Float32Array(pitches.length)
 const peak=new Int32Array(pitches.length)
 let near=0,far=0
 for(let i=0;i<cols;i++){
  const a=i/cols*PI*2,x=sin(a),z=-cos(a),base=i*rows
  let shoulder=0,mark=-1
  horizon.fill(-1);peak.fill(0)
  // One close crest, then the upper envelope for three representative
  // elevations. Use the same radius and angular basis as the true mesh.
  for(let j=1;j<rows-3;j++){
   const r=radii[j],h=y[base+j]
   if(h<26||r>6140)continue
   for(let n=0;n<pitches.length;n++){
    const t=(h-pitches[n])/r
    if(t>horizon[n]){peak[n]=j;horizon[n]=t}
   }
   const flank=(h-8)/(r*r)
   if(r<3420&&flank>shoulder){mark=j;shoulder=flank}
  }
  const interval=1.34+.46*sin(i*.238)+.36*sin(i*.0751+.39)
  function seed(j,rim){
   if(j<2||j>=rows-2)return
   const k=base+j,e=elevation[k],r=radii[j]
   if(e<2249||e>3936||r<1770)return
   const woody=codes[k*8+5]/255
   const available=smooth(2242,2457,e)*(1-smooth(3530,3937,e))
   const stride=r*(2*PI/cols)
   const rate=interval*available*(.453+.913*woody)*stride*(rim ? .046 : .034)
   if(rnd()>rate)return
   const dy=(y[k+1]-y[k-1])/(radii[j+1]-radii[j-1])
   const dx=(y[(k+rows)%y.length]-y[(k+y.length-rows)%y.length])/(2*stride)
   const slope=hypot(dx,dy)
   if(slope>.86)return
   const offset=(rnd()-.48)*(rim?15:22)
   const along=(rnd()-.5)*stride
   const u=x*(r+offset)-z*along,v=z*(r+offset)+x*along,h=height(u,v)
   if(h<23)return
   const type=e>3150||rnd()<.58?3:2
   const scale=(.92+.442*rnd())*(1+.169*woody)
   place(u,h,v,type,scale,slope)
   if(rim)far++
   else near++
  }
  seed(peak[0],true)
  if(abs(peak[1]-peak[0])>=2)seed(peak[1],true)
  if(abs(peak[2]-peak[0])>=2&&abs(peak[2]-peak[1])>=2)seed(peak[2],true)
  if(mark>=0&&abs(peak[0]-mark)>=3)seed(mark,false)
 }
 return {near,far}
}
