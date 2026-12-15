// Hand-cut andesite. Four independent two-metre beds. On the GPU the
// setter can reorder, turn and offset beds anywhere along a continuous
// course. The two atlases keep the same slots as lajas.py.
//
// c++ -std=c++17 -O3 -I/opt/homebrew/opt/webp/include piedra.cpp \
//    -L/opt/homebrew/opt/webp/lib -lwebp -o piedra
// ./piedra FRESH_STUDY_DIRECTORY
#include <webp/encode.h>
#include <algorithm>
#include <cassert>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <limits>
#include <random>
#include <vector>

namespace {
using namespace std;
constexpr int N=3072, A=N/2, B=N/3;
constexpr float L=8.64f, step=L/N, pi=3.14159265359f;
struct V {
  float x,y;
  V operator+(V u)const{return{x+u.x,y+u.y};}
  V operator-(V u)const{return{x-u.x,y-u.y};}
  V operator*(float t)const{return{x*t,y*t};}
};
float dot(V p,V q){return p.x*q.x+p.y*q.y;}
float len(V p){return sqrtf(dot(p,p));}
V unit(V p){return p*(1.f/max(1.e-9f,len(p)));}
float mix(float x,float y,float t){return x+t*(y-x);}
float s(float x){return x*x*(3-2*x);}
float fade(float a,float b,float x){return s(clamp((x-a)/(b-a),0.f,1.f));}
float wrap(float a,float extent){return a-floorf(a/extent)*extent;}
int ring(int a,int n){return a<0?a+n:a>=n?a-n:a;}
uint32_t pcg(uint32_t v){
  v=v*747796405u+2891336453u;
  const auto j=((v>>((v>>28u)+4u))^v)*277803737u;
  return (j>>22u)^j;
}
mt19937 rng{0x1519a269};
float R(float lo=0.f,float hi=1.f){return mix(lo,hi,float(rng()>>8)/16777216.f);}
float rnd(int x,int y,int seed){
  return (pcg(x*0x9e3779b1u+y*0x95d47513u+seed*0x3d29ab65u)>>8)*(2.f/16777216.f)-1;
}
float noise(V p,int nx,int ny,int k){
  const float a=p.x*(nx/L),b=p.y*(ny/L);
  int x=floorf(a),y=floorf(b);
  const float u=s(a-x),v=s(b-y);
  x=ring(x,nx);y=ring(y,ny);
  const int j=ring(x+1,nx),l=ring(y+1,ny);
  return mix(mix(rnd(x,y,k),rnd(j,y,k),u),mix(rnd(x,l,k),rnd(j,l,k),u),v);
}
float f(V p,int n,int k){return noise(p,n,n,k);}
struct Boundary{V n;float d;};
using Shape=vector<V>;
Shape half(const Shape&in,Boundary line,float sign){
  Shape out;
  auto a=in.back();
  for(auto b:in){
    float u=sign*(dot(line.n,a)-line.d),v=sign*(dot(line.n,b)-line.d);
    if((u<0)!=(v<0))out.push_back(a+(b-a)*(u/(u-v)));
    if(v>=0)out.push_back(b);
    a=b;
  }
  return out;
}
struct Rectangle {
  V p{},size{};
  float area=0;
  Rectangle(const Shape&poly){
    V lo{L,L},hi{0,0},a=poly.back();
    for(auto v:poly){
      lo.x=min(lo.x,v.x);lo.y=min(lo.y,v.y);
      hi.x=max(hi.x,v.x);hi.y=max(hi.y,v.y);
      area+=(a.x*v.y-v.x*a.y)*.5f;
      p=p+v;a=v;
    }
    area=abs(area);
    size=hi-lo;p=p*(1.f/poly.size());
  }
};
struct Stone {
  vector<Boundary> edges;
  V midpoint,extent,fall,direction,split;
  float lip,wear,iron,pale,bed,stop,seam,nib,grain;
  Stone(const Shape&poly,Rectangle frame,int lane){
    V a=poly.back();
    for(auto b:poly){
      const V n=unit({a.y-b.y,b.x-a.x});
      if(dot(n,n)>.9f)edges.push_back({n,dot(n,a)});
      a=b;
    }
    midpoint=frame.p;extent=frame.size;
    fall={R(-.005f,.005f),R(-.0058f,.0058f)};
    lip=R(.0008f,.0061f);wear=R(.019f,.067f);
    nib=R(.005f,.054f);
    if(R()<.166f)nib+=.045f;
    iron=R(-.032f,.03f);
    pale=R(-.062f,.057f)+R(-.034f,.034f);
    if(R()<.081f){pale-=.088f;iron-=.017f;}
    bed=R(-.0043f,.0047f);
    direction=unit(V{R(-1,1),R(-1,1)});
    split={R(-.311f,.311f)*extent.x,R(-.285f,.285f)*extent.y};
    stop=R()<.158f?R(.1f,.66f):R(-1.6f,-.06f);
    seam=R(.001f,.0051f);grain=R(.72f,1.54f);
    if(lane==1||lane==3){wear*=1.26f;nib*=1.17f;}
  }
};
struct Node {
  int left=-1,right=-1,stone=-1;
  Boundary line{};
};
vector<Node> tree;
vector<Stone> stones;
int build(const Shape&poly,int level,int lane,float goal){
  int i=tree.size();tree.push_back({});
  Rectangle r(poly);
  float w=r.size.x,h=r.size.y;
  float ratio=w/h;
  const bool chip=r.area>goal*.627f&&r.area<goal*1.41f&&R()<.084f;
  const bool split=level<10&&(r.area>goal*R(.74f,1.671f)||max(w,h)>1.652f||chip);
  if(split){
    for(int k=0;k<7;k++){
      // Change direction in the middle of a bed. Occasionally set a
      // small wedge to make good the broken corner of a larger flag.
      const bool across=level<2||(ratio>R(.97f,1.87f));
      const float slope=R(-1.f,1.f)*(chip?.791f:level<3?.069f:R(.023f,.187f));
      const V n=unit(across?V{1.f,slope}:V{slope,1.f});
      float offset=(across?w:h)*(chip?R(.164f,.42f):R(-.204f,.204f));
      const Boundary line{n,dot(r.p,n)+offset};
      auto a=half(poly,line,-1),b=half(poly,line,1);
      if(a.size()<3||b.size()<3)continue;
      Rectangle l(a),q(b);
      if(min(l.area,q.area)<(chip?.023f:.066f))continue;
      if(!chip&&min({l.size.x,l.size.y,q.size.x,q.size.y})<.213f)continue;
      tree[i].line=line;
      auto j=build(a,level+1,lane,goal),k2=build(b,level+1,lane,goal);
      tree[i].left=j;tree[i].right=k2;
      return i;
    }
  }
  tree[i].stone=stones.size();
  stones.emplace_back(poly,r,lane);
  return i;
}
int beds[4];
const Stone& stone(V p,int b){
  int i=beds[b];
  while(tree[i].left>=0){
    auto h=tree[i].line;i=dot(h.n,p)<h.d?tree[i].left:tree[i].right;
  }
  return stones[tree[i].stone];
}
struct Relief{float h,ash,iron,rough,cavity;};
Relief dress(int i,int j){
  V st{(i+.5f)*step,(j+.5f)*step};
  auto n=[&](int grid,int key){return f(st,grid,key);};
  const float plate=.68f*n(8,107)+.37f*n(24,110)+.19f*n(79,219);
  const float scale=.63f*n(71,518)+.32f*n(187,101)+.26f*n(381,203);
  const float grit=.65f*n(297,263)+.48f*n(709,172)+.292f*n(1382,916)+.29f*rnd(i,j,818);
  const float grain=.34f*n(114,421)+.631f*n(564,231)+.468f*n(1045,910)+.371f*rnd(i,j,819);
  const float vesicle=fade(.497f,.926f,grain-.216f*scale+.134f*grit);
  const float sand=.61f*n(122,73)+.659f*n(269,814)+.38f*n(919,615)+.35f*rnd(i,j,612);
  const float quartz=fade(.69f,1.047f,sand+.079f*plate);
  const float iron=.619f*n(19,441)+.33f*n(56,159)+.243f*n(172,253);
  const int lane=j/(N/4);
  const float t=L/4;
  const float y=st.y-lane*t;
  const float atRim=fade(0,.157f,min(y,t-y));
  auto bend=[&](int k){
    return .014f*n(14,k)+.0087f*n(31,k+1)+.0067f*n(63,k+2)+.0047f*n(201,k+3)
      +.00261f*n(339,k+4)+.00197f*n(978,k+5)+.00134f*rnd(i,j,k+6);
  };
  const float ripple=bend(63),rift=bend(116);
  V p{wrap(st.x+ripple,L),y+atRim*rift};
  const Stone& slab=stone(p,lane);
  float a=1.e3f,b=a;
  for(auto [n,d]:slab.edges){
    float e=dot(p,n)-d;
    if(e<a){b=a;a=e;}else b=min(b,e);
  }
  const V q=p-slab.midpoint;
  const V r=q-slab.split;
  const auto axis=slab.direction;
  const float ridge=dot(q,axis);
  const float seam=abs(dot(r,axis)+.0261f*n(38,114)+.511f*rift);
  const float extent=dot(r,V{-axis.y,axis.x})/len(slab.extent);
  const float active=fade(slab.stop+.107f,slab.stop-.071f,extent);
  const float fracture=fade(slab.seam+.0066f,slab.seam-.0036f,seam)*active;
  // Edge spall in layers, not a uniform fillet. Both sides of an
  // open joint share the same bed of compacted mineral fragments.
  const float broken=fade(.358f,.798f,scale+.32f*sand+.231f*grit);
  const float flake=fade(.341f,.93f,.61f*scale-.357f*iron-.289f*grain);
  const float flint=fade(.43f,.872f,sand+.033f*iron);
  float limit=min(a,.71f*(a+b-slab.nib));
  limit-=slab.lip+.0198f*broken+.0086f*flake+.0037f*scale+.00284f*grit;
  const float gap=fade(.012f,-.003f,limit);
  const float roughed=fade(.048f,-.022f,limit);
  const float perimeter=expf(-max(limit,0.f)/slab.wear);
  const float hollow=fade(.3f,.82f,.64f*plate+.52f*scale+.344f*grit);
  const float stain=fade(.36f,.832f,-.764f*iron+.376f*scale+.235f*sand);
  const float line=noise(st+V{ridge,ridge*.5f},152,32,121);
  float h=slab.bed+dot(q,slab.fall)-.0015f+plate*.0027f+(.00057f*line+.00106f*scale)*slab.grain;
  h+=grit*.00151f+.00093f*grain-.00289f*flake-.00491f*hollow-.00318f*vesicle+.0008f*quartz;
  h-=.0031f*perimeter+.0037f*roughed+.0038f*broken*roughed+.0048f*fracture;
  const float joint=clamp(.872f*gap+.276f*fracture+.146f*perimeter,0.f,1.f);
  const float fill=-.016f+.00391f*plate+.002f*iron+.0021f*grit+.0018f*sand+.0038f*flint;
  h=mix(h,min(fill,h-.0043f),gap);
  // Allow the setter to shuffle beds. Near their borders remove
  // longitudinal shaping before the common line of mortar.
  const float rim=fade(.015f,.001f,min(y,t-y));
  h=mix(h,-.0146f+.001f*grit,rim);
  float ash=.632f+slab.pale+.074f*plate+.059f*scale+.062f*grit+.046f*grain;
  ash+=.024f*line+.089f*quartz-.067f*stain-.139f*vesicle-.043f*hollow;
  ash-=.038f*perimeter+.061f*broken*roughed+.073f*flake+.095f*fracture;
  float color=slab.iron+.031f*iron+.0231f*scale+.031f*stain;
  ash=mix(ash,.436f+.037f*plate+.062f*grit+.108f*flint+.022f*sand,max(rim,joint));
  color*=1.f-max(rim,joint);
  const float rough=clamp(.657f+.109f*scale+.094f*grit+.238f*joint+.14f*vesicle+.067f*hollow-.076f*quartz,.359f,.944f);
  return {clamp(h,-.020f,.005f),ash,color,rough,.14f*joint+.113f*vesicle+.059f*hollow};
}
uint8_t pack(float a){return static_cast<uint8_t>(clamp(roundf(a*255.f),0.f,255.f));}
void bake(const filesystem::path&path,const vector<uint8_t>&field,int dim,bool lossless){
  if(filesystem::exists(path))throw logic_error("Use a new study directory");
  uint8_t*out=nullptr;
  assert(field.size()==size_t(dim*dim*4));
  size_t n=lossless?WebPEncodeLosslessRGBA(field.data(),dim,dim,dim*4,&out):
    WebPEncodeRGBA(field.data(),dim,dim,dim*4,94.f,&out);
  if(!out||n==0)throw runtime_error("Cannot encode "+path.string());
  ofstream file(path,ios::binary);
  file.write(reinterpret_cast<char*>(out),n);
  file.close();WebPFree(out);
  if(!file)throw runtime_error("Cannot write "+path.string());
  printf("%s %zu bytes\n",path.string().c_str(),n);
}
void maps(const filesystem::path&path){
  const float target[4]{.809f,.677f,.964f,.536f};
  for(int k=0;k<4;k++){
    size_t old=stones.size();
    beds[k]=build({{0,0},{L,0},{L,L*.25f},{0,L*.25f}},0,k,target[k]);
    printf("Bed %d, %zu stones\n",k,stones.size()-old);
  }
  fflush(stdout);
  vector<Relief> row(6*N);
  vector<Relief> grid(B*B);
  vector<uint8_t> albedo(A*A*4),shape(B*B*4);
  for(int j=0;j<N;j+=6){
    for(int y=0;y<6;y++)for(int i=0;i<N;i++)row[y*N+i]=dress(i,j+y);
    auto average=[&](int i,int y,int dim){
      Relief v{};
      for(int pad=0;pad<dim;pad++)for(int k=0;k<dim;k++){
        auto q=row[(y+pad)*N+i+k];
        v.h+=q.h;v.ash+=q.ash;v.iron+=q.iron;v.rough+=q.rough;v.cavity+=q.cavity;
      }
      float inv=1.f/(dim*dim);
      return Relief{v.h*inv,v.ash*inv,v.iron*inv,v.rough*inv,v.cavity*inv};
    };
    for(int y=0;y<6;y+=2)for(int i=0;i<N;i+=2){
      auto t=average(i,y,2);
      auto p=&albedo[((j+y)/2*A+i/2)*4];
      p[0]=pack(t.ash+.023f+t.iron);
      p[1]=pack(t.ash-.009f-.239f*t.iron);
      p[2]=pack(t.ash-.032f-.626f*t.iron);
      p[3]=max(3,int(pack((t.h+.020f)/.025f))/3*3);
    }
    for(int y=0;y<6;y+=3)for(int i=0;i<N;i+=3)
      grid[(j+y)/3*B+i/3]=average(i,y,3);
  }
  struct Ray{int x,y;float inv;};
  Ray horizon[12][7];
  for(int k=0;k<12;k++){
    float angle=k*(pi/6.f);int i=0;
    for(int d:{1,2,3,5,9,16,27}){
      int x=lroundf(d*cosf(angle)),y=lroundf(d*sinf(angle));
      horizon[k][i++]={x,y,B/(L*sqrtf(x*x+y*y))};
    }
  }
  double acc[6]{};
  for(int y=0;y<B;y++)for(int x=0;x<B;x++){
    const auto&g=grid[B*y+x];
    auto h=[&](int dx,int dy){return grid[B*ring(y+dy,B)+ring(x+dx,B)].h;};
    float a=(h(-1,0)-h(1,0))*B/(2.f*L);
    float b=(h(0,-1)-h(0,1))*B/(2.f*L);
    const float mag=.5f/sqrtf(1.f+a*a+b*b);
    float obscured=0;
    for(auto&r:horizon){
      float m=0;
      for(auto [i,j,inv]:r)m=max(m,(h(i,j)-g.h-.00052f)*inv);
      obscured+=m*m/(1.f+m*m);
    }
    auto p=&shape[4*(B*y+x)];
    p[0]=pack(.5f+a*mag);p[1]=pack(.5f+b*mag);
    p[2]=pack(g.rough);
    p[3]=pack(max(.163f,1.f-g.cavity-obscured/11.42f));
    acc[0]+=g.ash;acc[1]+=g.h*1000;acc[2]+=a*a;acc[3]+=b*b;
    acc[4]+=g.rough;acc[5]+=p[3]/255.f;
  }
  printf("Mean Y, mm, slopes^2, roughness, visibility");
  for(auto x:acc)printf(" %.5f",x/(B*B));
  printf("\n");
  bake(path/"lajas.webp",albedo,A,false);
  bake(path/"trace_lajas.webp",shape,B,true);
}
}
int main(int argc,char**argv){
  if(argc!=2)return 2;
  filesystem::path path(argv[1]);
  if(!filesystem::create_directories(path))return 3;
  maps(path);
}
