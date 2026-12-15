// A cloud layer 339–555 m overhead takes a very long time to cross a
// pixel when rays are tracked in the wind's frame. Store the last survey
// in its original angular coordinates. The view reconstructs parallax
// from the moving eye at the moment of shading, including in the lake.
// The sun, clear sky, projection of a cloud shadow and local haze are
// always evaluated live. No image from the player's camera is cached.
const {min,max,hypot,abs}=Math
export function skySurvey(){
  let x,y,z,t,ux,uz,warp,phase=0
  return (frame,camera,time,continuous,cache,seq)=>{
    const c=camera.position,m=camera.matrix
    // Must match skyHeading and stormFlow in frame.wgsl.
    const r=hypot(m[3],m[11])
    const a=r>.00001?m[3]/r:0,b=r>.00001?m[11]/r:-1
    const q=min(1,max(0,(r-.143)/.694)),curve=.639*q*q*(3-2*q)
    const cut=!continuous||t===undefined||time<t||time-t>1.
    if(cut){x=c.x;y=c.y;z=c.z;t=time;ux=a;uz=b;warp=curve}
    const dt=time-t
    const dx=c.x-x-4.271*dt,dy=c.y-y,dz=c.z-z+.133*dt
    // A turn changes the sampling density across the hemisphere. Keep
    // the densest longitudes near the lens, even in a vertical dive.
    const motion=hypot(dx,1.34*dy,dz)
    const turn=1-(a*ux+b*uz)
    const fresh=cut||!cache||dt>=.252||motion>min(8.86,.0228*max(45,407-c.y))||
        turn*max(curve,warp)>.021||abs(curve-warp)>.074
    if(!cache)phase=seq%256
    else if(fresh)phase=(phase+1)%256
    frame[292]=ux;frame[293]=uz;frame[294]=warp;frame[295]=fresh?1:0
    frame[296]=dx;frame[297]=dy;frame[298]=dz;frame[299]=phase
    if(fresh){
      x=c.x;y=c.y;z=c.z;t=time;ux=a;uz=b;warp=curve
    }
    return fresh
  }
}
