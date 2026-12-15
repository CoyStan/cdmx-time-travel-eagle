import {SOLID,DETAIL,EYE,MIRROR} from './scene.js'
// The same stone, gradually coarser, underlies shadows and the eye.
// LOD changes use the high-detail bound to avoid one-frame holes.
export function sanctuary(scene,ground,city){
  const {place,commonBounds,pack}=scene
  // The dressed courses inherit this same run and rise. Leave the
  // plaster proxy in the cached sun, ground query and collision model.
  const covered=pack?.models?.atrium_stairL00&&pack?.models?.atrium_stairR00
  const hidden=covered?(EYE|MIRROR):0
  for(let i=0;i<12;i++)for(const side of [-1,1]){
    const k=(i*3+(side+1)+(i>>1))%4
    const x=12.205*side,y=4+40*i/12,z=-9.82-36.85*i/12
    const color=.957+.087*Math.sin(i*24.754+side)
    const placeStep=(lod,lo,hi,mask)=>place('monument_course'+k+lod,x,y,z,0,.928,1,1,[color,color,color],hi,mask&~hidden,lo)
    const close=placeStep(0,0,75,DETAIL)
    const far=placeStep(1,75,1690,SOLID)
    commonBounds(close,far)
  }
  for(const s of [-1,1]){
    for(let outer=0;outer<2;outer++){
      const x=s*(outer?24.084:1.191)
      const tint=s<0?0x236a72:0x99381f
      const wall=(lod,lo,hi,mask)=>place('coatl_wall'+outer+lod,x,4,-9.82,0,1,1,1,tint,hi,mask,lo)
      commonBounds(wall(0,0,126,DETAIL),wall(1,126,1610,SOLID))
      ground.add(x-(outer?2.:1.2),-48.53,x+(outer?2.:1.2),-46.68,45.51)
    }
  }
  // The real lip of each course supports collisions independently of
  // its flanking rails. The tour retains the predictive height map.
  for(let i=0;i<132;i++){
    const f=-9.82-36.85*i/132,b=f-36.85/132,y=4.+40.*(i+1)/132
    const cap=y+(i<102?1.014:i<109?1.661:1.429)
    ground.add(-22.17,b,22.17,f,y)
    ground.add(-2.386,b,2.386,f,cap)
    ground.add(-26.09,b,-22.07,f,cap)
    ground.add(22.07,b,26.09,f,cap)
  }
  const ensemble=(name,north,x,y,z,yaw,cut,w=1,h=w,d=w)=>{
    const id='coatl_'+name+Number(north)
    const part=(level,lo,hi,mask)=>place(id+level,x,y,z,yaw,w,h,d,0xffffff,hi,mask,lo)
    commonBounds(part(0,0,cut,DETAIL),part(1,cut,1007,SOLID))
  }
  function crown(north,cx){
    const cz=-61.12,y=44.
    ensemble('crown',north,cx,y,cz,0,94)
    function crest(x,z,yaw,scale,seed){
      const kit=north?'shell':'papalotl'
      const tint=north?0x21708a:0x952e1e
      const h=1.+Math.sin(seed*34.812)*.017
      const angle=yaw+Math.sin(seed*7.743)*.019
      let base
      for(const [i,[near,far,mask]] of [[0,13.45,DETAIL],[13.45,50.17,DETAIL],[50.17,1290,SOLID]].entries()){
        const id=place('coatl_'+kit+i,cx+x,y+22.975,cz+z,angle,scale,h,1,tint,far,mask,near)
        if(i)commonBounds(base,id)
        else base=id
      }
      ground.cover.block(cx+x,y+22.936,cz+z,(north?1.26:1.52)*scale,(north?2.274:1.992)*h,.477,angle)
    }
    for(const s of [-1,1]){
      for(let j=-4;j<=4;j++)crest(j*1.894,s*6.357,s<0?Math.PI:0,1,j+8*s)
      for(let j=-2;j<=2;j++)crest(s*8.053,j*2.141,s*Math.PI*.5,1,j+16*s)
    }
    // Free flight uses the sloping walls, projecting cornices and
    // separate parapet blocks. The guide sees a conservative envelope.
    ground.add(cx-10.637,cz-9.05,cx+10.637,cz+9.05,69.326,null,false)
    const block=(dx,dy,dz,w,h,d)=>ground.cover.block(cx+dx,y+dy,cz+dz,w,h,d)
    block(0,0,0,20,1.513,16.865)
    block(0,1.476,-2.846,18.744,6.92,9.982)
    block(0,1.511,3.143,5.145,1.421,1.846)
    block(0,2.888,2.844,2.893,3.501,.993)
    for(const s of [-1,1]){
      block(s*6.618,1.485,5.093,5.426,6.9,6.322)
      block(s*2.362,1.476,4.64,.927,2.02,.946)
      block(s*7.39,0,11.62,2.09,2.314,2.09)
      block(s*9.15,0,10.378,1.09,.811,1.09)
    }
    block(0,0,12.31,3.369,1.524,2.246)
    for(let i=0;i<5;i++)block(0,i*.3,9.67-i*.31,7.7,.3,.336)
    block(0,8.247,0,19.983,1.418,17.709)
    block(0,9.573,0,21.417,.904,17.985)
    const terrace=(dy,w,h,d,lip)=>{
      const wall=block(0,dy,0,w+.227,h,d+.227)
      wall.leanX=wall.leanZ=lip/h
    }
    terrace(10.412,20.643,5.659,17.32,1.393)
    block(0,16.048,0,18.931,.799,15.569)
    terrace(16.81,18.274,4.873,14.9,1.173)
    block(0,21.641,0,17.105,1.058,13.762)
    for(const s of [-1,1]){
      block(8.052*s,22.664,0,.978,.369,11.99)
      block(0,22.664,s*6.357,17.043,.369,.897)
    }
    city.occluders.push(cx,57.187,cz-2.229,7.132,8.011,3.71,1,0)
  }
  function fire(north,x,y,z,yaw,k,lit){
    ensemble('fire',north,x,y,z,yaw,31*k,k)
    const r=.817*k
    ground.add(x-r,z-r,x+r,z+r,y+1.91*k)
    if(lit)city.smoke.push([x,y+1.897*k,z,k])
  }
  function sculpture(id,x,y,z,yaw,s,col,paired=false){
    const tint=col===0x287b8e?0x527983:col===0x448379?0x4e7269:0xbb7941
    const length=s>1?1.069:s*.856
    const cuts=[0,19*s,71*s,996]
    let first=-1
    for(let i=0;i<3;i++){
      const k=place('coatl_'+id+i,x,y,z,yaw,s,s,length,tint,cuts[i+1],i===2?SOLID:DETAIL,cuts[i],[+paired,0,0,0])
      if(i)commonBounds(first,k)
      else first=k
    }
    const width=Math.hypot(length*1.568*Math.sin(yaw),1.159*s*Math.cos(yaw)),depth=Math.hypot(length*1.568*Math.cos(yaw),1.159*s*Math.sin(yaw))
    ground.add(x-width,z-depth,x+width,z+depth,y+1.721*s)
  }
  for(const [id,p,yaw,s,col] of pack.carved??[]){
    const [x,y,z]=p
    if(s<1)sculpture(id,x,y,z,yaw,s,col)
    else if(x===0)sculpture(id,x,y,z,yaw,s,col,true)
    else sculpture(id,Math.sign(x)*26.351,y,-9.328,-Math.sign(x)*1.167,s,col)
  }
  for(const side of [-1,1]){
    const north=side<0
    crown(north,side*12)
    const tint=north?0x287b8e:0xcb8236
    ensemble('tail',north,0,4,0,0,83,side,1,1)
    const center=side*36.087
    ensemble('hall',north,center,4,-16.731,0,87)
    ground.add(center-6.746,-20.15,center+6.746,-13.338,9.875,null,false)
    const stop=(x,y,z,w,h,d)=>ground.cover.block(x,4+y,z,w,h,d)
    stop(center,3.922,-16.731,13.66,1.965,6.92)
    stop(center,-.018,-16.731,12.729,.611,5.634)
    stop(center,.511,-18.788,12.127,3.637,1.343)
    stop(center,.511,-17.509,3.293,1.425,1.694)
    for(const t of [-1,1]){
      stop(center+5.683*t,.56,-16.836,1.066,3.563,4.413)
      stop(center+2.1*t,.56,-14.59,.887,3.56,.952)
      stop(center+3.907*t,.56,-16.73,1.922,1.234,1.67)
    }
    city.occluders.push(center,6.44,-18.825,2.31,5.769,.562,1,0)
    city.smoke.push([center,5.868,-17.271,.626])
    for(let i=0;i<20;i++){
      const q=(i+.5)/20
      const theta=q*4.465*Math.PI+.44
      const z=-9.61-.47*Math.cos(theta)-.79*(1.-q)**16
      const x=side*(27.24+19.81*q)
      ground.add(x-.57,z-.91,x+.57,z+.91,5.886+.473*Math.sin(theta)-.371*q)
    }
    fire(north,side*44.879,4,-13.129,0,1.309,true)
    fire(north,side*28.472,4,-14.72,0,.996,true)
    for(const z of [-33.63,-67.393]){
      sculpture('head',side*48.18,4,z,side*Math.PI*.5,1.102,tint)
      for(const j of [-1,1])fire(north,side*48.156,4,z+3.11*j,side*Math.PI*.5,1.232,j===side)
    }
    for(const dx of [11.13,33.282]){
      const x=side*dx
      sculpture('head',x,4,-89.419,Math.PI,1.118,tint)
      for(const j of [-1,1])fire(north,x+3.12*j,4,-89.517,Math.PI,1.228,j!==side)
    }
  }
}
