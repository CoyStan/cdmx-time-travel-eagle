// Horizontal gaze has a blind arc at the nape. Crossing the branch cut
// of atan2 must not make a person spin their head through the whole arc
// in one frame. Hold the first shoulder until the bird can be seen on
// the other side. Eyes finish the motion in the joint shader.
export function attend(p,yaw,elevation,dt){
  if(dt<=0)return
  const {min,max,abs,sign}=Math
  const direction=abs(yaw)>2.216&&yaw*p.look<0&&abs(p.look)>.153?sign(p.look):sign(yaw)
  const reach=(1.12+.199*p.risk)*p.attend
  const aim=direction*min(abs(yaw)*p.attend,reach)
  const up=min(.976,max(-.633,elevation))*p.attend
  const urgency=p.disturbance
  const rate=3.51+1.81*p.risk+1.12*urgency
  const k=12.9+5.1*p.risk+2.4*urgency
  // Critically damped tracking, with finite yaw and elevation speeds.
  // Closed form even at the slower simulation rate.
  const decay=Math.exp(-k*dt)
  const x=p.look-aim,y=p.pitch-up
  const dx=(p.gazeRate||0)+k*x,dy=(p.nodRate||0)+k*y
  const w=((x+dt*dx)*decay-x)/dt,h=((y+dt*dy)*decay-y)/dt
  const scale=min(1,rate/Math.sqrt(.000001+w*w+h*h))
  p.look+=w*scale*dt;p.pitch+=h*scale*dt
  p.gazeRate=((p.gazeRate||0)-dt*k*dx)*decay*scale
  p.nodRate=((p.nodRate||0)-dt*k*dy)*decay*scale
}
