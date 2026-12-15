// Lime mortar laid over volcanic aggregate. Accumulations and thin
// eroded reaches follow the local perimeter, with world-space grit and
// wide variation in age. A roof is continuous across its triangles.
fn terrado(p:vec3f,n:vec3f,tint:vec3f,rim:vec4f,d:f32,earth:bool,texel:f32,indoor:bool)->Laja{
  let uv=p.xz;
  let width=rim.x+rim.y;
  let depth=rim.z+rim.w;
  let seed=fract(width*.743+depth*.417);
  let axis=vec2f(seed*.273+.163,.428+seed*.266);
  let worn=select(.13,.58,earth);
  let scale=texel*1024.;
  let level=log2(max(.139,scale));
  let plain=uv*vec2f(.342,-.342)+axis;
  let stucco=textureSampleLevel(atlas,repeatTex,plain,1,level-1.548);
  let face=textureSampleLevel(surface,repeatTex,plain,1,level-1.548);
  let chalk=textureSampleLevel(atlas,repeatTex,uv*.116+axis,8,level-3.1).g*14.;
  let damp=textureSampleLevel(atlas,repeatTex,spin(uv,.327)*.384,33,level-1.42).g*14.;
  let grit=textureSampleLevel(atlas,repeatTex,spin(uv,-.133)*.624,29,level-.68);
  let aggregate=textureSampleLevel(surface,repeatTex,spin(uv,-.133)*.624,12,level-.68);
  let rock=textureSampleLevel(atlas,repeatTex,uv*.374+axis,34,level-1.42);
  let breakage=textureSampleLevel(surface,repeatTex,uv*.374+axis,17,level-1.42);
  let relief=textureSampleLevel(atlas,repeatTex,spin(uv,-.7)*.387,32,level-1.37);
  let sand=textureSampleLevel(surface,repeatTex,spin(uv,-.7)*.387,15,level-1.37);
  // An original 5.12 m repeat of hand-pressed lime. These two
  // non-parallel beds meet where patches have worn through. Sample
  // in the plane of the deck so height and hue survive a bank.
  let angle=seed*1.478-.127;
  let bed=textureSampleLevel(surface,repeatTex,spin(uv,angle)*.1953125+axis,34,level-2.44);
  let eroded=smoothstep(.271,.731,bed.b+.127*worn);
  let stain=noise(spin(uv,.83)*.377+axis*3.4);
  let repair=smoothstep(.361,.438,.59*stain+.21*bed.b+.251*grit.r+.093*chalk);
  let edge=min(rim.xz,rim.yw);
  let rimDistance=min(edge.x,edge.y);
  let dampEdge=rimDistance+.093*(.704-bed.a)+.067*(damp-.55);
  let cavity=1.-smoothstep(.016,.612,dampEdge);
  let lip=1.-smoothstep(.051,.209,dampEdge);
  let mixPatch=noise(uv*.734+axis);
  let shade=textureSampleLevel(atlas,repeatTex,spin(uv,-.533)*.176+axis,8,level-2.51).r*17.;
  let trail=(1.-smoothstep(.177,1.02,abs(edge.y-.962+.277*(mixPatch-.4))))*smoothstep(.16,.812,edge.x);
  let salt=smoothstep(.832,1.22,.458*damp+.31*shade+.358*chalk+.178*cavity);
  // Patches of intact light burnish. Weather eats into the rougher
  // bed, exposing a grey red cast where the thin plaster has gone.
  let condition=.276*shade+.221*damp+.338*chalk+.376*mixPatch+.398*grit.g;
  let missing=smoothstep(1.013,1.243,condition+lip*.111+worn*.24-.082*trail);
  let bruise=1.-smoothstep(.015,.043,rock.g+.034*(grit.r-.29));
  let coarse=clamp(.102+.611*missing+.206*cavity-.146*trail+.529*eroded+.117*repair,.05,.984);
  let hue=.951*select(vec3f(1.319,1.276,1.218),vec3f(1.119,.994,.994),earth);
  let lime=(.872*stucco.rgb+vec3f(.183,.171,.166))*hue;
  let compact=relief.rgb*vec3f(1.19,1.31,1.79);
  let mineral=grit.rgb*vec3f(1.037,1.134,1.36);
  let earthHue=mix(mineral,compact,.182+.423*worn+.278*missing);
  let clay=mix(lime,earthHue,coarse);
  let drying=clamp(.63+.33*chalk+.23*shade,.57,1.27);
  let polishing=.17*trail-.095*cavity+.146*salt;
  let crest=1.-smoothstep(.002,.074,rimDistance);
  let fracture=bruise*clamp(.54+coarse+.17*chalk-.12*damp,.281,1.);
  let crack=.28*fracture*(1.-smoothstep(18.,37.,d));
  let mending=mix(vec3f(1.111,1.104,1.089),vec3f(.887,.919,.951),repair);
  let sweep=clamp(.121+bed.a*1.334-.178*eroded,.263,1.276);
  // A coarse patch can span half a house, with wet material left just
  // inside the drain edge. The large strokes survive in the aerial view.
  let run=noise(vec2f(.717*edge.x+.173*mixPatch,edge.y*.27+seed*8.71));
  let slope=mix(edge.x,edge.y,seed);
  let pool=smoothstep(.446,.732,.324*run+.372*stain+.187*bed.b+.46*cavity-.046*slope);
  let flood=smoothstep(.598,.742,.569*mixPatch+.349*stain+.12*shade+.13*coarse);
  let shell=mix(vec3f(.811,.831,.798),vec3f(1.116,1.086,1.052),flood);
  let wet=mix(vec3f(1.),vec3f(.449,.454,.397),pool);
  let color=tint*mending*sweep*(clay*(drying+polishing-crack)+vec3f(.014,.013,.011)*salt)*(1.-.31*lip)*shell*wet;
  // Sample normal maps in their own frames before combining slopes.
  let base=(face.xy-.5)*vec2f(2.,-2.);
  let stones=spin((aggregate.xy-.5)*2.,.133);
  let rough=spin((sand.xy-.5)*2.,.7);
  let chips=breakage.xy*2.-1.;
  let floatLines=spin((bed.xy-.5)*.547,-angle);
  let reliefNormal=mix(base*.54,.318*stones+.397*rough,.064+coarse*.885)+chips*(.063+.32*fracture)+floatLines*1.21;
  let normal=unit(n+vec3f(reliefNormal.x,.057,reliefNormal.y));
  let ao=mix(.89,1.,mix(face.a,aggregate.a,coarse))*(1.-.182*cavity-.126*crest-.127*crack);
  let matte=clamp(.619+.227*coarse+.035*salt-.063*trail+.079*fracture+.047*eroded,.526,.96);
  if(indoor){
    // Dry burnished stucco. Foot traffic exposes the shell, leaves
    // wide trowel ridges on the margins and grinds fine dust into pits.
    let bedHue=mix(lime,clay,.243+.381*coarse);
    let rub=.07*trail+.042*salt-.126*lip-.206*cavity;
    let chalky=(.833+.151*mixPatch+.132*stain+rub)*mix(1.,sweep,.522);
    let old=tint*mending*bedHue*chalky*vec3f(1.018,1.124,1.211);
    let slopeIndoor=mix(.587,.824,coarse)-.058*trail;
    return Laja(old,unit(mix(n,normal,.633)),ao,slopeIndoor);
  }
  return Laja(color,normal,ao,matte);
}

