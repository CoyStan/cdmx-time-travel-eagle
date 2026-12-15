// Kitchen choreography. Hips stay on the mat. The upper torso leads
// each push, the eyes track the food, and the tool is positioned once
// for both arms. A low eagle interrupts a stroke partway through.
struct Work {
  tool:mat4x4f, job:u32, lean:f32, aim:f32, nod:f32,
  beat:f32, weight:f32, alert:f32, reach:f32
}
fn prepare(frame:mat4x4f,cue:Cue)->Work{
  let job=u32(-cue.task.x);
  let time=cue.action.z;
  let seed=cue.actor.y;
  let a=cue.actor.z;
  let alert=smoothstep(.03,.83,cue.action.y);
  let rhythm=time*(.886+.283*a)+seed;
  let ease=.5+.5*cos(rhythm*.943+1.788*sin(.612*rhythm));
  let watch=smoothstep(.632,.996,ease);
  let weight=(1.-alert)*(1.-.791*watch);
  var tilt=vec3f(0.);
  var center=vec3f(0.);
  var lean=.271;
  var nod=.421;
  var aim=0.;
  var reach=0.;
  var beat=0.;
  if(job==1u){
    // A slight incline, abrasion in the track, and two uninterrupted
    // hand contacts even as the worker glances up or stops the stroke.
    let phase=7.112*rhythm+.432*sin(rhythm*2.);
    let press=.5+.5*sin(phase+.273);
    let t=mix(-.374,-.084+.532*sin(phase),weight);
    let h=mill.z-t*mill.y+t*t*mill.w;
    center=vec3f(.011*sin(rhythm*3.4),h+.0447,mill.x+millLength*t);
    tilt=vec3f(.132*cos(phase)*weight,.033*cos(rhythm*2.98),.0023);
    lean=.512+.295*press*weight-.152*alert;
    nod=.445-.268*press*weight-.112*watch;
    aim=.032*cos(rhythm);
    beat=t;
    reach=.415+.027*t;
  }else if(job==2u){
    // A thin cake rests on one open palm. The other hand presses
    // and lifts, and together they turn it before the next pat.
    let phase=9.17*rhythm+.54*sin(2.14*rhythm);
    let press=.5+.5*sin(phase);
    beat=weight*press;
    let settle=.5+.5*sin(rhythm*1.772);
    center=vec3f(.022+.019*cos(phase*.5),.501+.079*settle-.041*weight*cos(phase)+.114*alert,.307+.071*settle-.094*alert);
    tilt=vec3f(.091-.109*sin(phase)*weight,.34*cos(2.397*rhythm),.216*sin(phase+.26)*weight+.13);
    lean=.246+.171*settle-.08*alert;
    aim=.061*cos(1.33*rhythm);
    nod=.441+.157*weight;
    reach=.142;
  }else if(job==3u){
    // The lower end of the spoon remains in the pot, including the
    // brief rest on its rim while watching a customer.
    let phase=4.136*rhythm+.932*sin(1.47*rhythm);
    let a=sin(phase)*weight;
    let b=cos(phase)*weight;
    let h=.057*(1.+cos(phase*.5))*(1.-.76*weight);
    let base=vec3f(-.039+a*.076,.369+h,.622+.067*b);
    let tangent=normalize(vec3f(-.292+.36*a,1.,-.749+.169*b));
    let x=normalize(cross(tangent,vec3f(0.,0.,1.)));
    let z=cross(x,tangent);
    let tool=frame*mat4x4f(vec4f(x,0.),vec4f(tangent,0.),vec4f(z,0.),vec4f(base+.127*tangent,1.));
    let pause=1.-weight;
    return Work(tool,job,.471+.093*b+.026*pause,.077*a,.437-.267*watch,b,weight,alert,.727);
  }else{
    let show=smoothstep(.24,.91,.5+.5*sin(rhythm*1.633));
    center=vec3f(.026*sin(rhythm),.366+.251*show+.059*alert,.311-.039*show-.078*alert);
    tilt=vec3f(.18*cos(rhythm),.32*sin(1.713*rhythm),.12*sin(2.64*rhythm));
    lean=.542-.368*show-.081*alert;
    aim=.29*cos(.873*rhythm)*show;
    nod=.496-.403*show;
    beat=show;
    reach=.452;
  }
  let tool=hinge(slide(frame,center),vec3f(0.),tilt);
  return Work(tool,job,lean,aim,nod,beat,weight,alert,reach);
}
fn kitchenHand(frame:mat4x4f,torso:mat4x4f,work:Work,
    joint:u32,model:u32,first:u32,side:f32){
  let x=normalize(frame[0].xyz);let y=normalize(frame[1].xyz);let z=normalize(frame[2].xyz);
  var point=vec3f(0.);
  var finger=z;
  var outside=x;
  if(work.job==1u){
    point=(work.tool*vec4f(.133*side,.057,.002,1.)).xyz;
    outside=y*side+x*.033;
    finger=z*.946-side*x*.292-y*(.26+.217*work.beat);
  }else if(work.job==2u){
    let lift=.033+.107*work.beat;
    let d=select(lift,-.021,side>0.);
    let height=normalize(work.tool[1].xyz);
    point=(work.tool*vec4f(side*.019,d,-.018,1.)).xyz;
    outside=-height+x*.137;
    finger=normalize(work.tool[2].xyz)*.921-x*side*.631+height*(.134+.52*work.beat);
  }else if(work.job==3u){
    if(side<0.){
      let grip=vec4f(-.031,.117,-.008,1.);
      point=(work.tool*grip).xyz;
      outside=normalize(work.tool[0].xyz)+y*.261;
      finger=z*.86+x*.42-y*.181;
    }else{
      point=(frame*vec4f(.227,.354+.043*work.beat+.144*work.alert,.262,1.)).xyz;
      outside=y*side+x*.281;
      finger=z*.66-y*.764-x*.227;
    }
  }else{
    point=(work.tool*vec4f(side*.083,-.048,.006,1.)).xyz;
    outside=-side*y*.847+x*.481;
    finger=z*.846-x*side*.544+y*(-.271+.421*work.beat);
  }
  palmSolve(frame,torso,joint,model,first,side,point,finger,outside);
}
