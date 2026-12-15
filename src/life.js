// The people and trade routes are generated once. Only the local occupants are
// streamed into GPU batches each frame. All coordinates are metres, +Z forward.
// Context for cargo, dress and trade, with artistic license for colours and layout:
// https://www.noticonquista.unam.mx/amoxtli/1890/1890
// https://elmirador.sct.gob.mx/sobre-ruedas/la-evolucion-de-los-transportes-en-la-ciudad-de-mexico-i
import * as THREE from 'three';

const TAU = 2 * Math.PI;
const ground = 1.6;
const linen = 0xe5d5b8, straw = 0xb38c59, wood = 0x89694f, hair = 0x201917;
const skin = 0x91533b, dye = -1;
const paints = [
  0xdbcdad, 0xd6cdb9, 0xb09b77, 0xeee4ce, 0xb89a75, 0x963c28, 0xa97947,
  0x7d3328, 0x764531, 0x466466, 0x394f56, 0xaf6c41, 0xc6b69e, 0xe4dbc7,
].map(c => new THREE.Color(c));
const cache = new Map();
function color(c) {
  if (!cache.has(c)) cache.set(c, new THREE.Color(c));
  return cache.get(c);
}
function seedRandom(seed) {
  return () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
}

// The atlas is generated locally. Every tile has its own weave, grain, seams
// and relief. The optional second wood sample is the city's packaged timber.
function textiles() {
  if(typeof document==='undefined')return new THREE.Texture();
  const r=seedRandom(4852), d=512, size=d*3;
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=size;
  const ctx=sheet.getContext('2d');
  for(let index=0;index<9;index++) {
    ctx.save();
    ctx.translate(index%3*d,Math.floor(index/3)*d);
    ctx.beginPath();ctx.rect(0,0,d,d);ctx.clip();
    ctx.fillStyle='#f5f2e9';ctx.fillRect(0,0,d,d);
    if(index===0) {
      // Herringbone reed work.
      for(let y=0;y<d;y+=8)for(let x=0;x<d;x+=8) {
        const even=(x/8+y/8)%4<2;
        const grad=ctx.createLinearGradient(x,y,x+(even?8:0),y+(even?0:8));
        grad.addColorStop(0,'#937959');grad.addColorStop(.42,'#fffbeb');
        grad.addColorStop(1,'#cba771');
        ctx.fillStyle=grad;ctx.fillRect(x,y,8,8);
      }
    } else if(index===1 || index===4) {
      for(let i=0;i<1250;i++){
        const x=r()*d,wide=1+r()*(index===1?2.5:.58);
        const slope=index===1?7:18;
        ctx.strokeStyle='rgba(46,29,21,'+r()*.33+')';ctx.lineWidth=wide;
        ctx.beginPath();ctx.moveTo(x,0);
        for(let j=0;j<=16;j++){
          const t=j/16;
          ctx.lineTo(x+slope*Math.sin(t*4+x*.038)+r(),t*d);
        }
        ctx.stroke();
      }
    } else if(index!==8){
      for(let j=0;j<d;j+=3){
        ctx.fillStyle='rgba(50,37,24,'+(.04+.13*r())+')';
        ctx.fillRect(j,0,1,d);ctx.fillRect(0,j,d,1);
      }
      if(index===2||index===5||index===6)for(const sign of [-1,1]){
        ctx.save();if(sign<0){ctx.translate(0,512);ctx.scale(1,-1);}
        ctx.fillStyle=index===6?'#47301e':'#793f23';
        for (const [y,h] of [[7,6],[17,3],[73,4],[81,2]])ctx.fillRect(0,y,512,h);
        ctx.lineWidth=5;ctx.strokeStyle='#995231';
        for(let i=0;i<8;i++){
          const x=i*64;
          ctx.beginPath();
          if(index===5) {
            ctx.moveTo(x,65);ctx.lineTo(x+14,65);ctx.lineTo(x+14,48);ctx.lineTo(x+29,48);
            ctx.lineTo(x+29,28);ctx.lineTo(x+55,28);ctx.lineTo(x+55,65);ctx.lineTo(x+42,65);ctx.lineTo(x+42,43);
          } else {
            ctx.moveTo(x,47);ctx.lineTo(x+32,25);ctx.lineTo(x+64,47);
            ctx.lineTo(x+32,67);ctx.lineTo(x,47);
          }
          ctx.stroke();
          if(index!==5)ctx.fillRect(x+25,41,14,12);
        }
        ctx.restore();
      }
      if(index===5 || index===7) for(let x=0;x<d;x+=64) {
        ctx.fillStyle='#361e154f';ctx.fillRect(x+5,0,8,d);ctx.fillRect(x+17,0,3,d);
      }
    }
    // Sweat, dust and sun bleaching are mottled over several spatial scales.
    if(index!==8)for(const layers of [5,10,33,72]) {
      const tile=document.createElement('canvas');tile.width=tile.height=layers;
      const q=tile.getContext('2d');
      for(let i=0;i<layers*layers;i++) {
        q.fillStyle='rgba(67,41,24,'+Math.pow(r(),4)*.32+')';q.fillRect(i%layers,i/layers|0,1,1);
      }
      ctx.drawImage(tile,0,0,d,d);
    }
    ctx.restore();
  }
  const raw=ctx.getImageData(0,0,size,size);
  for(let i=0;i<raw.data.length;i+=4){
    const shade=(r()-.46)*38;
    for(let j=0;j<3;j++)raw.data[i+j]+=shade;
  }
  ctx.putImageData(raw,0,0);
  const map=new THREE.CanvasTexture(sheet);
  map.anisotropy=8;
  // Wood grain running fore and aft along the dugout.
  const image=new Image();
  image.onload=()=>{
    ctx.save();ctx.translate(d*2,0);ctx.rotate(Math.PI*.5);
    ctx.filter='grayscale(90%) contrast(123%) brightness(160%)';ctx.globalAlpha=.56;
    ctx.drawImage(image,0,0,d,d);ctx.restore();map.needsUpdate=true;
  };
  image.src=window.localScenery?.rough_wood??(import.meta.env.BASE_URL+'env/rough_wood.jpg');
  return map;
}

// A small indexed lathe and sweep builder. The final two attributes select
// animation joints and which faces inherit the individual merchant's cloth dye.
class Shape {
  positions = []; colors = []; uv = []; joints = []; index = []; seams = [];
  joint = 0;
  vertex(x, y, z, c, light = 1, tile = -1, u = 0, v = 0) {
    const i = this.positions.length / 3;
    this.positions.push(x, y, z);
    const col = color(c === dye ? 0xffffff : c);
    this.colors.push(col.r * light, col.g * light, col.b * light);
    this.joints.push(this.joint, c === dye ? 1 : 0);
    if (tile < 0) this.uv.push(.832,.153);
    else this.uv.push((tile%3+.013+.974*u)/3,1-(Math.floor(tile/3)+.013+.974*(1-v))/3);
    return i;
  }
  quad(a,b,c,d) { this.index.push(a,b,d,b,c,d); }
  finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('joint', new THREE.Float32BufferAttribute(this.joints, 2));
    geo.setIndex(this.index);
    geo.computeVertexNormals();
    // Duplicate vertices at UV seams must share the same normal. Otherwise a
    // directional light draws a vertical crease down the middle of each face.
    const normal=geo.attributes.normal;
    const a=new THREE.Vector3(), b=new THREE.Vector3();
    for (let i=0;i<this.seams.length;i+=2) {
      const u=this.seams[i],v=this.seams[i+1];
      a.fromBufferAttribute(normal,u).add(b.fromBufferAttribute(normal,v)).normalize();
      normal.setXYZ(u,a.x,a.y,a.z);
      normal.setXYZ(v,a.x,a.y,a.z);
    }
    return geo;
  }
  // Each ring is [height, X radius, Z radius, Z offset, shade, X offset].
  lathe(x,z, rings, c, sides=8, tile=-1, sculpt=null) {
    let prev;
    for (let j=0; j<rings.length; j++) {
      const [y,rx,rz=rx,dz=0,light=1,dx=0] = rings[j], start = this.positions.length / 3;
      for (let i=0; i <= sides; i++) {
        const a = TAU * i / sides;
        let xx=x+dx+rx*Math.sin(a),zz=z+dz+rz*Math.cos(a),yy=y,value=light;
        if(sculpt)[xx,yy,zz,value]=sculpt(xx,y,zz,light,a,j/(rings.length-1));
        this.vertex(xx,yy,zz,c,value,tile,i/sides,j/(rings.length-1));
        if (j && i) this.quad(prev+i-1, prev+i, start+i, start+i-1);
      }
      this.seams.push(start,start+sides);
      prev = start;
    }
  }
  orb(x,y,z,rx,ry,rz,c, n=6) {
    if(n>=7){
      this.lathe(x,z,Array.from({length:8},(_,i)=>{
        const a=i*Math.PI/7;
        const r=Math.max(.0005,Math.sin(a));
        return [y-ry*Math.cos(a),rx*r,rz*r,0,.84-.16*Math.cos(a)];
      }),c,n);
      return;
    }
    this.lathe(x,z, [[y-ry,.001,.001,0,.51],[y-.2*ry,rx,rz,0,.8],
      [y+.56*ry,rx*.84,rz*.84],[y+ry,.001]], c, n);
  }
  // Tapered pole or rope.
  bar(ax,ay,az, bx,by,bz, r, c, n=5, end=r, tile=1) {
    const start=this.positions.length/3;
    this.seams.push(start,start+n*2,start+1,start+n*2+1);
    const axis = new THREE.Vector3(bx-ax,by-ay,bz-az).normalize();
    const t = new THREE.Vector3().crossVectors(axis, Math.abs(axis.y) > .9 ?
      new THREE.Vector3(1,0,0) : new THREE.Vector3(0,1,0)).normalize();
    const b = new THREE.Vector3().crossVectors(axis,t);
    for (let i=0; i<=n; i++) {
      const a=TAU*i/n, l=Math.cos(a), k=Math.sin(a);
      const x=t.x*l+b.x*k, y=t.y*l+b.y*k, z=t.z*l+b.z*k;
      const j = this.vertex(ax+r*x,ay+r*y,az+r*z,c,.84,tile,i/n,0);
      this.vertex(bx+end*x,by+end*y,bz+end*z,c,1,tile,i/n,1);
      if (i) this.quad(j-2,j,j+1,j-1);
    }
  }
  box(x,y,z, w,h,d, c, tile=-1) {
    for (let a=0; a<3; a++) for (let s=-1; s<=1; s+=2) {
      const first = this.positions.length/3;
      for (const [u,v] of [[0,0],[1,0],[1,1],[0,1]]) {
        const scale = [0,0,0];
        scale[a]=s;
        scale[(a+1)%3]=(u*2-1)*s;
        scale[(a+2)%3]=v*2-1;
        this.vertex(x+w*.5*scale[0],y+h*.5*scale[1],z+d*.5*scale[2],c,.83+.17*scale[1],tile,u,v);
      }
      this.quad(first,first+1,first+2,first+3);
    }
  }
}