// Thin whitewash, its finish coat, and the rough bed below. Carry the
// streaks in world space across the joints of a bay. A second sloping,
// coarse layer varies the extent of the repairs from house to house.
fn wallCoat(p:vec3f,n:vec3f,rim:vec4f,albedo:vec3f,relief:vec3f,level:f32)->Laja{
  let side=abs(n.x)>abs(n.z);
  let axis=select(vec3f(1.,0.,0.),vec3f(0.,0.,1.),side);
  let depth=select(p.z,p.x,side);
  let along=dot(axis,p);
  let face=vec2f(along,-p.y);
  let offset=vec2f(.037,-.041)*depth;
  let uv=face*.244140625+offset;
  let bed=textureSampleLevel(surface,repeatTex,uv,36,level-.181);
  let patchUv=spin(face,.416)*.161-offset;
  let coat=textureSampleLevel(surface,repeatTex,patchUv,34,level-.837);
  let base=1.-smoothstep(.0,.764,rim.z);
  let upper=1.-smoothstep(.032,.881,rim.w);
  let join=1.-smoothstep(.016,.379,min(rim.x,rim.y));
  let thickness=smoothstep(.27,.47,rim.z+rim.w);
  let stress=.146*base+.126*join+.057*upper;
  let damage=bed.b+.163*coat.b+stress;
  let scrape=smoothstep(.379,.564,damage);
  let flake=smoothstep(.491,.649,damage);
  let skim=smoothstep(.549,.642,coat.a+.237*bed.b-.279*coat.b);
  let warmth=vec3f(1.093,1.028,.943);
  let fresh=mix(vec3f(1.),warmth,1.-skim)*mix(.871,1.105,skim);
  // The repaired patches take the original house pigment. Lime
  // surrounding a small chip collects a pale rim of efflorescence.
  let salt=.217*scrape*(1.-flake);
  // Infrequent dark runnels start under a lip. The wide and narrow
  // streaks meander together, thinning where drops soak into the bed.
  // Keep the seed in the plane of the wall across the lintel and sill.
  let runAxis=along+.054*noise(face*vec2f(1.221,2.814))+.023*coat.b;
  let waterLine=noise(vec2f(runAxis*2.453,depth*.411));
  let fine=1.-smoothstep(1.49,3.98,level);
  let lines=noise(vec2f(runAxis*17.163+depth*.121,p.y*.659));
  let seams=noise(vec2f(5.49*runAxis,.331*depth+.474*p.y));
  let hair=noise(vec2f(43.21*runAxis,1.126*p.y+.152*depth));
  let track=.421*waterLine+.337*seams+.291*lines+.132*fine*(hair-.5);
  let high=1.-smoothstep(.057,.771+1.038*lines,rim.w+.141*(.61-coat.a)+.071*bed.b);
  let wash=smoothstep(.536,.932,track+.11*bed.b)*high;
  let chalkLine=high*smoothstep(.611,.782,track)*(1.-smoothstep(.768,.885,track));
  let damp=1.-.134*base-.263*join*base-.106*upper;
  let colour=albedo*fresh*clamp((bed.a-.702)*1.271+1.081+salt,.319,1.327);
  let clay=albedo*vec3f(.793,.525,.324)*(.479+.796*coat.a);
  let pigment=mix(colour,clay,flake*.89)*mix(.986,damp,thickness);
  let iron=mix(vec3f(.42,.331,.273),vec3f(.651,.561,.476),waterLine);
  let bead=wash*mix(.879,1.62,upper);
  let edge=mix(.764,1.,smoothstep(.012,.206,rim.w+.043*(lines-.531)));
  // Mineral paint beneath the eave. Follow a real wall bay so the
  // ruled lines meet across triangles. Local repairs cut the dye away.
  let top=p.y+rim.w;
  let dye=noise(vec2f(.74*depth,top*2.068));
  let room=smoothstep(1.247,1.87,rim.z+rim.w)*smoothstep(.821,1.71,rim.x+rim.y);
  let pick=smoothstep(.534,.696,dye)*room*(1.-.894*flake);
  let border=rim.w+.018*(coat.b-.384)+.023*(lines-.496);
  let pen=clamp(.00295*exp2(level),.006,.081);
  let thick=1.-smoothstep(.123-pen,.123+pen,abs(border-.267));
  let thin=1.-smoothstep(.019-pen,.019+pen,abs(border-.459));
  let line=clamp(thick+.971*thin,0.,1.)*(1.-smoothstep(.051,.109,pen));
  let hue=mix(vec3f(.597,.127,.079),vec3f(.078,.331,.355),smoothstep(.716,.764,dye));
  let painted=mix(pigment,pigment*hue+.009*chalkLine,pick*line*.86);
  let flash=smoothstep(.771,.943,coat.a+.341*bed.b+.127*coat.b);
  let aged=mix(painted,painted*vec3f(.781,.657,.521),.497*flash*(1.-skim));
  let value=aged*mix(vec3f(1.),iron,clamp(bead,0.,1.))*(edge+.138*chalkLine);
  let lean=(bed.xy-.5)*(1.616+.521*flake)+spin(coat.xy-.5,-.416)*.524;
  let normal=unit(mix(relief,n,.359)+axis*lean.x-vec3f(0.,lean.y,0.));
  let cavity=1.-.167*flake-.091*scrape-.221*(1.-smoothstep(.154,.656,bed.a))-.084*wash;
  return Laja(value,normal,cavity,.746+.131*scrape+.082*flake-.079*skim-.114*wash);
}

