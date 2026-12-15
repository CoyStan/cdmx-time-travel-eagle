// A low deck distinct from the cirrus in the sky plate. All distances are
// in local ground metres. The eye ray, the shafts, the light hitting the
// ground and the mirror image in the lake intersect this same moving sheet.
// Store it below the horizon in unused texels of the panorama. Leave a
// wrapping apron wide enough for all the mips used in the lighting pass.
export const cloudSize=1024, apron=32, cloudX=512, cloudY=2560
const size=cloudSize
const periodic=(x,z)=>(z&(size-1))*size+(x&(size-1))
const mix=(a,b,t)=>a+t*(b-a)
const clamp=x=>Math.min(1,Math.max(0,x))
const cubic=k=>k*k*(3-2*k)
const transfer=x=>Math.round(255*(x<.0031308?12.92*clamp(x):1.055*Math.pow(clamp(x),1/2.4)-.055))
function field(){
  // Staggered, sheared scales. Perturb the short wavelengths along the
  // envelope of the larger cells to break up smooth mathematical contours.
  let state=0x805d943
  const rand=()=>{
    state=Math.imul(state,1664525)+1013904223|0
    return state/2147483648
  }
  const lattice=Float32Array.from({length:size*size},rand)
  const out=new Float32Array(lattice.length)
  const wave=Float32Array.from({length:size},(_,i)=>Math.sin(2*Math.PI*i/size))
  const bands=[[4,-1,2,3,.36],[9,4,-4,8,.28],[15,-7,5,13,.21],[29,11,-13,25,.18],[61,-19,14,49,.121],[120,45,-42,104,.077],[239,-48,67,188,.043],[447,77,-57,424,.025]]
  for(let j=0;j<bands.length;j++){
    const [u,v,w,h,gain]=bands[j]
    const a=u/size,b=v*.139,c=w*.109,d=h/size
    const start=43+j*97,offset=73+j*103
    for(let z=0,i=0;z<size;z++){
      for(let x=0;x<size;x++,i++){
        const bend=out[i]
        const p=start+x*a+wave[z]*b+bend*.55,q=offset+wave[x]*c+z*d-bend*.71
        const k=Math.floor(p),l=Math.floor(q)
        const dx=cubic(p-k),dz=cubic(q-l)
        const xx=((k%u)+u)%u, zz=((l%h)+h)%h
        const x1=(xx+1)%u,z1=(zz+1)%h
        const s=mix(lattice[periodic(xx+start,zz+offset)],lattice[periodic(x1+start,zz+offset)],dx)
        const t=mix(lattice[periodic(xx+start,z1+offset)],lattice[periodic(x1+start,z1+offset)],dx)
        out[i]=bend+gain*mix(s,t,dz)
      }
    }
  }
  return out
}
export function cloudPlate(){
  const mass=field(),width=size+2*apron
  const data=new Uint8Array(width*width*4)
  for(let y=-apron,i=0;y<size+apron;y++){
    for(let x=-apron;x<size+apron;x++,i+=4){
      const depth=mass[periodic(x,y)]
      const sunlight=mass[periodic(x-4,y-8)]*.52+mass[periodic(x-13,y-26)]*.31+mass[periodic(x-26,y-52)]*.17
      const hollow=depth-mass[periodic(x-1,y-2)]*.55-mass[periodic(x+1,y+2)]*.45
      data[i]=transfer(.373+depth*1.061)
      data[i+1]=transfer(.465+.842*(depth-sunlight)+.319*hollow)
      data[i+2]=transfer(.424+.86*depth+1.77*hollow)
      data[i+3]=255
    }
  }
  return {data,width}
}