function basket(g,x,y,z,r,h, n=15) {
  g.lathe(x,z, [
    [y,r*.77,r*.77,0,.29],[y+h*.19,r*.846],[y+h*.86,r],[y+h*.9,r*1.04],[y+h,r],
    [y+h,r*.87,r*.87,0,.7],[y+h*.7,.001,.001,0,.12]
  ], straw,n,0);
  if(n>10)for(const dy of [.289,.824]) {
    const rad=r*(.823+dy*.235);
    g.lathe(x,z,[[y+h*dy,rad-.019],[y+h*dy+.004,rad],[y+h*dy+.014,rad],[y+h*dy+.018,rad-.016]],
      0x7b562d,n,0);
  }
}
function urn(g,x,y,z,r,c,fine=true) {
  const rows=[[0,.51,.28],[.056,.63,.53],[.223,.795,.74],[.437,.92,.82],[.714,.993,.89],
    [.86,1,1],[1.1,.974,1],[1.34,.859,1],[1.518,.661,1],[1.644,.446,.86],[1.773,.362,.86],
    [1.947,.341,.82],[1.992,.426,.94],[2.039,.437,.89],[2.067,.397,.93],[2.067,.298,.37],[1.825,.001,.061]];
  g.lathe(x,z,(fine?rows:rows.filter((_,i)=>i%2===0)).map(([t,w,l])=>[y+t*r,w*r,w*r,0,l]),c,fine?18:8,6);
  if(fine)g.lathe(x,z,[[y+.721*r,r],[y+.859*r,r*1.01],[y+r,r*1.002]],0xd0a673,18,5);
}
function harvest(g,x,y,z, r, type, random, sparse) {
  const c = [0xb33e21,0xd7a647,0x728634,0xc87937,0x526032,0xd7be87][type];
  basket(g,x,y,z,r,r*.87, sparse?7:14);
  const count = sparse ? 6 : 14;
  for (let i=0; i<count; i++) {
    const t = i*2.4, a = r*.75*Math.sqrt(i/count);
    const xx=x+a*Math.sin(t), zz=z+a*Math.cos(t), yy=y+1.19*r-a*.47;
    const rad = r*(.217+.105*random());
    if (type===4) {
      const h=.24+.27*random();
      for(let j=0;j<=6;j++) {
        const q=j/6,a=Math.sin(q*Math.PI)*.071;
        const k=g.vertex(xx+a*Math.cos(t)+.356*q*Math.sin(t),yy+.63*h*Math.sin(q*2)-.134*(1-q),
          zz-a*Math.sin(t)+.37*Math.cos(t)*q,i%2?c:0x88924b,.35+q*.65,3,0,q);
        g.vertex(xx-a*Math.cos(t)+.356*q*Math.sin(t),yy+.68*h*Math.sin(q*2)-.134*(1-q),
          zz+a*Math.sin(t)+.37*Math.cos(t)*q,i%2?c:0x88924b,.45+q*.55,3,1,q);
        if(j)g.quad(k-2,k-1,k+1,k);
      }
    } else if (sparse) {
      g.lathe(xx,zz, [[yy-rad,.001],[yy,rad],[yy+rad,.001]],c,4);
    } else {
      const h=type===1?rad*1.75:rad;
      g.orb(xx,yy,zz,rad,h,rad,c,7);
      if(type!==1)g.bar(xx,yy+h*.83,zz,xx+.01,yy+h*1.17,zz,.007,0x55612a,5);
    }
  }
}

