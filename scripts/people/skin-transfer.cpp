// Transport over the 13 fitted faces, in millimetres. Uses the same
// local BVH as skylens, with a much smaller near limit relative to the
// radius of the subject. No runtime casting or material draw calls.
#include <cstdio>
#include <array>
#include <vector>
#include <algorithm>
#include <cmath>
#include <cstdint>
using namespace std;
struct V {
  float x,y,z;
  float operator[](int d)const{return d==0?x:d==1?y:z;}
  V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
  V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
  V operator*(float s)const{return {x*s,y*s,z*s};}
};
static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static inline V unit(V v){return v*(1.f/sqrtf(max(1.e-12f,dot(v,v))));}
static V low(V a,V b){return {min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)};}
static V high(V a,V b){return {max(a.x,b.x),max(a.y,b.y),max(a.z,b.z)};}
struct Face {
  V p,u,v,centroid;
  Face(V a,V b,V c):p(a),u(b-a),v(c-a),centroid((a+b+c)*(1.f/3.f)){}
};
struct Box {
  V lo={1.e12f,1.e12f,1.e12f},hi={-1.e12f,-1.e12f,-1.e12f};
  int start=0,end=0,left=0,right=0;
  void expand(V a){lo=low(lo,a);hi=high(hi,a);}
  float enter(V p,V k) const {
    const V a=lo-p,b=hi-p;
    const V c={k.x*a.x,k.y*a.y,k.z*a.z},d={k.x*b.x,k.y*b.y,k.z*b.z};
    const V l=low(c,d),h=high(c,d);
    float front=max(max(l.x,l.y),max(l.z,.00002f));
    return min(min(h.x,h.y),h.z)<front?1e12f:front;
  }
};
struct Tree {
  vector<Face> faces;
  vector<Box> boxes;
  int build(int start,int end){
    int id=(int)boxes.size();boxes.emplace_back();
    Box box,spread;
    for(int i=start;i<end;i++){
      auto &t=faces[i];
      box.expand(t.p);box.expand(t.p+t.u);box.expand(t.p+t.v);spread.expand(t.centroid);
    }
    if(end-start<=6){
      box.start=start;box.end=end;
    }else{
      auto a=spread.hi-spread.lo;
      int axis=a.x>=a.y&&a.x>=a.z?0:a.y>=a.z?1:2;
      int m=(start+end)/2;
      nth_element(faces.begin()+start,faces.begin()+m,faces.begin()+end,
        [axis](const Face&a,const Face&b){return a.centroid[axis]<b.centroid[axis];});
      box.left=build(start,m);box.right=build(m,end);
    }
    boxes[id]=box;
    return id;
  }
  float hit(V origin,V dir,V inv,int id,float t) const {
    const Box& b=boxes[id];
    if(b.left){
      int l=b.left,r=b.right;
      float a=boxes[l].enter(origin,inv),z=boxes[r].enter(origin,inv);
      if(a>z){swap(a,z);swap(l,r);}
      if(a<t)t=hit(origin,dir,inv,l,t);
      if(z<t)t=hit(origin,dir,inv,r,t);
    }else for(int i=b.start;i<b.end;i++){
      auto& f=faces[i];
      V h=cross(dir,f.v);
      float d=dot(f.u,h);
      if(fabsf(d)<1.e-11f)continue;
      float g=1.f/d;
      V s=origin-f.p;
      float u=g*dot(s,h);if(u<0||u>1)continue;
      V q=cross(s,f.u);
      float v=g*dot(dir,q);if(v<0||u+v>1)continue;
      float z=dot(f.v,q)*g;
      if(z>.067f&&z<t)t=z;
    }
    return t;
  }
};
#include <cstring>
#include <cstdlib>

