// Dimensions of Steps and Fenders in scripts/waterfront.py, metres.
// Apply the model transform to every part. The mass under the planks
// is closed to the body and lens. There is less than one spread foot
// of navigable air above the water under the three transverse beams.
export function timberLanding(space,x,y,z,a,w=1,h=1,d=1){
  const c=Math.cos(a),s=Math.sin(a)
  const member=(u,v,width,top,depth,kind='wall')=>{
    const xx=x+c*u*w+s*v*d,zz=z-s*u*w+c*v*d
    space.block(xx,y-.22*h,zz,width*w,(top+.22)*h,depth*d,a,kind)
  }
  member(0,1.031,3.635,.586,1.707)
  for(let j=-1;j<=1;j++){
    member(1.61*j,1.031,.236,.472,2.379)
    member(1.61*j,1.99,.241,j===0?1.465:1.412,.246,'post')
  }
  for(let j=0;j<5;j++)member(0,1.07-j*.257,1.791,.739+j*.23,.317)
  for(let j=0;j<2;j++)for(const side of [-1,1])member(.7*side,.39+j*.44,.164,1.28-j*.185,.191,'post')
}

export function timberFenders(space,x,y,z,a,w=1,h=1,d=1){
  const c=Math.cos(a),s=Math.sin(a)
  for(const side of [-1,1]){
    const u=1.95*w*side,v=.29*d
    space.block(x+c*u+s*v,y-.22*h,z-s*u+c*v,.341*w,((side<0?2.21:2.15)+.22)*h,.336*d,a,'post')
  }
  for(const t of [.48,1.21])space.block(x+.13*s*d,y+(t-.096)*h,z+.13*c*d,4.51*w,.192*h,.214*d,a,'wall')
}
