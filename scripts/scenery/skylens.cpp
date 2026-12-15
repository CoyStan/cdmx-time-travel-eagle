// Transfer over both sides of small, moving, instanced objects.
// Bake at rest in local metres. Each sample sees the nearest obstruction
// on its half ray, with separate short and long attenuation lengths.
// The runtime retains responsibility for sun, neighbours and the horizon.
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
      if(z>.0019f&&z<t)t=z;
    }
    return t;
  }
};
struct Ray{V d,k;float sky;};
static uint8_t value(float x){return uint8_t(lroundf(255.f*clamp(x,0.f,1.f)));}
static float safe(float d){return 1.f/(abs(d)>.0000001f?d:.0000001f);}
struct Vertex{
  V p;
  int8_t n[4];
  float uv[2];
  uint8_t info[12],transfer[4];
};
static_assert(sizeof(Vertex)==40);
#ifndef SKYLENS_LIBRARY
int main(){
  uint32_t nv,ne,steps;
  Ray rays[512];
  while(fread(&nv,4,1,stdin)==1){
    if(fread(&ne,4,1,stdin)!=1||fread(&steps,4,1,stdin)!=1||!steps||steps>512||nv>1000000||ne%3||ne>9000000)return 2;
    vector<Vertex> points(nv);
    vector<uint32_t> idx(ne);
    if(fread(points.data(),sizeof(Vertex),nv,stdin)!=nv||fread(idx.data(),4,ne,stdin)!=ne)return 3;
    Tree tree;
    tree.faces.reserve(ne/3);
    for(size_t i=0;i<ne;i+=3){
      if(idx[i]>=nv||idx[i+1]>=nv||idx[i+2]>=nv)return 4;
      tree.faces.emplace_back(points[idx[i]].p,points[idx[i+1]].p,points[idx[i+2]].p);
    }
    tree.build(0,(int)tree.faces.size());
    for(uint32_t k=0;k<steps;k++){
      double y=1.-2.*(k+.5)/steps,az=2.399963229728653*k+.87;
      double r=sqrt(1.-y*y);
      V d={float(r*sin(az)),float(y),float(r*cos(az))};
      rays[k]={d,{safe(d.x),safe(d.y),safe(d.z)},float(.67+.33*y)};
    }
    vector<array<uint8_t,4>> out(nv);
    for(size_t i=0;i<nv;i++){
      auto &a=points[i];
      V n=unit({float(a.n[0]),float(a.n[1]),float(a.n[2])});
      float w[2]={0,0},t[2]={0,0},v[2]={0,0};
      for(uint32_t j=0;j<steps;j++){
        const Ray& q=rays[j];
        float dotn=dot(n,q.d);
        if(abs(dotn)<.031f)continue;
        int side=dotn<0.f;
        V start=a.p+n*(side?-.0016f:.0016f);
        float h=tree.hit(start,q.d,q.k,0,1.29f);
        float weight=abs(dotn)*q.sky;
        float fill=1.f-expf(-h*4.13f);
        float close=1.f-expf(-h*18.2f);
        t[side]+=fill*weight;v[side]+=close*weight;w[side]+=weight;
      }
      for(int j=0;j<2;j++){
        out[i][j]=w[j]>0?value(t[j]/w[j]):255;
        out[i][j+2]=w[j]>0?value(v[j]/w[j]):255;
      }
    }
    if(fwrite(out.data(),4,nv,stdout)!=nv)return 5;
  }
}
#endif