// Sculpted in metres. Profile rings are displaced around the facial landmarks,
// with separate eyelids, brows, ears, hairline and tied or twisted hair.
function portrait(g,brown,lod,style,woman) {
  const fine=lod===0,n=fine?30:lod===1?12:7;
  const dense=lod<=1, tied=woman||style===2||style===4;
  const f=woman ? .925:1;
  const face=[
    [1.454,.012,.024,.054,.44],[1.463,.035,.05,.043,.65],
    [1.482,.058,.073,.022,.82],[1.5,.069,.088,.011,.94],
    [1.518,.076,.094,.006],[1.531,.081,.099,.002],[1.544,.085,.104,-.002],
    [1.552,.088,.105,-.003],[1.565,.088,.103,-.004],[1.578,.087,.102,-.004],
    [1.591,.086,.105,-.004],[1.609,.087,.103,-.005],[1.623,.087,.10,-.006],
    [1.645,.084,.094,-.008],[1.671,.067,.079,-.01],[1.697,.031,.049,-.01],
    [1.705,.001]
  ];
  const near=(x,y)=>Math.exp(-x*x-y*y);
  g.joint=4;
  g.lathe(0,0,fine?face:face.filter((_,i)=>i%4===0),brown,n,8,
    (x,y,z,l,a)=>{
      const X=Math.abs(x), front=Math.max(0,Math.cos(a));
      const socket=near((X-.036)/.021,(y-1.567)/.014);
      const nose=near(x/.015,(y-1.542)/.031);
      const cheeks=near((X-.049)/.035,(y-1.539)/.023);
      const muzzle=near(x/.039,(y-1.5)/.021);
      const brow=near((X-.037)/.025,(y-1.589)/.014);
      const temple=near((X-.069)/.024,(y-1.578)/.042);
      return [x*f,y,z+front*(-.008*socket+.022*nose+.006*cheeks+.007*muzzle+.005*brow),
        l*(.72+.29*front)*(1-.54*socket-.21*muzzle-.21*temple-.12*brow+.098*cheeks)];
    });
  if(dense) {
    for(const s of [-1,1]) {
      g.orb(s*.084*f,1.55,-.002,.014,.031,.017,brown,fine?8:4);
      if(fine) {
        g.orb(s*.095*f,1.552,-.001,.005,.017,.01,0x6a3a2b,5);
        // Almond-shaped lids with muted sclera and a dark iris.
        for(let i=0;i<=16;i++) {
          const u=i/16, x=(.017+.036*u)*s*f, y=1.564+.0028*u;
          const curve=Math.sin(Math.PI*u);
          const z=.099-.0188*u+.0023*curve;
          const lower=y-.00397*curve, upper=y+.0048*curve;
          const iris=u>.286&&u<.674;
          const k=g.vertex(x,lower-.0018,z-.0005,0x6e4033);
          g.vertex(x,lower,z,iris?0x3d2a1d:0xb29e85);
          g.vertex(x,upper,z,iris?0x1b1310:0x937863);
          g.vertex(x,upper+.0016,z-.0003,0x462822);
          g.vertex(x,upper+.0043,z-.0014,0x6b3829);
          if(i)for(let j=0;j<4;j++)g.quad(k-5+j,k+j,k+j+1,k-4+j);
        }
        g.orb(.033*s*f,1.5665,.094,.00095,.00071,.0009,0xcabfb3,4);
        g.bar(.015*s*f,1.582,.102,.042*s*f,1.585,.092,.0035,0x34221d,5,.004,-1);
        g.bar(.042*s*f,1.585,.092,.063*s*f,1.578,.071,.004,0x39241f,5,.001,-1);
        g.orb(.011*s*f,1.53,.111,.008,.006,.009,0x895337,7);
        g.orb(.011*s*f,1.525,.117,.003,.0014,.001,0x6b3f2d,4);
      }
      if(woman||style===0) {
        g.bar(s*.09,1.527,0,s*.099,1.527,0,.009,0xd6aa5c,7,.009,0);
        g.orb(s*.096,1.517,.003,.008,.012,.007,style===5?0x629888:0xaa7d44,5);
      }
    }
    g.lathe(0,.098,[[1.523,.006,.012],[1.532,.016,.031],[1.542,.012,.034],
      [1.56,.009,.019],[1.589,.007,.003]],brown,fine?11:5);
    g.orb(0,1.501,.104,.024,.005,.006,0x733729,6);
    if(fine) {
      g.orb(0,1.496,.104,.019,.004,.005,0x975447,7);
      g.orb(0,1.5,.11,.019,.001,.002,0x40231c,5);
    }
  }
  const crown=tied?0x231b18:0x211b18;
  const hairline=(x,y,z,l,a,v)=>{
    const front=.5+.5*Math.cos(a);
    const h=1.452+.172*front+.041*Math.sin(a*7)*front*(1-front);
    const base=Math.min(1,v*2.5),arc=Math.max(0,(v-.4)/.6)*Math.PI*.5;
    const radius=(.096+.011*base)*(1-.026*Math.cos(a*8+v*3))*Math.cos(arc);
    return [f*radius*Math.sin(a),h+(1.631-h)*base+.093*Math.sin(arc),
      -.012+radius*1.17*Math.cos(a),l*(.77+.19*Math.sin(15*a))];
  };
  const rows=Array.from({length:fine?10:dense?6:4},()=>[0,.1]);
  g.lathe(0,0,rows,crown,n,4,hairline);
  if(fine)for(let i=0;i<34;i++) {
    const a=i*TAU/34, u=.15+.12*Math.sin(i*4);
    const start=hairline(0,0,0,1,a,0), end=hairline(0,0,0,1,a+.071,u);
    g.bar(start[0],start[1]-.011,start[2],end[0],end[1],end[2],.0009,crown,4,.006,4);
  }
  if(tied) {
    g.orb(0,woman?1.557:1.63,-.122,.056,.06,.053,hair,dense?8:5);
    if(woman && dense)for(const s of [-1,1]) {
      const path=[[s*.079,1.558,-.09],[s*.094,1.622,-.03],[s*.081,1.67,.042],[s*.057,1.71,.078]];
      for(let i=1;i<path.length;i++)g.bar(...path[i-1],...path[i],.019,hair,fine?9:5,.017,4);
      g.orb(...path[3],.016,.017,.017,hair,5);
    }
  }
  if(style===5||style===6) {
    g.lathe(0,-.1,[[1.16,.041,.018,-.05],[1.28,.073,.034,-.05],[1.42,.085,.039,-.021],
      [1.58,.082,.044,0]],hair,n,4);
  }
  if([2,3,4].includes(style)) {
    g.lathe(0,-.012,[[1.598,.11,.133],[1.605,.112,.134],[1.627,.111,.133]],
      style===2?linen:dye,n,7);
    g.orb(.048,1.613,-.124,.039,.024,.024,style===2?linen:dye,5);
  }
}

// Multiple rows have different ease around hips, shoulders and hems. Loose
// cotton gathers more strongly at a seam and casts narrow shadows into folds.
function folds(scale,phase=0,tilt=0) {
  return (x,y,z,l,a,v)=>{
    const crease= Math.sin(a*9+.6*Math.sin(v*4)+phase)+.62*Math.sin(15*a+3*v+phase);
    const depth=scale*(1.26-v*.51)*crease;
    return [x+depth*Math.sin(a),y+.011*(1-v)*Math.sin(a*6+phase)+tilt*Math.sin(a)*v,
      z+depth*Math.cos(a),l*(.825+.114*crease)];
  };
}

