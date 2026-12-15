import * as T from 'three'
import {shore} from './shore.js'
import {count,steps,heights} from './basin-data.js'

// X points south, -Z east. Preserve the bearing to each mountain and bring the
// surrounding basin into the flight model's distance range. Elevation exaggerated.
export function basin(scene,sun) {
  shore(scene)
  const sectors=16, n=count/sectors
  const material=new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:{key:{value:sun}},
    vertexShader:`varying vec3 loc;
    varying vec3 normalW;
    varying float snowline;
    attribute float elevation;
    void main(){
      loc=position;
      normalW=normal;
      snowline=elevation;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`
    varying vec3 loc,normalW;
    varying float snowline;
    uniform vec3 key;
    float hash(vec2 p){
      vec3 u=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
      u+=dot(u,u.yzx+33.33);return fract((u.x+u.y)*u.z);
    }
    float terrain(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
    }
    void main(){
      vec3 dir=normalize(loc-cameraPosition);
      float d=length(loc-cameraPosition);
      vec2 uv=loc.xz+loc.y*.32;
      float grain=terrain(uv*.095)*.24+terrain(uv*.031)*.36+terrain(uv*.011)*.40;
      vec3 n=normalize(normalW);
      if(n.y<0.)n=-n;
      float slope=1.-n.y;
      float ice=smoothstep(3920.,4260.,snowline+(grain-.5)*830.-slope*660.);
      vec3 trees=mix(vec3(.017,.034,.023),vec3(.081,.079,.045),smoothstep(.3,.82,grain));
      vec3 basalt=mix(vec3(.052,.043,.037),vec3(.146,.115,.082),grain);
      vec3 land=mix(trees,basalt,smoothstep(3010.,3800.,snowline+870.*slope));
      land=mix(land,vec3(.85,.905,1.),ice);
      float ndl=max(dot(key,n),0.);
      vec3 col=land*(.65+.59*grain)*(vec3(.31,.46,.62)+vec3(1.8,1.27,.73)*ndl);
      float glow=pow(max(0.,dot(key,dir)),6.);
      vec3 haze=mix(vec3(.29,.425,.56),vec3(1.86,1.22,.67),glow*.76);
      float height=max(loc.y,0.);
      float thin=exp(-height*.0027);
      float atten=exp(-max(d-615.,0.)*(.00019+thin*.000312));
      col=mix(haze,col,atten);
      float lakeMist=(.13+.31*glow)*exp(-height*.031);
      col+=lakeMist*vec3(1.,.81,.59);
      gl_FragColor=vec4(col,1.);
    }`
  })
  for(let s=0;s<sectors;s++){
    const p=[],ix=[],h=[]
    for(let i=0;i<=n;i++){
      const index=(s*n+i)%count,a=index/count*2*Math.PI
      for(let j=0;j<steps;j++){
        const elev=heights[index*steps+j],t=j/(steps-1)
        const radius=1490+5680*t
        const y= Math.max(0,elev-2234)*.302*T.MathUtils.smoothstep(j,0,19)
          +Math.min(0,elev-2234)*.04 - Math.max(0,6-j)*4 + 3.4
        p.push(Math.sin(a)*radius,y,-Math.cos(a)*radius)
        h.push(elev)
        const k=i*steps+j
        if(i&&j)ix.push(k-steps-1,k-1,k,k-steps-1,k,k-steps)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setIndex(ix)
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
    geo.setAttribute('elevation',new T.Float32BufferAttribute(h,1))
    geo.computeVertexNormals()
    const mesh=new T.Mesh(geo,material)
    mesh.name='Basin of Mexico • relief '+s;scene.add(mesh)
  }
}