struct Node {
 V p;
 int8_t normal[4];
 float u,v;
 uint8_t rgb[3],material;
 int16_t joints[4];
 uint8_t rim[4];
 V n()const{return unit({float(normal[0]),float(normal[1]),float(normal[2])});}
 bool face()const{return material>=17&&material<=20;}
 bool globe()const{return material==22&&u<.5f&&v<.5f;}
 V at()const{return {4.f+(u-.746f)*(248.f/.24f),4.f+(v-.39683f)*(248.f/.24f),0};}
};
static_assert(sizeof(Node)==40);
struct Texel {V p,n;float mark=-1.e9f;};
using Sheet=vector<Texel>;
static uint8_t result[1024][1024][4];
static void project(Sheet& out,const Node& a,const Node& b,const Node& c){
 const V q=a.at(),u=b.at()-q,v=c.at()-q;
 const float area=cross(u,v).z;
 if(fabsf(area)<.0001f)return;
 const V start=low(q,low(b.at(),c.at())),last=high(q,high(b.at(),c.at()));
 for(int y=max(3,int(ceilf(start.y-.5f)));y<=min(252,int(floorf(last.y-.5f)));y++){
  for(int x=max(3,int(ceilf(start.x-.5f)));x<=min(252,int(floorf(last.x-.5f)));x++){
   const V r={x+.5f-q.x,y+.5f-q.y,0};
   const float j=cross(r,v).z/area,k=cross(u,r).z/area,i=1-j-k;
   if(min(i,min(j,k))<-.00001f)continue;
   const V at=a.p*i+b.p*j+c.p*k;
   const V n=unit(a.n()*i+b.n()*j+c.n()*k);
   auto& s=out[y*256+x];
   const float score=at.z+.105f*n.z;
   if(score>s.mark)s={at,n,score};
  }
 }
}
static float safe(float x){return 1.f/(fabsf(x)>.0000006f?x:0.0000006f);}
static float trace(const Tree& t,V p,V d){
 return t.hit(p,d,{safe(d.x),safe(d.y),safe(d.z)},0,60.f);
}
static float sat(float v){return max(0.f,min(1.f,v));}
static uint8_t enc(float v){return uint8_t(sat(v)*255.f+.5f);}
// Divergence of the normal at a scale above pores, below the smile line.
// Measure the divergence in surface millimetres. UV stretch varies across the chart.
static float bend(const Sheet& sheet,int j){
 const auto& p=sheet[j];
 float val=0,weight=0;
 for(int d:{-514,-512,-510,-258,-256,-254,-2,2,254,256,258,510,512,514}){
  const auto& t=sheet[j+d];
  if(t.mark< -1.e5f)continue;
  const V delta=t.p-p.p;
  float distance=dot(delta,delta);
  if(distance<.1f||distance>52)continue;
  const float w=1.f/(1.f+.046f*distance);
  val+=w*dot(delta,t.n-p.n)/distance;
  weight+=w;
 }
 return weight>0?val/weight:0.f;
}
static void bake(unsigned id,const Tree& t,const Sheet& start){
 constexpr int N=96;
 int points=0;
 float mean[4]={};
 const int x0=(id%4)*256,y0=(id/4)*256;
 vector<unsigned char> fill(256*256);
 array<V,N> rays;
 for(int j=0;j<N;j++){
  float r=(j+.5f)/float(N),a=j*2.39996323f;
  rays[j]={cosf(a)*sqrtf(r),sinf(a)*sqrtf(r),sqrtf(1.f-r)};
 }
 for(int y=3;y<=252;y++)for(int x=3;x<=252;x++){
  int k=y*256+x;
  const auto& h=start[k];
  if(h.mark< -1.e5f||dot(h.n,h.n)<.8f)continue;
  const V n=h.n;
  const V u=unit(cross(fabsf(n.x)<.82f?V{1,0,0}:V{0,1,0},n)),v=cross(n,u);
  const V p=h.p+n*.017f;
  const V sub=h.p-n*.023f;
  float fine=0,coarse=0,thin=0;
  for(const V& r:rays){
   const V plane=u*r.x+v*r.y;
   const float along=trace(t,p,plane+n*r.z);
   if(along<59.f){
    fine+=expf(-along/2.16f);
    coarse+=expf(-along/13.37f);
   }
   const float path=trace(t,sub,unit(plane*.59f-n*r.z));
   if(path<59.f)thin+=expf(-path/4.28f);
  }
  // Square root encoding preserves a weak escape signal from a narrow
  // groove on an otherwise exposed forehead or cheek.
  const float bendAt=bend(start,k);
  const float values[4]={sqrtf(fine/N),sqrtf(coarse/N),sqrtf(thin/N),.5f+2.74f*bendAt};
  for(int l=0;l<4;l++){
   mean[l]+=sat(values[l]);
   result[y0+y][x0+x][l]=enc(values[l]);
  }
  fill[k]=1;
  points++;
 }
 // Extend the skin itself into the empty lid and chart border. Bilinear
 // and coarser mip footprints must not draw in unrelated back surfaces.
 for(int pass=0;pass<9;pass++){
  auto old=fill;
  for(int y=0;y<256;y++)for(int x=0;x<256;x++)if(!old[256*y+x]){
   int count=0,sum[4]={0,0,0,0};
   for(int a=max(0,x-1);a<=min(255,x+1);a++)for(int b=max(0,y-1);b<=min(255,y+1);b++)
    if(old[256*b+a]){
      for(int c=0;c<4;c++)sum[c]+=result[y0+b][x0+a][c];
      count++;
    }
   if(count){
    fill[256*y+x]=1;
    for(int c=0;c<4;c++)result[y0+y][x0+x][c]=uint8_t((sum[c]+count/2)/count);
   }else result[y0+y][x0+x][3]=128;
  }
 }
 fprintf(stderr,"Head %2d  %d shaded samples  %.4f %.4f %.4f %.4f\n",id,points,mean[0]/points,mean[1]/points,mean[2]/points,mean[3]/points);
 if(points<9800||mean[1]<mean[0]||!isfinite(mean[3]))exit(3);
}
int main(){
 for(unsigned id=0;id<13;id++){
  uint32_t nv,ne;V pivot;
  if(fread(&nv,4,1,stdin)!=1||fread(&ne,4,1,stdin)!=1||fread(&pivot,sizeof(V),1,stdin)!=1||nv>500000||ne>1200000||ne%3)return 1;
  vector<Node> vertex(nv);
  vector<unsigned> index(ne);
  if(fread(vertex.data(),sizeof(Node),nv,stdin)!=nv||fread(index.data(),4,ne,stdin)!=ne)return 2;
  for(auto& u:vertex)u.p=(u.p-pivot)*1000.f;
  Sheet sheet(256*256);
  Tree t;
  for(size_t i=0;i<ne;i+=3){
   if(max(max(index[i],index[i+1]),index[i+2])>=nv)return 4;
   const Node &a=vertex[index[i]],&b=vertex[index[i+1]],&c=vertex[index[i+2]];
   if(max(max(a.p.y,b.p.y),c.p.y)<-132.f)continue;
   bool skin=a.face()&&b.face()&&c.face();
   if(skin||a.globe()||(a.material==52&&a.u>=2)){
    t.faces.emplace_back(a.p,b.p,c.p);
    if(skin)project(sheet,a,b,c);
   }
  }
  if(!t.faces.size())return 5;
  t.build(0,t.faces.size());
  bake(id,t,sheet);
 }
 return fwrite(result,1,sizeof(result),stdout)==sizeof(result)?0:6;
}