function person(kind,lod,g=new Shape(),variant=0) {
  const fine=lod===0, dense=lod<2, horizon=lod===3;
  const woman=kind===1||kind===5, pack=kind===2, boat=kind===4, mantle=kind===0||kind===6;
  const brown=[0x94573d,0x9d6346,0x884932,0xa56748,skin,0xb27554,0x95593e][kind];
  const n=[24,13,8,5][lod],limbSides=[11,7,5,4][lod];
  const dress=woman||mantle||boat&&(variant===1||variant===3);
  const hip=woman ? .192:.171;
  const skirt=woman?(kind===1?0x653c34:0x454949):(kind===3?dye:linen);
  if(horizon){
    for(const s of [-1,1]){
      g.joint=2*s;
      g.lathe(s*.09,0,[[.02,.045],[.48,.059],[.806,.081]],brown,3);
      g.joint=3*s;
      g.lathe(s*.211,0,[[.716,.035,.041,.028],[1.058,.049],[1.34,.062]],brown,3);
    }
    g.joint=1;
    g.lathe(0,0,[[woman ? .17:.653,.21,.182],[.93,.17,.12]],skirt,5);
    g.lathe(0,0,[[.886,.167,.122],[1.342,.228,.113],[1.427,.065,.081]],dress?dye:brown,5);
    g.joint=4;
    g.lathe(0,0,[[1.415,.058],[1.594,.089],[1.712,.042]],hair,5);
    if(pack)g.box(0,1.2,-.328,.45,.61,.43,straw,0);
    return g;
  }
  for(const s of [-1,1]) {
    g.joint=2*s;
    const z=boat?s*.125:0, x=s*.087;
    const leg=[
      [.039,.034,.042,0,.45],[.096,.033,.041,0,.74],[.154,.035,.043,-.002,.85],
      [.241,.047,.06,-.005,.91],[.31,.055,.066,-.005],[.378,.048,.058,.006],
      [.43,.049,.053,.014],[.469,.049,.057,.021],[.52,.055,.062,.012],
      [.61,.067,.083,-z*.44],[.696,.08,.095,-z*.75,.8],[.786,.084,.102,-z,.46]
    ];
    g.lathe(x,z,fine?leg:dense?leg.filter((_,i)=>[0,2,4,7,9,11].includes(i)):
      [leg[0],leg[7],leg[11]],brown,limbSides);
    if(dense){
      g.lathe(x,z,[[.004,.047,.106,.057,.54],[.026,.05,.124,.067,.73],
        [.047,.048,.118,.063],[.081,.037,.068,.021],[.104,.025,.032]],brown,limbSides);
      if(fine)for(let i=0;i<5;i++)g.orb(x+s*(i-2)*.017,.024,z+.18-.004*i,
        .011,.014,.019,brown,4);
      if(mantle||pack) {
        g.orb(x,.014,z+.058,.053,.013,.138,0x4c3424,7);
        g.bar(x-.046,.039,z+.105,x+.043,.059,z+.073,.008,0x735132,5);
      }
    }
  }
  g.joint=woman?5:1;
  const hem=woman?(kind===1 ? .133:.208):boat ? .607:.61;
  const wrap=[[hem,.236,woman ? .277:.211,0,.63],[hem+.015,.236,woman ? .281:.211],
    [hem+.039,.235,woman ? .273:.213],[.695,.216,.191],[.811,hip+.018,.167],
    [.888,hip,.136],[.951,.154,.116,0,.56]];
  g.lathe(0,0,dense?wrap:[wrap[0],wrap[4],wrap[6]],skirt,n,kind===1?5:2,dense?folds(.009,kind):null);
  if(!horizon) {
    const sash=boat?dye:woman?linen:0x734233;
    g.lathe(0,0,[[.887,hip+.016,.158,0,.6],[.909,hip+.016,.155],[.95,.178,.142]],
      sash,n,7,dense?folds(.005,kind):null);
    if(!woman) {
      const flap=kind===3?linen:dye;
      for(let j=0;j<=5;j++){
        const v=j/5;
        for(let i=0;i<=6;i++) {
          const x=(i/6-.5)*.178;
          const k=g.vertex(x,.483+.428*v,.233-.08*v+.009*Math.sin(i*2+v),flap,.76+.14*Math.sin(i*2+v),5,i/6,v);
          if(i&&j)g.quad(k-8,k-7,k,k-1);
        }
      }
    }
  }
  g.joint=1;
  const torso=[[.871,.164,.132,0,.53],[.94,.146,.109,.003,.9],[1.022,.141,.108,.006],
    [1.086,.143,.106,.009],[1.135,.16,.11,.006],[1.206,.176,.126,.013],
    [1.242,.184,.129,.013],[1.306,.206,.112,.002],[1.347,.215,.104,-.003],
    [1.384,.16,.087,-.003],[1.425,.061,.061,-.011,.73],[1.488,.056,.063,-.007,.54]];
  g.lathe(0,0,dense?torso:[torso[0],torso[5],torso[8],torso[10],torso[11]],brown,n,8,
    (x,y,z,l,a)=>[x*(woman ? .935:1),y,z+.007*Math.sin(5*a)*Math.exp(-((y-1.24)**2)*85),
      l*(.78+.19*Math.cos(a*2))]);
  if(dress) {
    const top=kind===6||boat&&variant===1?0xccb690:dye;
    const cloth=[[.767,.232,.179,0,.64],[.788,.237,.181],[.869,.223,.171],[1.037,.198,.14],
      [1.148,.208,.151],[1.225,.219,.163,.01],[1.32,.236,.144],[1.382,.211,.118],
      [1.409,.145,.098],[1.415,.083,.081]];
    g.lathe(0,0,dense?cloth:[cloth[0],cloth[4],cloth[6],cloth[9]],top,n,kind===5?7:2,
      dense?folds(.009,kind):null);
    if(dense) {
      // A contrasting neck panel and a mantle caught at one shoulder.
      g.lathe(0,0,[[1.312,.241,.154,.007],[1.346,.248,.151],[1.378,.232,.132],
        [1.405,.173,.115],[1.422,.083,.084]],mantle?dye:linen,n,5,folds(.005));
      if(mantle) {
        const throwColor=kind===6?dye:0xd3bf97;
        const mantleRows=[[.617,.251,.232,0,.66],[.65,.247,.235],[.85,.252,.194],
          [1.076,.239,.184],[1.21,.243,.186],[1.35,.251,.171]];
        const form=folds(.014,kind,.122);
        g.lathe(0,0,mantleRows,throwColor,n,5,(x,y,z,l,a,v)=>{
          const p=form(x,y,z,l,a,v);
          p[1]+=.106*Math.cos(a)*(1-v)+.044*Math.sin(a);
          return p;
        });
        g.orb(.177,1.345,.112,.059,.064,.056,throwColor,7);
      }
      if(fine&&woman)for(let i=-5;i<=5;i++){
        const x=.017*i;
        g.orb(x,1.29+Math.abs(x)*.94,.162-.123*Math.abs(x),.011,.011,.01,
          i%2?0xa48051:0x51847f,5);
      }
    }
  }
  if(pack) {
    basket(g,0,.913,-.338,.267,.564,dense?15:6);
    if(dense) {
      for(let i=-1;i<=1;i++)g.orb(i*.121,1.471,-.34,.097,.113,.143,i===0?0x797a36:0xc9a85d,7);
      for(const s of [-1,1]){
        g.bar(s*.093,1.613,.044,s*.174,1.417,-.493,.017,linen,5);
        g.bar(s*.098,.963,-.153,s*.244,1.342,-.435,.014,0x68452b,5);
      }
    }
  }
  if(boat&&variant===2){
    g.lathe(0,0,[[1.146,.195,.147],[1.211,.203,.163],[1.257,.21,.159]],
      dye,n,5,(x,y,z,l,a)=>[x,y+.145*Math.sin(a),z,l]);
  }
  portrait(g,brown,lod,boat?[3,4,4,0][variant]:kind,woman);
  if(boat)return g;
  for(const s of [-1,1]){
    g.joint=3*s;
    const x=.229*s;
    const arm=[[.766,.029,.034,.045,.73],[.824,.027,.034,.024],[.936,.042,.045,-.006],
      [1.017,.047,.05,-.021],[1.061,.04,.046,-.033],[1.108,.046,.053,-.026],
      [1.187,.054,.066,-.022,1,-s*.007],[1.257,.053,.069,-.012,1,-s*.016],
      [1.294,.062,.073,-.006,1,-s*.023],[1.337,.066,.072,-.004,1,-s*.034],
      [1.382,.047,.054,-.006,1,-s*.044],[1.395,.009,.016,-.005,1,-s*.051]];
    g.lathe(x,0,fine?arm:dense?arm.filter((_,i)=>[0,2,4,6,8,10].includes(i)):[arm[0],arm[4],arm[9]],brown,limbSides);
    if(dress)g.lathe(x,0,[[1.127,.078,.096,-.025,.62],[1.166,.082,.095,-.022],
      [1.299,.083,.099,-.013,1,-s*.024],[1.374,.072,.08,-.006,1,-s*.047],[1.394,.025,.042,0,1,-s*.07]],
      kind===6?0xd5c5a1:dye,limbSides,2,dense?folds(.004):null);
    if(dense){
      g.lathe(x,0,[[.68,.02,.032,.071,.76],[.701,.024,.041,.068],[.734,.023,.045,.056],[.784,.027,.032,.043]],brown,limbSides);
      if(fine){
        for(let i=0;i<4;i++)g.bar(x,.711,.031+.019*i,x-s*.013,.646+.004*i,.049+.018*i,.008,brown,5,.006,-1);
        g.bar(x,.754,.086,x-s*.012,.698,.114,.012,brown,6,.008,-1);
      }
    }
  }
  return g;
}

function stall(type, fine) {
  const random = seedRandom(585 + type * 24);
  const g = new Shape();
  const width = 2.27 + random()*.15, depth=1.62+random()*.23;
  const h = 2.53 + random()*.34;
  const cloth = [linen,0xe2bf85,0xac7453,0xe3d7be,0xdfbd98][type];
  const pole = type===2 ? 0x87482b : wood;
  // Four lashed poles and the sag of a sunshade. Its long edges carry the
  // owner's coloured braid. The last vendor sells directly from reed mats.
  if (type!==4) {
    for (let s=-1;s<=1;s+=2) {
      const x = s*width, z = s*depth;
      for (let d=-1;d<=1;d+=2) {
        g.bar(x*.99,.012,d*depth*.994, x,h+.112,d*depth, .063,pole,fine?6:3,.043);
        if (fine) g.bar(x,h-.115,d*depth,x,h+.02,d*depth,.075,straw,5,.076,0);
      }
      if (fine) {
        g.bar(x,h-.063,-depth-.09,x,h-.063,depth+.09,.049,pole);
        g.bar(-width-.11,h-.025,z,width+.11,h-.025,z,.048,pole);
      }
    }
    const nx = fine?36:8, nz = fine?15:4;
    g.joint=8;
    const shadePoint = (u,v,drop,c,tx,ty) => {
      const a = Math.sin(Math.PI*u), b = Math.sin(Math.PI*v);
      const y = h-.264*a-.155*b+.035*a*Math.sin(TAU*u*5.3+v)+.018*Math.sin(TAU*u*12+v*2)-drop;
      return g.vertex((u*2-1)*width,y,(v*2-1)*depth,c,
        .984+.07*Math.sin(u*TAU*7+v),2,tx,ty);
    };
    for (let j=0;j<=nz;j++) for(let i=0;i<=nx;i++) {
      const k=shadePoint(i/nx,j/nz,0,(i<.08*nx||i>.92*nx)?dye:cloth,i/nx,j/nz);
      if (j && i) g.quad(k-nx-2,k-1,k,k-nx-1);
    }
    for (let s=0;s<=1;s++) {
      for (let i=0;i<=nx;i++) {
        const k=shadePoint(i/nx,s,.23+Math.sin(i*2)*.04,dye,i/nx,0);
        shadePoint(i/nx,s,-.008,dye,i/nx,1);
        if (i) g.quad(k-2,k,k+1,k-1);
      }
    }
    g.joint=0;
    if (fine) {
      for(let s=-1;s<=1;s+=2) {
        g.bar(s*width,h-.1,-depth,s*(width-.63),h-.072,-depth,.051,pole,4);
        g.bar(s*width,h-.06,-depth,s*width,h-.07,depth,.04,pole);
      }
      // Rolls of dyed fabric and rows of dried chiles tied to the pole.
      if (type===3) {
        for (let i=0;i<4;i++) {
          const c = [0xdba754,0x2c726e,0xecd0a0,0xb24025][i];
          g.joint=9;
          for(let k=0;k<=8;k++)for(let j=0;j<=12;j++){
            const u=j/12,v=k/8;
            const n=g.vertex(-1.78+.85*i+.776*u,h-.11-1.65*(1-v)+.027*Math.sin(13*u),
              -depth+.047*Math.sin(23*u+v),c,.81+.15*Math.cos(23*u+v),i%2?2:5,u,v);
            if(k&&j)g.quad(n-14,n-13,n,n-1);
          }
          g.joint=0;
        }
      } else {
        for(let i=0;i<4;i++) {
          const x = width-.12-i*.21;
          const y=h-.1-Math.sin(Math.PI*(x+width)/(width*2))*.29;
          g.bar(x,y,depth,x,y-.66,depth,.009,wood,3);
          for (let j=0;j<8;j++) {
            const xx=x+.046*Math.sin(j*4),yy=y-j*.078,zz=depth+.047*Math.cos(j*4);
            g.lathe(xx,zz,[[yy-.207,.003,.003,0,.59,.049],[yy-.143,.023,.022,0,.83,.034],
              [yy-.067,.034,.035,0,1,.013],[yy-.025,.036],[yy-.012,.009]],
              type===0?0x8b2e18:0xc59041,6);
            g.bar(xx,yy-.016,zz,x,yy+.027,depth,.007,0x6c6936,4);
          }
        }
      }
    }
  }
  const table = type===4 ? .05 : .35;
  g.box(0,table/2,.83,4.04,table,1.28,straw,0);
  if (!fine) {
    for(let i=-2;i<=2;i++){
      const x=i*.789, y=table+.21;
      g.lathe(x,.8,[[table,.285],[y,.356],[y+.063,.337]],straw,5,0);
      g.lathe(x,.8,[[y,.343],[y+.248,.251],[y+(type===2 ? .53:.382),.112]],
        [0xdb6324,0xf5be3c,0xaf5937,0xd8b274,0x829639][(type+i+5)%5],5,0);
    }
    return g.finish();
  }
  g.box(0,.013,-.062,4.36,.025,3.23,0xc99355,0);
  g.box(0,table+.019,.83,4.12,.03,1.33,cloth,2);
  if (type!==4) g.box(-.67,table*.56,1.51,1.5,table,.04,dye,2);
  for(let i=0;i<5;i++) {
    const x=-1.6+i*.8, z=.85+.13*(random()-.5);
    if (type===2) {
      urn(g,x,table+.04,z-.087,.234+.124*random(),i%2?0xc67942:0x9c472a);
      urn(g,x+.24,table+.04,z+.35,.138+.052*random(),0xdcad67);
    } else if (type===3) {
      for(let j=0;j<2+Math.floor(random()*4);j++)
        g.box(x+.06*random(),table+.093+j*.102,z,.685,.108,.82,
          [0xa93428,0xf2c87e,0x347f7a,linen,0xb67837][(i+j)%5],2);
    } else harvest(g,x,table+.04,z,.34+.04*random(),(i+type*2)%6,random,false);
  }
  basket(g,-1.68,.027,-.51,.44,.68);
  urn(g,1.63,.027,-.66,.341,0xba612a);
  return g.finish();
}

