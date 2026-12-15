// Shared pattern dimensions for the mesh compiler and the physical game.
// Heights include the fall of the pole or the suspension line at midspan.
export const sunshades=[
  // back, front, ridge, location, fall, tilt, overhang, construction
  [2.72,2.83,2.674,-.29,.226,-.037,.162,'cord'],
  [2.372,2.795,2.577,.185,.049,.046,.212,'rush'],
  [2.431,2.37,2.966,-.579,.074,.022,.276,'cotton'],
  [2.957,2.309,2.652,.039,.062,-.027,.187,'rush'],
  [2.61,2.473,2.807,.737,.126,.037,.193,'cloth'],
  [2.591,2.713,3.237,-.224,.089,-.031,.12,'reed'],
  [2.966,2.495,2.759,-.626,.141,-.037,.165,'open'],
  [2.366,2.522,2.488,.454,.061,.019,.121,'mat']
].map(([back,front,peak,k,sag,lean,lap,cover],id)=>({back,front,peak,k,sag,lean,lap,cover,id,
  fibre:['rush','reed','mat'].includes(cover)}))
export const width=2.322,depth=1.716
const {sin,cos,abs}=Math
export function edgeAt(st,x,z){
  const {id,back,front,peak,k,sag,lean}=st
  const h=z<k?back:front
  const f=(z-k)/((z<k?-depth:depth)-k)
  const fullness=1-(x/width)**2
  return peak+(h-peak)*f+lean*x-sag*fullness+.028*sin(x*1.896+id)+.014*cos(2.47*x+z+id)
    +.048*z*x*cos(id*4.721)*.391
}
export function roofOf(type,seed,bay){
  // Keep the choices of a group distinct without changing crowd seeds.
  if(type===4)return -1
  const eligible=[
    [0,2,5,6,3,1,4],
    [2,3,5,1,7,0,4],
    [6,4,2,3,0,5],
    [2,0,4,1,3,7,5,6]
  ][type]
  return eligible[Math.floor(Math.abs(seed*82.7755+bay*9.71))%eligible.length]
}
// Split the roof into short sections so a wing can pass a high eave yet
// be deflected by the other one, and keep the space underneath playable.
export function coverBay(surface,loc,angle,w,h,d,id,type,interactive=false){
  const st=sunshades[id]
  const {k,lap}=st
  let top=0
  for(const x of [-width,width]){
    for(const z of [-depth,depth]){
      const ht=edgeAt(st,x,z)+.24
      const [px,pz]=loc(x*w,z*d)
      surface.post(px,1.612,pz,.102,h*ht)
      top=Math.max(top,ht)
    }
  }
  const bounds=[-depth-lap,k,depth+lap]
  for(let j=0;j<2;j++)for(let i=0;i<2;i++){
    const a=bounds[j],b=bounds[j+1],x=width*(i-1),u=width*i
    const heights=[edgeAt(st,x,a),edgeAt(st,x,b),edgeAt(st,u,a),edgeAt(st,u,b)]
    const lower=Math.min(...heights)-(st.fibre?.141:.231)
    const upper=Math.max(...heights)+.124
    const [px,pz]=loc((x+u)*.5*w,(a+b)*.5*d)
    surface.block(px,1.618+h*lower,pz,(width+.253)*w,(upper-lower)*h,(b-a)*d,angle,'shade')
    top=Math.max(top,upper)
  }
  if(interactive){
    // All eight canopies have the low rear rail. Fabric and the strings
    // of maize below it are tested against their own individual faces.
    const [px,pz]=loc(0,(-depth+.147)*d)
    surface.block(px,1.618+2.124*h,pz,2*width*w,.081*h,.076*d,angle,'rail')
    for(const side of [-1,1]){
      const [x,z]=loc(width*side*w,(-depth+.1425)*d)
      surface.block(x,1.618+2.108*h,z,.054*w,.087*h,.285*d,angle,'rail')
    }
  }else if(type===2||type===0||type===3){
    const [px,pz]=loc((type===2?0:-1.21)*w,-1.565*d)
    const low=type===2?.357:1.297
    surface.block(px,1.618+low*h,pz,(type===2?4.657:1.981)*w,(2.381-low)*h,.294*d,angle,'screen')
  }
  return top
}
