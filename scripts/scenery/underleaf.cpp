// Rest-pose light transport in a whole tree. For each incident direction
// rasterize the wood and cutout foliage into an orthographic deep shadow
// map. Store the first four distinct interfaces from the sky. A leaf passes
// some of the diffuse light. A piece of timber stops it completely.
// Distances are fractions of the reference tree height.
#include <algorithm>
#include <array>
#include <cstdint>
#include <cstdio>
#include <cmath>
#include <vector>
using namespace std;
struct V {
  float x,y,z;
  V operator+(V b) const{return {x+b.x,y+b.y,z+b.z};}
  V operator-(V b) const{return {x-b.x,y-b.y,z-b.z};}
  V operator*(float s) const{return {x*s,y*s,z*s};}
};
float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
V norm(V a){return a*(1.f/sqrtf(max(1.e-20f,dot(a,a))));}
struct Vertex{
  V p;
  int8_t n[4];
  float u,v;
  uint8_t color[3],id;
  int16_t offset[4];
  uint8_t rim[4];
};
static_assert(sizeof(Vertex)==40);
template<class T> void load(T* p,size_t n){
 if(fread(p,sizeof(T),n,stdin)!=n)exit(2);
}
struct Chart {
 int w,h;
 vector<uint8_t> v;
 void read(){
   load(&w,1);load(&h,1);
   if(w<=0||w>8192||h<=0||h>8192)exit(3);
   v.resize(w*h);load(v.data(),v.size());
 }
 bool cut(float x,float y) const{
   int s=(int)floorf(x*w),t=(int)floorf(y*h);
   return v[clamp(s,0,w-1)+w*clamp(t,0,h-1)]<95;
 }
} broad,tip;
constexpr int N=384,lights=144;
struct Ray{
  float z[4]={-8,-8,-8,-8};
  float energy[4]={1,1,1,1};
  void add(float t,float pass){
    for(int i=0;i<4;i++){
      if(fabsf(z[i]-t)<.0029f){energy[i]=min(pass,energy[i]);return;}
      if(t>z[i]){swap(z[i],t);swap(energy[i],pass);}
    }
  }
  float integral(float z0) const{
    float flux=1;
    for(int i=0;i<4 && z[i]>z0;i++){
      float weight=clamp((z[i]-z0)*176.f,0.f,1.f);
      flux*=1.f-weight*(1.f-energy[i]);
    }
    return flux;
  }
};
struct Estimate{
 float open[2]={0,0},total[2]={0,0};
 void gather(float w,float transmitted){
   int side=w<0;
   open[side]+=abs(w)*transmitted;
   total[side]+=abs(w);
 }
 uint8_t finish(int side) const{
   return uint8_t(lroundf(255*clamp(open[side]/max(.0001f,total[side]),0.f,1.f)));
 }
};
int main(){
  broad.read();tip.read();
  for(int kind=0;kind<6;kind++){
    int nv,ne;
    load(&nv,1);load(&ne,1);
    if(nv<100||nv>200000||ne%3||ne<300||ne>600000)return 4;
    vector<Vertex> data(nv);vector<uint32_t> indices(ne);
    load(data.data(),nv);load(indices.data(),ne);
    vector<Estimate> sum(nv);
    vector<V> local(nv),normal(nv);
    for(auto k:indices)if(k>=nv)return 5;
    for(int i=0;i<nv;i++){
      auto p=data[i].n;
      normal[i]=norm({(float)p[0],(float)p[1],(float)p[2]});
    }
    vector<Ray> field(N*N);
    for(int d=0;d<lights;d++){
      float high=float(1.-2.*(d+.5)/lights);
      float flat=sqrtf(1.f-high*high);
      double az=2.399963229728653*d+.537;
      float c=cos(az),s=sin(az);
      V dir={flat*c,high,flat*s};
      V x={-s,0,c},y={-high*c,flat,-high*s};
      // The sky supplies more diffuse flux than the dark ground.
      float dome=.674f+.326f*high;
      for(int i=0;i<nv;i++){
        auto p=data[i].p-V{0,.562f,0};
        local[i]={N*(.5f+.627f*dot(x,p)),N*(.5f+.627f*dot(y,p)),dot(dir,p)};
      }
      fill(field.begin(),field.end(),Ray{});
      for(int j=0;j<ne;j+=3){
        int ia=indices[j],ib=indices[j+1],ic=indices[j+2];
        auto a=local[ia],b=local[ib],q=local[ic];
        auto dx=b-a,dy=q-a;
        float det=dx.x*dy.y-dx.y*dy.x;
        if(abs(det)<1.e-5f)continue;
        int i0=max(0,(int)floorf(min({a.x,b.x,q.x}))),k0=max(0,(int)floorf(min({a.y,b.y,q.y})));
        int i1=min(N,(int)ceilf(max({a.x,b.x,q.x}))),k1=min(N,(int)ceilf(max({a.y,b.y,q.y})));
        const auto &pa=data[ia],&pb=data[ib],&pc=data[ic];
        const Chart* leaf=pa.id==16?&tip:pa.id==25?&broad:nullptr;
        // Model the fractional transmission of caught laminae. The broad
        // chart stands in for a small spray in front of the actual leaves.
        float through=pa.id==16?.374f:pa.id==25?.562f:0.f;
        for(int k=k0;k<k1;k++)for(int i=i0;i<i1;i++){
          float u=i+.5f-a.x,v=k+.5f-a.y;
          float t=(u*dy.y-v*dy.x)/det,r=(v*dx.x-u*dx.y)/det;
          if(t<0||r<0||t+r>1.f)continue;
          if(leaf&&leaf->cut(pa.u*(1-t-r)+t*pb.u+r*pc.u,pa.v*(1-t-r)+t*pb.v+r*pc.v))continue;
          field[k*N+i].add(a.z+dx.z*t+dy.z*r,through);
        }
      }
      for(int i=0;i<nv;i++){
        V a=local[i];
        if(a.x<0||a.y<0||a.x>=N||a.y>=N)return 6;
        const auto &cell=field[int(a.y)*N+int(a.x)];
        float incidence=dot(normal[i],dir);
        // Fractional step prevents adjacent samples on a sloping cutout
        // from shadowing the very same surface it was integrated from.
        float bias=.0016f+.0011f/max(.218f,abs(incidence));
        sum[i].gather(incidence*dome,cell.integral(a.z+bias));
      }
    }
    vector<array<uint8_t,2>> output(nv);
    for(int i=0;i<nv;i++)output[i]={sum[i].finish(0),sum[i].finish(1)};
    if(fwrite(output.data(),2,nv,stdout)!=(size_t)nv)return 7;
  }
}