// A continuous shell with a rounded rail, worn edges, a darker waterline,
// an inset floor and a raised prow. A transverse section is swept along the keel.
function canoe(type,lod,native=false) {
  const g=new Shape(), r=seedRandom(4721+type);
  const fine=lod===0, detailed=lod<2;
  const hull=[0x71523c,0x81634c,0x6e4831,0x705840][type];
  const grain=[0x967352,0xb49270,0x966749,0x92806a][type];
  const count=[42,20,11][lod];
  const section=fine?[
    [-.826,.932,.53],[-.836,.994,.88],[-.926,1,1.25],[-.986,.976,1.03],
    [-1,.927,.86],[-.99,.755,.73],[-.959,.547,.82],[-.89,.255,.61],
    [-.851,.041,.32],[-.824,-.194,.23],[-.53,-.329,.24],
    [.53,-.329,.24],[.824,-.194,.23],[.851,.041,.32],[.89,.255,.61],
    [.959,.547,.82],[.99,.755,.73],[1,.927,.86],[.986,.976,1.03],
    [.926,1,1.25],[.836,.994,.88],[.826,.932,.53],
    [.784,.636,.38],[.72,.214,.27],[.49,.155,.33],[-.49,.155,.33],[-.72,.214,.27],[-.784,.636,.38],[-.826,.932,.53]
  ]:detailed?[
    [-.825,.95,.62],[-.96,1,1.3],[-1,.93,1],[-.84,-.27,.21],
    [.84,-.27,.21],[1,.93,1],[.96,1,1.3],[.825,.95,.62],[.7,.18,.34],[-.7,.18,.34],[-.825,.95,.62]
  ]:[[-1,.98,1],[-.84,-.21,.36],[.84,-.21,.36],[1,.98,1],[-1,.98,.48]];
  function curve(t) {
    const taper=Math.max(.0001,1-Math.pow(t,4));
    const width=(.534+type*.019)*Math.pow(taper,.737);
    const rise=.342+.139*t*t+(t>0 ? .269:.157)*Math.pow(t,6);
    return [width,rise];
  }
  for(let j=0;j<=count;j++) {
    const t=2*j/count-1;
    const [w,h]=curve(t);
    for(let i=0;i<section.length;i++){
      const [x,y,l]=section[i],z=t*(2.926+.124*y);
      let tone=hull;
      if(y>.926)tone=grain;
      const k=g.vertex(x*w,h*y,z,tone,l*(.967+.06*Math.sin(29*i+42*t)),1,i/(section.length-1),j/count);
      if(i&&j)g.quad(k-section.length-1,k-1,k,k-section.length);
    }
  }
  if(detailed){
    for(const s of [-1,1]){
      for(const side of [-1,1]){
        const [w,h]=curve(s*.751);
        g.bar(side*w*.876,h-.018,s*2.29,side*.038,curve(s)[1]-.004,s*3.026,.034,grain,6,.028);
      }
      const dz=s*2.65;
      for(let j=0;j<(fine?5:1);j++) {
        const t=s*(.863+j*.008),[w,h]=curve(t);
        g.bar(-w,h-.014,t*3.042,w,h-.014,t*3.042,.013,0xb9a584,5,.013,0);
      }
      if(fine) {
        // Coils of wet rope.
        for(let j=0;j<3;j++) {
          const x=0, z=dz*.791, radius=.155+j*.018;
          g.lathe(x,z,[[.123,radius-.024],[.127,radius],[.145,radius],[.148,radius-.023]],0x947a55,15,0);
        }
      }
    }
    g.box(0,.109,-1.561,.643,.118,1.31,hull,1);
    for(let j=0;j<3;j++)g.box(0,.18,-1.96+j*.384,.672,.027,.365,grain,1);
    if(fine)for(let j=-1;j<=1;j++)g.box(j*.216,.114,.593,.212,.023,2.915,wood,1);
    g.box(0,.273,-.85,.839,.06,.185,grain,1);
  }
  if(detailed && type===0) {
    for(let i=0;i<4;i++)harvest(g,0,.134,-.412+i*.697,.335,i===2?4:i,r,!fine);
  } else if(detailed && type===1) {
    for(let i=0;i<4;i++) {
      const z=-.449+i*.678;
      urn(g,-.092,.125,z,.322,i%2?0xb1754e:0x8e452c,fine);
      urn(g,.249,.125,z+.278,.15,0xc3814f,fine);
    }
  } else if(detailed && type===2) {
    // A bundle of bound reeds, narrowing at the tips.
    const number=fine?56:17;
    for(let i=0;i<number;i++){
      const a=i*2.4,b=.341*Math.sqrt(i/number),rad=fine ? .048:.092;
      const x=b*Math.sin(a), y=.449+b*Math.cos(a)*.91;
      const z=-.714+.256*r(),z2=1.478+r()*.504;
      const c=[wood,0xb6925e,0x826a3e,0x907041][i%4];
      g.bar(x,y,z,x*1.03,y+.027,z2,rad,c,6,rad*.72,1);
      g.orb(x,y,z,rad,rad,rad*.2,c,4);
      if(fine)g.orb(x*1.03,y+.027,z2,rad*.75,rad*.75,rad*.29,0xd1ab6d,4);
    }
    for(const z of [-.18,1.157]){
      for(let j=0;j<14;j++) {
        const a=j*TAU/14,b=(j+1)*TAU/14;
        g.bar(.384*Math.sin(a),.478+.346*Math.cos(a),z,.384*Math.sin(b),.478+.346*Math.cos(b),z,.019,0x856141,5,.019,0);
      }
    }
  } else if(detailed) {
    // Armfuls of flowers and foliage at the prow.
    for(let j=0;j<3;j++){
      const z=-.435+.72*j;
      basket(g,0,.132,z,.355,.335,fine?16:8);
      for(let i=0;i<(fine?34:9);i++) {
        const a=i*2.4,l=.433*r(),x=Math.sin(a)*l,zz=z+Math.cos(a)*l;
        const h=.864-l*.69+r()*.17;
        g.bar(x*.6,.376,z+.6*(zz-z),x,h,zz,.023,i%2?0x607238:0x394e2c,4,.006,0);
        g.orb(x,h,zz,.076,.061,.071,[0xe69722,0xd36b16,0x9d3522,0xd9cbb4][j===2?3:i%3],fine?6:4);
      }
    }
  } else {
    for(let i=-1;i<=1;i++)g.lathe(0,.651+i*.883,[[.118,.278],[.396,.394],[.623,.358],[.731,.194]],
      [0xa37c44,0x915138,0x8d733f,0xd88b24][type],6,0);
  }
  const first=g.positions.length;
  if(native) {
    // Native animation places both hands on this oar from the same phase.
    // In bind space the shaft starts at the top hand and points down.
    g.joint=7;
    g.bar(0,.042,0,0,-1.676,0,.016,0x966a44,10,.021);
    g.bar(-.064,.029,0,.064,.029,0,.023,0xb88552,8,.018);
    g.lathe(0,0,[[-2.034,.041,.009],[-2.013,.097,.011],[-1.921,.124,.016],
      [-1.68,.093,.021],[-1.59,.022,.018]],0x945f3f,12,1);
    return g.finish();
  }
  person(4,lod,g,type);
  for(const s of [-1,1]){
    const x=s<0 ? .183:.46, y=s<0?1.487:.978;
    const mid=s<0?-.063:.363, ym=s<0?1.267:1.119;
    g.joint=6*s;
    g.bar(s*.184,1.327,.011,mid,ym,.249,.071,skin,detailed?10:5,.043,-1);
    g.bar(mid,ym,.249,x,y,.404,.052,skin,detailed?10:5,.03,-1);
    if(detailed){
      g.orb(s*.182,1.317,.027,.077,.076,.081,skin,fine?9:5);
      g.orb(mid,ym,.249,.053,.055,.054,skin,fine?8:5);
    }
    g.orb(x,y,.404,.052,.047,.047,skin,fine?8:5);
    if(fine)for(let i=0;i<4;i++)g.orb(x+(i-1.5)*.009,y-.015*i+.023,.439,.026,.009,.012,skin,5);
  }
  g.joint=7;
  g.bar(.114,1.616,.404,.852,.225,.404,.016,0x846344,9,.022);
  g.bar(.097,1.616,.379,.137,1.607,.438,.022,0x68422e,7,.019);
  g.lathe(0,.404,[[-.321,.024,.036,0,.38,1.136],[-.256,.041,.098,0,.45,1.096],
    [-.062,.036,.107,0,.58,1.003],[.228,.026,.059,0,.77,.852],[.308,.02,.026,0,.94,.799]],
    0x875535,fine?10:6,1);
  for(let i=first;i<g.positions.length;i+=3){
    g.positions[i+1]+=.193;
    g.positions[i+2]-=1.611;
  }
  return g.finish();
}