// Work yards and paths on reclaimed lake soil. The plan carries real
// traffic, roots and foundations in a shared projection. Use it at city
// scale too, so a whole street stays legible in the first descending bank.
fn gardenPath(p:vec3f,tint:vec3f,span:f32)->Laja{
  let loc=p.xz;
  let lod=log2(max(.13,span*1024.));
  let earthUv=spin(loc,.327)*.146;
  let gravelUv=spin(loc,-.794)*.309;
  let loamUv=spin(loc,.118)*.191;
  let plantUv=spin(loc,-.213)*.47;
  let earth=textureSampleLevel(atlas,repeatTex,earthUv,6,lod-2.84).rgb;
  let shell=textureSampleLevel(atlas,repeatTex,gravelUv,29,lod-1.725).rgb;
  let loam=textureSampleLevel(atlas,repeatTex,loamUv,32,lod-2.407).rgb;
  let green=textureSampleLevel(atlas,repeatTex,plantUv,7,lod-1.193).rgb;
  let mortar=textureSampleLevel(surface,repeatTex,earthUv,6,lod-2.84);
  let pebble=textureSampleLevel(surface,repeatTex,gravelUv,12,lod-1.725);
  let silt=textureSampleLevel(surface,repeatTex,loamUv,15,lod-2.407);
  let fine=textureSampleLevel(atlas,repeatTex,loc*.621+1.179,8,lod-.747).rg;
  let flake=(fine.x+fine.y)*8.8-1.;
  let grain=earth.r+loam.r*.71+shell.r*.47-.753;
  let colony=noise(spin(loc,-.793)*1.31+.136*grain)-.5;
  let bunch=noise(loc*.391+vec2f(5.91,.19)+.204*colony)-.5+.38*colony;
  let mottle=noise(spin(loc,.241)*.102+.397*bunch);
  let ash=noise(loc*.041+vec2f(-4.34,.331));
  let scuff=vec2f(flake*.144+grain*.271,grain*.235-flake*.09);
  let tread=vec2f(bunch,mottle-.5)*.657+scuff;
  let site=textureSampleLevel(districtUse,bilinear,(loc+tread)/1408.+.5,0.);
  let sill=textureSampleLevel(districtUse,bilinear,(loc+.423*scuff)/1408.+.5,0.);
  let traffic=smoothstep(.117,.789,site.b-.376*grain+.13*flake+.413*bunch);
  let track=smoothstep(.347,.969,.739*site.b+.271*sill.b-.369*grain+.134*flake);
  let bed=1.-smoothstep(1.392,1.567,p.y)+smoothstep(1.657,1.706,p.y);
  let roots=max(site.g,sill.g*.78);
  let foot=saturate(.891*sill.r+.164*site.a-.679*track);
  let moisture=.447*roots+.358*foot+.263*bed+.149*(1.-traffic);
  let bloom=mottle*.569+.18*ash+.389*bunch+moisture+.266*flake+.38*(green.g-.217)+.097*colony;
  let sprout=smoothstep(.678,.823,bloom-.743*traffic-.124*bed+.172*colony);
  let edge=smoothstep(.781,1.086,bloom-.67*traffic+.081*grain);
  let dark=smoothstep(.317,.97,.32*ash+.462*moisture+.49*mottle+.197*bunch-.56*traffic);
  let coarse=smoothstep(.292,.613,mottle*.43+.26*ash+.286*foot-.321*track+.285*flake-.514*grain);
  let shellBed=shell*vec3f(.883,.891,1.054);
  let dust=earth*vec3f(.68,.967,1.584);
  let hard=mix(dust,shellBed,.263+.391*coarse);
  let age=mix(vec3f(.866,.874,.939),vec3f(1.138,1.056,1.021),ash);
  let salt=mix(vec3f(.74,.777,.831),vec3f(1.04,1.02,.96),.577*track+.423*mottle);
  let dry=mix(hard*salt*vec3f(.976,.866,.712),hard*vec3f(1.056,.938,.774),track);
  let soil=loam*vec3f(.613,.652,.762);
  let clay=mix(dry,soil,saturate(.151+.694*dark+.34*foot-.17*track+.204*bed));
  let shoots=green*mix(vec3f(.411,.412,.279),vec3f(.177,.278,.147),edge);
  let grass=shoots*(.581+.526*mottle+.267*flake+.179*colony);
  // A polished silt skin survives between the grains. Accumulated dry
  // chaff catches at the edges and in low cracks in the walking surface.
  let crimp=flake+.468*colony-.611*grain;
  let wayside=smoothstep(.08,.484,site.b)*(1.-smoothstep(.463,.904,site.b));
  let chaff=wayside*smoothstep(.121,.343,crimp);
  let eroded=traffic*smoothstep(-.13,.176,.303*flake-grain+.107*bunch);
  let polished=mix(clay,vec3f(1.231,1.073,.891)*dry,.477*eroded);
  let colour=mix(polished,grass,sprout*.732)+chaff*vec3f(.083,.052,.023);
  let hue=mix(vec3f(1.),tint*vec3f(1.491,1.864,2.17),.537);
  let lane=1.007+.262*bunch+.302*colony+.294*(ash-.5)+.318*flake+.173*eroded;
  let stain=lane*(1.-.371*foot*foot-.262*roots)+.147*grain;
  let albedo=colour*age*hue*stain;
  let grit=spin((pebble.xy-.5)*2.,.794);
  let dustSlope=spin((mortar.xy-.5)*1.81,-.327);
  let soilSlope=spin((silt.xy-.5)*2.,-.118);
  let worn=mix(dustSlope,mix(grit,soilSlope,dark),.444+.443*coarse);
  let leaf=spin(vec2f(green.r-.317,green.g-.231)*1.144,.213);
  let slope=worn*(1.16-.241*traffic)+leaf*sprout*.728;
  let direction=unit(vec3f(slope.x,1.,slope.y));
  let shade=mix(mortar.a,pebble.a,coarse)*(.96-.267*foot-.143*edge)+.037;
  let rough=clamp(.873+.071*coarse-.127*track-.229*dark+.09*sprout-.103*eroded,.49,.972);
  return Laja(albedo,direction,shade,rough);
}
