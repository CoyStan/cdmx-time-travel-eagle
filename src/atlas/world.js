export const stops=[
 ['Venice',1600,'The Grand Canal · Rialto',45.438,12.336,0x347979],
 ['London',1610,'The Thames · Old London Bridge',51.508,-.087,0x354f51],
 ['Agra',1640,'The Yamuna · Taj Mahal under construction',27.175,78.042,0x587060],
 ['Isfahan',1640,'The royal square · Safavid Persia',32.657,51.678,0x327274],
 ['Tenochtitlan',1519,'Lake Texcoco · The sacred precinct',19.435,-99.132,0x3d7672]
]
export function build(k) {
 const london=k===1,india=k===2,persia=k===3,lake=k===4,east=india||persia
 let seed=stops[k][1]
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const fog=london?0xb3b7b2:east?0xffd5a4:0xf2d2af
 const batches=[],colliders=[]
 function put(shape,x,y,z,w,h,d,c,rot=0){
  batches.push([shape,x,y,z,w,h,d,c,rot])
  if(shape!=='range'&&h+y>3&&h>1.3)colliders.push([x,z,w*.5+1.45,d*.5+1.45,h+y])
 }
 const box=(...a)=>put('box',...a),col=(x,y,z,w,h,c)=>put('pillar',x,y,z,w,h,w,c)
 const cream=0xe7d4ae,white=0xfff2db,red=0x974637,wood=0x50352a,ink=0x293435,blue=0x238788
 const quay=0xb29270,green=0x50643a
 function tree(x,z,y=1.1){
  const h=3+rnd()*5
  col(x,y,z,.28,h,wood)
  put('ball',x,y+h*.38,z,east?1.8:4,h,east?1.8:4,rnd()<.5?0x354f37:green)
 }
 function minaret(x,z,h,c,y=1){
  col(x,y,z,3,h,c)
  for(const t of [.32,.65,.95]){col(x,y+t*h,z,3.8,.5,cream);col(x,y+t*h-.3,z,3.6,.28,wood)}
  col(x,y+h,z,2.3,2,c);put('dome',x,y+h+1,z,3,2.7,3,persia?blue:white);col(x,y+h+3,z,.17,2,0xba883c)
 }
 function home(x,z,w,h,d,detail){
  const c=lake?cream:east?[0xc29061,0xcf996c,0xdeaf76][Math.floor(rnd()*3)]:london?[0xa67e61,0xd2bc9e,0x926452][Math.floor(rnd()*3)]:[0xdfa570,0xe7c5a5,0xcc7660,0xdfb57a,0xddd6c1][Math.floor(rnd()*5)]
  box(x,1,z,w,h,d,c)
  box(x,h+.9,z,w+.45,.45,d+.45,cream)
  if(!east&&!lake)put('roof',x,h+1.3,z,w+.7,london?4:2.4,d+.7,london?0x454049:rnd()<.5?0x9c432a:0xb45c3d)
  if(!detail)return
  const sign=x>0?-1:1,front=x+sign*(w/2+.04)
  if(!lake&&!east)box(x+w*.28,h+1,z+1,1,4,1,red)
  for(let j=1.4;j<h-.6;j+=3.2){
   box(front,j-.3,z,.4,.23,d,london?wood:cream)
   for(let i=-d/2+1.25;i<d/2-.5;i+=2.3){
    box(front,j,z+i,.16,1.94,1.12,rnd()<.065?0xffce78:ink)
    box(front+sign*.12,j,z+i,.18,.13,1.35,cream)
    if(london)box(front,j,z+i+1,.22,3.1,.18,wood)
    else if(!lake){box(front+sign*.18,j-.12,z+i,.64,.2,1.65,white);box(front,j+1.87,z+i,.22,.14,1.37,cream)}
   }
   for(let i=-w/2+1;i<w/2-.45;i+=2.3){
    box(x+i,j,z+d/2,.95,1.9,.15,ink)
    box(x+i,j-.1,z+d/2+.1,1.2,.17,.36,cream)
   }
  }
 }
 const bank=lake?42:london?54:east?51:24
 for(const side of [-1,1]){
  if(lake){
   for(let i=0;i<7;i++)for(let j=-8;j<=8;j++){
    const x=side*(bank+19+i*46),z=j*47
    box(x,-2,z,37,3,40,quay)
    if(Math.abs(z)<105&&i<3){
     for(let q=-1;q<=1;q++)for(let b=-1;b<=1;b++){
      if(q===0)tree(x,z+11*b)
      else home(x+q*10,z+11*b,8,3+rnd()*4,9,false)
     }
     box(x,1,z,6,.15,47,cream)
    }
   }
  }else box(side*(bank+167),-2,0,334,3,820,quay)
  box(side*bank,.8,0,1.4,.54,820,cream)
  for(let i=0;i<14;i++)for(let j=-23;j<=23;j++){
   const z=j*14+1,x=side*(bank+11+i*16)
   if(lake){
    if(Math.abs(z)>108||i>=8){
     if(Math.abs(x)-bank<310)home(side*(bank+12+Math.floor(i/2)*46+(i%2)*15),Math.round(z/47)*47+Math.sign(z%47)*9,11,4+rnd()*3,11,false)
    }
    continue
   }
   if(east&&Math.abs(z)<108&&i<(persia?4:7))continue
   if(!i&&Math.abs(z)<13)continue
   if(rnd()<.13){tree(x,z);continue}
   home(x,z,10+rnd()*4,(lake?3:east?5:9)+rnd()*(lake?3:east?6:11),11+rnd()*2.8,i<2&&Math.abs(j)<16)
  }
 }
 if(!east&&!lake){
  const n=london?13:1
  for(let j=0;j<=n;j++){
   const x=-bank+2*bank*j/n
   box(x,-1,0,2.6,7,10,quay)
  }
  for(let j=0;j<n;j++)for(let a=0;a<20;a++){
   const u=(a+.5)/20,x=-bank+2*bank*(j+u)/n
   const y=2+(london?3.8:6.8)*Math.sqrt(1-(2*u-1)**2)
   const roof=london?7:12-Math.abs(x)*.24
   box(x,y,0,bank*.103/n,Math.max(.3,roof-y),10,cream)
   box(x,roof,0,bank*.105/n,.38,11,white)
   if(!london&&a%2===0)for(const sign of [-1,1]){
    box(x,roof,sign*4,.58,3.5,.58,cream)
    box(x,roof+3.45,sign*4,4.95,.55,2.5,red)
    box(x,roof+.1,sign*4,4.85,.72,.22,cream)
    for(let n=-2;n<=2;n++)box(x+n,roof+.6,sign*4,.13,.67,.13,cream)
   }
  }
  if(london)for(let i=-6;i<=6;i++){
   const start=batches.length,solid=colliders.length
   home(i*8,0,7.9,8+rnd()*5,8,true)
   for(let j=start;j<batches.length;j++)batches[j][2]+=6.3
   for(let j=solid;j<colliders.length;j++)colliders[j][4]+=6.3
   for(const z of [-4.1,4.1])for(const x of [-3.6,0,3.6])box(i*8+x,7,z,.23,8,.23,wood)
  }
  else {box(0,11.5,0,11,6,8,white);box(0,11.6,4,4,4,.2,ink);put('roof',0,17.5,0,13,2,10,red)}
  for(const side of [-1,1]){
   const x=side*(bank+26),z=side*55-99,h=side>0?46:35
   box(x,1,z,8,h,8,london?quay:red);box(x,h,z,10,6,10,cream)
   for(let i=-1;i<=1;i++)box(x+i*2.6,h+1,z+5,1.5,4,.24,ink)
   put('spire',x,h+6,z,12,17,12,0x366359)
  }
 }
 if(east||lake){
  if(persia)box(0,-2,0,2*bank,3,820,0xc9a274)
  else box(0,-2,-20,2*bank,3,226,east?0xcfaa79:0xc1a983)
  if(india)for(let i=-5;i<=5;i++)for(const s of [-1,1]){
   box(s*33,1,i*16,38,.19,14,green)
   tree(s*19,i*16);tree(s*46,i*16)
  }
  if(india)box(0,1,32,7,.23,110,blue)
  if(lake){
   for(const side of [-1,1]){
    for(let i=0;i<2;i++){
     const x=side*29,z=36+i*30
     for(let j=0;j<4;j++)box(x,1+j*2,z,21-j*3,2,22-j*3,cream)
     box(x,9,z,9,5,10,red);put('roof',x,14,z,11,4,12,0xa9894d)
     box(x,9,z+5,3,4,.4,ink)
    }
    box(side*10,1,69,1,.22,76,red)
    for(let j=0;j<18;j++){
     const z=24+j*3.55,x=side*12
     col(x,1,z,.6,4,red);box(x,3,z,1.5,1,.22,cream)
    }
   }
   box(0,1,205,18,.5,238,quay)
   for(let i=0;i<8;i++)box(0,1+i*4,-25,70-i*6,4,60-i*5,cream)
   for(const s of [-1,1]){
    box(s*7,33,-25,12,10,14,white);box(s*7,42,-25,12.6,2,14.6,s<0?red:blue)
    for(let j=0;j<50;j++)box(s*6,1+j*.65,21-j*.78,10,.72,2,white)
   }
  }else{
   const stone=india?white:0xb98152
   box(0,1,-31,83,4,69,stone);box(0,5,-31,48,23,43,stone)
   for(const x of [-37,37])for(const z of [-60,-2])minaret(x,z,india?32:44,stone,5)
   col(0,27,-31,25,5,stone);put('dome',0,29,-31,28,india?18:24,28,india?white:blue)
   for(const x of [-18,18])for(const z of [-47,-15]){
    col(x,28,z,6,4,stone);put('dome',x,31,z,7,6,7,india?white:blue)
   }
   for(const x of [-19,-12,12,19])for(const y of [6,16]){
    box(x,y,-9.3,4,6,.5,wood);put('ball',x,y+4,-9.2,4,4,.6,wood)
   }
   box(0,5,-9,17,26,2,stone);box(0,5,-7.9,11,15,.4,ink)
   put('dome',0,14,-7.8,11,11,.6,ink)
   if(india){
    for(let i=0;i<=12;i++)col(-26+i*3,1,-4,.34,30+rnd()*13,wood)
    for(let j=0;j<10;j++)box(-8,4+j*3.75,-4,37,.23,.33,wood)
    for(let i=0;i<24;i++)box(-25+rnd()*20,1,2+rnd()*23,2.6,1+rnd()*2,2,white)
   }else{
    for(const s of [-1,1])for(let i=0;i<24;i++){
     box(s*54,1,86-i*8,9,9,8,quay);box(s*49.4,1,86-i*8,.36,6,4,ink)
     box(s*54,10,86-i*8,10,.65,8,blue)
    }
   }
  }
 }
 for(let i=0;i<45;i++){
  const x=(rnd()-.5)*bank*1.66,z=(east||lake?105:14)+rnd()*135
  if(persia||lake&&Math.abs(x)<11)continue
  const sail=london||(!lake&&i%6===0)
  put('ball',x,-.49,z,sail?3:1.4,1.28,sail?10:7,wood)
  box(x,.46,z,sail?2.2:.91,.14,sail?7:4.8,0xb78251)
  for(let j=-1;j<=1;j++)box(x,.63,z+j*1.3,sail?2.2:1.12,.09,.27,wood)
  if(!sail){col(x,.59,z+1.6,.37,.87,red);put('ball',x,1.4,z+1.6,.29,.36,.29,wood)}
  if(sail){col(x,.45,z,.15,9,wood);box(x+1.2,3,z,2.5,5,.13,i%3?cream:red)}
 }
 if(!east&&!lake)for(const side of [-1,1])for(let i=0;i<80;i++){
   const z=(rnd()-.5)*344,x=side*(bank+.8+rnd()*2.8)
   if(Math.abs(z)<7)continue
   const color=[red,wood,cream,0x384957][i%4]
   col(x,1.1,z,.46,1.32,color);put('ball',x,2.37,z,.33,.4,.33,0x92603e)
   if(i%3===0)col(x,2.65,z,.55,.13,wood)
   if(i%5===0){col(side*(bank-.9),0,z,.28,3.6,wood);col(side*(bank-.9),3.2,z,.3,.21,cream)}
  }
 if(persia){
  for(const side of [-1,1])for(let i=0;i<18;i++){
   const z=8+i*5,x=side*39
   tree(x,z);box(x-side*4,1,z,1,.09,5,blue)
   if(i%2===0){box(x-side*9,1,z,5,2,4,quay);put('roof',x-side*9,3,z,6,1.8,5,i%4?cream:red)}
  }
  for(const side of [-1,1]){
   const x=side*49,z=39
   box(x,1,z,17,20,23,quay);box(x-side*8.6,1,z,.46,14,10,ink)
   box(x-side*8.7,20,z,1,2,24,blue)
   if(side>0)put('dome',x,19,z,21,15,21,0xd5a252)
   else for(let j=0;j<7;j++)col(x+9,11,z-9+j*3,.53,9,wood)
  }
  for(let i=0;i<85;i++){
   const x=rnd()*58-29,z=rnd()*86
   col(x,1,z,.52,1.5,i%2?wood:red);put('ball',x,2.4,z,.37,.45,.37,quay)
  }
 }
 if(india||persia){
  for(let x=-24;x<=24;x+=2)col(x,27.8,-9,.28,1.33,stoneColor())
  function stoneColor(){return india?white:blue}
  if(india)for(const side of [-1,1])for(let i=0;i<6;i++){
   const x=side*(6+i*2)
   for(let j=0;j<12;j++)put('ball',x,1.14,2+j*7,1.28,.9,2,0x385733)
  }
  if(india)for(const z of [12,49,84])box(0,1.18,z,99,.12,1.55,blue)
  for(const x of [-8.5,8.5])box(x,5,-7.6,.47,26,.35,persia?blue:quay)
  for(const x of [-36,36])for(let i=0;i<8;i++)box(x,1+i*.5,6-i*.45,7,.5,4,cream)
 }
 if(lake||persia){
  put('range',0,-4,0,367,lake?135:89,361,0x535764)
  put('range',0,-4,0,423,lake?184:122,430,0x625867,1.46)
 }
 return {batches,colliders,fog,water:stops[k][5]}
}