// Every vertex comes with a joint and a signed side. Poses are evaluated in
// model space so the whole district can share a handful of instanced meshes.
const stride = `
void turn(inout vec2 p, inout vec2 n, vec2 pivot, float a) {
  mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a));
  p=pivot+r*(p-pivot);
  n=r*n;
}
void pose(inout vec3 p, inout vec3 n) {
  float j=abs(joint.x), side=sign(joint.x);
  float clock=motion.x, walk=motion.y, alert=abs(motion.z), glance=motion.w;
  float swing=sin(clock)*side;
  float bob=.025*(.5-cos(2.*clock)*.5)*walk;
  if(j==2.){
    float knee=.61*max(0.,cos(clock)*side)*walk;
    if(p.y<.465) turn(p.yz,n.yz,vec2(.48,.016),knee);
    turn(p.yz,n.yz,vec2(.85,0.),-.396*swing*walk-.44*knee);
    p.y+=bob-.054*swing*swing*walk;
    return;
  }
  if(j==3.){
    float reach=side*motion.z<0. ? alert : 0.;
    float sell=(1.-walk)*(.27+.28*sin(clock*.56+side));
    if(p.y<1.05) turn(p.yz,n.yz,vec2(1.05,-.02),-.24-.34*sell-.77*reach);
    turn(p.yz,n.yz,vec2(1.31,0.),swing*.346*walk-sell-reach*1.42);
    turn(p.xy,n.xy,vec2(side*.209,1.33),side*(.05+.19*sell+.1*alert));
  }
  if(j==4.){
    turn(p.yz,n.yz,vec2(1.424,0.),-.36*alert+.035*sin(clock*1.42));
    turn(p.xz,n.xz,vec2(0.),-glance*alert+.14*sin(clock*.48));
  }
  if(j==5.) {
    p.z+=clamp(p.x*12.,-1.,1.)*sin(clock)*walk*max(0.,.91-p.y)*.338;
    p.y+=.013*cos(clock*2.+p.x*21.)*walk*max(0.,.93-p.y);
  }
  if(p.y>.794 || j==3.) {
    turn(p.yz,n.yz,vec2(.81,0.),.054*walk+.125*alert+.012*sin(clock*.615));
    turn(p.xz,n.xz,vec2(0.),.106*sin(clock)*walk+.062*cos(clock*.35));
    p.x+=.016*cos(clock);
  }
  p.y+=bob+.004*sin(clock*.69)-alert*.086*smoothstep(.12,.87,p.y);
}`;

const canvasBreeze = `
void pose(inout vec3 p,inout vec3 n){
  float k=motion.x+p.x*3.5+p.z*1.4;
  if(joint.x==8.) p.y+=.048*sin(k)*max(0.,1.-p.x*p.x*.192);
  if(joint.x==9.) p.z+=.064*(1.+cos(k))*max(0.,2.4-p.y);
}`;

const rowing = `
void pose(inout vec3 p, inout vec3 n) {
  float j=abs(joint.x), a=motion.x;
  float pull=-cos(a), recovery=max(0.,sin(a));
  if(j>=6.){
    float arm=j==7. ? 1. : smoothstep(-1.605,-1.19,p.z);
    float dy=p.y-1.56;
    float arc=arm*.505*pull;
    p.z+=arm*.107*pull-dy*sin(arc)+(1.-arm)*(.078+.136*pull);
    p.y+=dy*(cos(arc)-1.)+arm*(recovery*.298-.073)-(1.-arm)*.047*(1.+pull);
    p.x+=.094*arm*recovery;
  } else if(j>0.){
    float lean=smoothstep(1.,1.62,p.y);
    p.z+=lean*(.078+.136*pull);
    p.y-=lean*.047*(1.+pull);
  }
  p.y+=.022*sin(a*.64)-.026*p.x*pull+.013*p.z*sin(a*.58);
}`;

function lit(atlas,animation='') {
  const m = new THREE.MeshStandardMaterial({map:atlas,vertexColors:true,side:THREE.DoubleSide,
    roughness:.817,metalness:0,bumpMap:atlas,bumpScale:.032});
  m.customProgramCacheKey=()=>animation;
  m.onBeforeCompile = shader => {
    shader.vertexShader = `
      attribute vec2 joint;
      attribute vec4 motion;
      attribute vec3 tint;
    ` + animation + '\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>',
      '#include <color_vertex>\n vColor.rgb *= mix(vec3(1.),tint,joint.y);');
    if (animation) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\n vec3 animated=position; pose(animated,objectNormal);')
        .replace('#include <begin_vertex>', 'vec3 transformed=animated;');
    }
  };
  return m;
}

function decal(fragment) {
  return new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
    vertexShader:`varying vec2 q;
      attribute vec4 motion;
      varying float age, speed;
      void main(){
        q=uv*2.-1.;
        age=motion.x;
        speed=motion.y;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:'varying vec2 q; varying float age, speed;\n'+fragment,
  });
}
const shadeFragment = `
float shadePart(vec2 p, vec2 a, vec2 b, float radius) {
  vec2 d=b-a;
  float f=length(p-a-clamp(dot(p-a,d)/dot(d,d),0.,1.)*d);
  return 1.-smoothstep(radius*.72,radius+(.038+.018*p.y),f);
}
void main(){
  vec2 p=vec2(q.x*.87,2.43-3.25*q.y);
  float feet=.51*(1.-smoothstep(.02,.59,dot(p,p)));
  float stride=.185*sin(age)*speed;
  float body=shadePart(p,vec2(0.,2.26),vec2(.0,4.24),.199);
  body=max(body,shadePart(p,vec2(0.,4.14),vec2(.042,5.19),.116));
  for(int i=-1;i<=1;i+=2) {
    float s=float(i);
    body=max(body,shadePart(p,vec2(s*(.081+stride),.05),vec2(s*.05,2.58),.073));
    body=max(body,shadePart(p,vec2(s*.176,4.23),vec2(s*(.23-stride),2.37),.059));
  }
  gl_FragColor=vec4(.034,.025,.021,min(.76,.52*body+feet));
}`;

const wakeFragment = `
float grain(vec2 p){
  vec3 t=fract(p.xyx*vec3(.1031,.103,.0973));
  t+=dot(t,t.yzx+33.33);
  return fract((t.x+t.y)*t.z);
}
float noiseWater(vec2 p) {
  vec2 a=floor(p),s=fract(p);
  s=s*s*(3.-2.*s);
  return mix(mix(grain(a),grain(a+vec2(1.,0.)),s.x),
    mix(grain(a+vec2(0.,1.)),grain(a+vec2(1.)),s.x),s.y);
}
void main() {
  float x=q.x*3., z=q.y*6.5+3.35;
  vec2 uv=vec2(x,z-age*.48);
  float breaker=noiseWater(uv*vec2(5.,2.));
  float pool=noiseWater(uv*vec2(25.,8.)+breaker);
  float grit=noiseWater(uv*vec2(124.,57.)+2.*pool+age*.7);
  float width=.211*max(.0,z+2.92);
  float edge=abs(x)-width-.15*(breaker-.5)-.047*(pool-.5);
  float spread=.057+.029*max(0.,z+1.7);
  float crest=1.-smoothstep(.0,spread,abs(edge));
  float foam=crest+.52*(1.-smoothstep(.0,spread*1.26,abs(edge+.196)));
  float bath=1.-smoothstep(.01,.13+pool*.135,abs(abs(x)-.5));
  float shadow=1.-smoothstep(.22,1.,x*x*1.4+z*z*.089);
  float tail=exp(-.717*x*x)*smoothstep(2.,3.58,z)*(1.-smoothstep(3.7,9.8,z));
  foam*=smoothstep(-3.13,-2.27,z)*(1.-smoothstep(-.15,9.7,z));
  foam+=bath*(1.-smoothstep(.93,3.27,abs(z)))+.53*tail;
  float bubbles=clamp((grit+.84*pool+.42*breaker-.637)*1.59,.0,1.);
  foam*=mix(.062,.661,bubbles)*(.14+.86*speed);
  float paddle=1.-smoothstep(.11,.414,length(vec2(x-1.04,z-1.75-cos(age)*.446)));
  foam+=paddle*.69*bubbles*max(.0,-sin(age));
  float alpha=clamp(max(shadow*.62,foam),0.,.89);
  gl_FragColor=vec4(mix(vec3(.015,.042,.036),vec3(.78,.851,.839),smoothstep(.026,.365,foam)),alpha);
}`;

// The instance queue is rebuilt in place. No new objects are created per bird frame.
function batch(group,label,geometry,material,capacity,shadow=false) {
  const mesh = new THREE.InstancedMesh(geometry,material,capacity);
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(capacity*3),3);
  const motion = new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);
  geometry.setAttribute('tint',tint);
  geometry.setAttribute('motion',motion);
  const buffers=[tint,motion,mesh.instanceMatrix];
  for (const b of buffers) b.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled=false;
  mesh.castShadow=shadow;
  mesh.receiveShadow=true;
  mesh.count=0;
  mesh.name=label;
  group.add(mesh);
  return {
    mesh,
    push(x,y,z,a,size,paint,phase=0,pace=0,alert=0,glance=0) {
      if (mesh.count>=capacity) return;
      const i=mesh.count++, k=i*16;
      const m=mesh.instanceMatrix.array, s=Math.sin(a)*size,c=Math.cos(a)*size;
      m[k]=m[k+10]=c; m[k+2]=-s; m[k+8]=s; m[k+5]=size;
      m[k+12]=x; m[k+13]=y; m[k+14]=z;
      motion.setXYZW(i,phase,pace,alert,glance);
      tint.setXYZ(i,paint.r,paint.g,paint.b);
    },
    flush() {
      mesh.visible=mesh.count>0;
      if (mesh.count) for (const b of buffers) {
        b.clearUpdateRanges();
        b.addUpdateRange(0,mesh.count*b.itemSize);
        b.needsUpdate=true;
      }
    }
  };
}

// A route is an oblong with two semicircular end turns, so neither a canoe nor
// a walker has to teleport, reverse direction abruptly or drift across a bank.
function district(routes) {
  const r=seedRandom(874), paint=()=>paints[Math.floor(r()*paints.length)];
  const boats=[], people=[], stalls=[];
  function actor(x,z,a,boat,walk,phase,radius,speed) {
    const h=r();
    const kind=boat?Math.floor(r()*4):(h<.16?0:h<.27?6:h<.494?1:h<.68?5:h<.814?2:3);
    const child=!boat && kind!==2 && r()<.123;
    const size=boat ? .85+.216*r():(child ? .65:.89)+r()*.136;
    const item={x,z,a,kind:child&&kind===3?0:kind,size,walk,radius,speed,phase,paint:paint(),seed:r()*TAU,
      delay:0, moving:1, offsetX:0, offsetZ:0,
      alert:0, glance:0, rate:boat?1.91+speed*.86:walk?4.1+speed*1.41+Number(child):1.8+r()};
    (boat?boats:people).push(item);
  }
  function route(segment,boat,spacing,bridge=null) {
    const [x,z,u,v]=segment, len=Math.hypot(u-x,v-z);
    if (len<(boat?16:3)) return;
    const dx=(u-x)/len, dz=(v-z)/len;
    const margin=boat?5.66:Math.min(1.54,len*.31);
    const walk={x:x+dx*margin,z:z+dz*margin,dx,dz,length:len-2*margin,a:Math.atan2(dx,dz),bridge};
    const n=Math.max(1,Math.floor(len/spacing+r()));
    const start=r(), cruise=1.25+1.03*r();
    for (let i=0;i<n;i++) {
      const radius=boat?(Math.abs(x)<1 && Math.abs(u)<1?3.75:2.07):
        bridge ? .42+.41*r():.28+1.031*r();
      const speed=boat?cruise:.78+.79*r();
      const phase=((i+r()*.45)/n+start)*(walk.length*2+TAU*radius);
      actor(x,z,0,boat,walk,phase,radius,speed);
    }
  }
  for (const segment of routes.walks) {
    const central=Math.hypot(segment[0],segment[1])<199 || Math.abs(segment[0])<28;
    route(segment,false,central?2.65:5.42+r()*3.48);
  }
  for (const segment of routes.canals) {
    const main=Math.abs(segment[0])<8 && Math.abs(segment[2])<8;
    route(segment,true,main?15.4:25+r()*13);
  }
  for (const [x,z] of routes.markets) {
    for(const k of [-17,-7,7,17]) for(const j of [-17,-11,-5,5,11,17]) {
      const sign=-Math.sign(k), a=sign*Math.PI*.5, u=x+k,v=z+j;
      stalls.push({x:u,z:v,a,paint:paint(),kind:Math.floor(r()*5)});
      actor(u-sign*.41,v+.3,a,false,null);
      const num = 1+Math.floor(r()*4);
      for(let i=0;i<num;i++) {
        actor(u+sign*(2.03+r()*.42),v-1.79+(i+.46)*3.6/num,
          -a+r()*.48-.24,false,null);
      }
    }
    for (const n of [-13,-1.65,1.65,13]) route([x+n,z-20,x+n,z+20],false,1.82);
    for (const n of [0,-20,20]) route([x-21,z+n,x+21,z+n],false,n===0?1.69:3.18);
  }
  for (const bridge of routes.bridges || []) {
    const {x,z,span,rot}=bridge;
    if (Math.hypot(x,z)>573) continue;
    const reach=span*.5+5.95, dx=rot?0:reach, dz=rot?reach:0;
    route([x-dx,z-dz,x+dx,z+dz],false,Math.hypot(x,z)<256?3.57:5.9,bridge);
  }
  return {boats,people,stalls};
}

function advance(item,time) {
  const w=item.walk, r=item.radius, arc=Math.PI*r;
  const t=(item.speed*time+item.phase)%(2*w.length+2*arc);
  let along, across, yaw;
  if (t<w.length) {
    along=t; across=r; yaw=w.a;
  } else if (t<w.length+arc) {
    const a=(t-w.length)/r;
    along=w.length+r*Math.sin(a); across=r*Math.cos(a); yaw=w.a-a;
  } else if (t<2*w.length+arc) {
    along=2*w.length+arc-t; across=-r; yaw=w.a-Math.PI;
  } else {
    const a=(t-2*w.length-arc)/r;
    along=-r*Math.sin(a); across=-r*Math.cos(a); yaw=w.a-Math.PI-a;
  }
  item.x=w.x+along*w.dx+across*w.dz;
  item.z=w.z+along*w.dz-across*w.dx;
  item.a=yaw;
}

// Neighbours anticipate one another over the next third of a second. Keeping
// this local to the player leaves travel times deterministic in other districts.
function makeRoom(nearby,dt) {
  const relax=Math.exp(-dt*3.7);
  for (const p of nearby) {
    p.offsetX*=relax;
    p.offsetZ*=relax;
    p.leadX=p.x+(p.walk ? .31*p.speed*Math.sin(p.a):0);
    p.leadZ=p.z+(p.walk ? .31*p.speed*Math.cos(p.a):0);
  }
  for(let i=0;i<nearby.length;i++) {
    const p=nearby[i];
    for (let j=0;j<i;j++) {
      const q=nearby[j];
      if (!p.walk && !q.walk) continue;
      const dx=p.leadX+p.offsetX-q.leadX-q.offsetX;
      if (Math.abs(dx)>.84) continue;
      const dz=p.leadZ+p.offsetZ-q.leadZ-q.offsetZ;
      const d2=dx*dx+dz*dz;
      if (d2>=.84*.84 || d2<.00001) continue;
      const factor=(.84/Math.sqrt(d2)-1)*Math.min(.45,dt*8);
      if (p.walk) { p.offsetX+=dx*factor; p.offsetZ+=dz*factor; }
      if (q.walk) { q.offsetX-=dx*factor; q.offsetZ-=dz*factor; }
    }
  }
  for (const p of nearby) {
    const scale=Math.min(1,.45/Math.hypot(p.offsetX,p.offsetZ));
    p.offsetX*=scale;
    p.offsetZ*=scale;
    p.x+=p.offsetX;
    p.z+=p.offsetZ;
  }
}

// Let loaded boats on the long north/south runs pass through first. Hold at
// the edge of a junction instead of intersecting the bow of oncoming traffic.
function giveWay(eastWest, northSouth, dt) {
  for (const b of eastWest) {
    const heading=Math.sin(b.a);
    let slow=0;
    for (const other of northSouth) {
      const ahead=(other.walk.x-b.x)*heading-other.radius;
      if (ahead<3.5 || ahead>8) continue;
      const crossing=(b.z-other.z)*Math.cos(other.a);
      const lane=(other.x-b.x)*heading;
      if (crossing < (lane-3.6)*other.speed/b.speed-3.6 ||
          crossing > (lane+3.6)*other.speed/b.speed+3.6) continue;
      slow=Math.max(slow,Math.min(1,(8-ahead)*.41));
    }
    for (const other of eastWest) {
      if (b===other || Math.abs(other.z-b.z)>1.2) continue;
      const ahead=(other.x-b.x)*heading;
      if (ahead>0 && ahead<11) slow=Math.max(slow,Math.min(1,(11-ahead)*.32));
    }
    b.moving+=(1-slow-b.moving)*Math.min(1,dt*3.8);
    b.delay+=dt*(1-b.moving);
  }
}

export function createLife(scene,routes) {
  const group=new THREE.Group();
  group.name='Markets, foot traffic and canal trade';
  scene.add(group);
  const {people,boats,stalls}=district(routes);
  group.userData.population={pedestrians:people.length,canoes:boats.length,stalls:stalls.length};
  for (const boat of boats) advance(boat,0);
  routes.boats=boats;
  const atlas=textiles();
  const crowd=lit(atlas,stride), marine=lit(atlas,rowing), goods=lit(atlas,canvasBreeze);
  const batches=[];
  function queue(...args) {
    const q=batch(group,...args);
    batches.push(q);
    return q;
  }
  const pedestrians=[0,1,2,3,null,5,6].map(kind=>kind===null?null:
    [0,1,2,3].map(lod=>queue('Pedestrian '+kind+' / '+lod,person(kind,lod).finish(),
      crowd,[80,240,450,740][lod])));
  const canoes=[0,1,2,3].map(kind=>[0,1,2].map(lod=>
    queue('Acalli '+kind+' / '+lod,canoe(kind,lod),marine,[24,46,141][lod])));
  const vendors=[0,1,2,3,4].map(kind=>[true,false].map(fine=>
    queue('Market '+kind+' / '+fine,stall(kind,fine),goods,fine?30:stalls.length+1,true)));
  const shadows=queue('Street shadows',
    new THREE.PlaneGeometry(1.74,6.5).rotateX(-Math.PI*.5),decal(shadeFragment),1024);
  const wakes=queue('Paddle wakes',
    new THREE.PlaneGeometry(6,13).rotateX(-Math.PI*.5),decal(wakeFragment),228);
  const forward=new THREE.Vector3();
  const nearPeople=[],eastWest=[],northSouth=[];
  let last=0;
  const shadeYaw=Math.atan2(.426,.86);
  return function update(time,eye,eagle,camera) {
    const dt=Math.min(.08,Math.max(0,time-last));
    last=time;
    if (camera) camera.getWorldDirection(forward);
    const limit=camera?1/Math.hypot(1,Math.tan(camera.fov*Math.PI/360)*Math.hypot(1,camera.aspect))-.12:0;
    const pedestrianY=(eye.y-ground-1)**2;
    for (const q of batches) q.mesh.count=0;
    for (const s of stalls) {
      const d=(s.x-eye.x)**2+(s.z-eye.z)**2+pedestrianY;
      vendors[s.kind][d<64**2?0:1].push(s.x,ground,s.z,s.a,1,s.paint,time*2.43+s.x*.13+s.z);
    }
    nearPeople.length=0;
    for (const p of people) {
      if (p.walk) advance(p,time);
      if ((p.x-eye.x)**2+(p.z-eye.z)**2+pedestrianY<36**2) nearPeople.push(p);
    }
    makeRoom(nearPeople,dt);
    for (const p of people) {
      const x=p.x-eye.x,z=p.z-eye.z, d=x*x+z*z+pedestrianY;
      if (d>334**2 || (camera && x*forward.x+z*forward.z+(ground+1-eye.y)*forward.y < limit*Math.sqrt(d)-3.6)) continue;
      const lod=d<12**2?0:d<37**2?1:d<98**2?2:3;
      const bridge=p.walk?.bridge;
      let y=ground;
      if (bridge) {
        const u=Math.abs(bridge.rot?p.z-bridge.z:p.x-bridge.x)-bridge.span*.5;
        y=Math.max(ground,3.44-Math.max(0,u-.18)*.47);
      }
      if (eagle && d<28**2) {
        const ex=eagle.x-p.x,ez=eagle.z-p.z;
        const distance=ex*ex+ez*ez+(eagle.y-y-1.4)**2;
        const target=Math.max(0,Math.min(1,(49-distance)/30));
        p.alert+=(target-p.alert)*Math.min(1,dt*(target>p.alert?12:2.5));
        const yaw=Math.atan2(ex,ez)-p.a;
        p.glance+=(Math.sin(yaw)*.93-p.glance)*Math.min(1,dt*9.01);
      } else p.alert=0;
      pedestrians[p.kind][lod].push(p.x,y,p.z,p.a,p.size,p.paint,
        p.seed+time*p.rate,p.walk?1:0,p.alert*(p.seed<Math.PI?-1:1),p.glance);
      if (d<151**2 && !bridge) shadows.push(p.x+p.size*1.083,ground+.016,p.z+p.size*2.174,shadeYaw,p.size,p.paint,p.seed+time*p.rate,p.walk?1:0,p.a);
    }
    eastWest.length=northSouth.length=0;
    for(const b of boats) {
      advance(b,time-b.delay);
      if ((b.x-eye.x)**2+(b.z-eye.z)**2<164**2) {
        if (Math.abs(Math.cos(b.a))>.95 && !b.walk.dx) northSouth.push(b);
        if (Math.abs(Math.sin(b.a))>.95 && !b.walk.dz) eastWest.push(b);
      }
    }
    giveWay(eastWest,northSouth,dt);
    for(const b of boats) {
      const x=b.x-eye.x,z=b.z-eye.z,d=x*x+z*z+eye.y**2;
      if (d>315**2 || (camera && x*forward.x+z*forward.z-eye.y*forward.y < limit*Math.sqrt(d)-12)) continue;
      const angle=b.a+.021*Math.sin(time*1.53+b.seed);
      const phase=b.seed+(time-b.delay*.81)*b.rate;
      canoes[b.kind][d<33**2?0:d<97**2?1:2].push(b.x,0,b.z,angle,b.size,b.paint,phase);
      wakes.push(b.x-Math.sin(angle)*3.35*b.size,.024,b.z-Math.cos(angle)*3.35*b.size,
        angle,b.size,b.paint,phase,b.moving);
    }
    for (const q of batches) q.flush();
  };
}

// Build-time access to the original sculptors for the native renderer.
export {Shape, person, stall, canoe, textiles, harvest, basket, urn}
