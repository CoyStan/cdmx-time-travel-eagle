// Rest-pose visibility baker for two-sided sheets, hair and clothing.
// Receives packed game vertices on stdin and writes four bytes per vertex.
// X/Y are cosine-weighted visibility on the two sides. Z/W carry ranges
// for thin material transmission and future remapping. No external library.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>
#include <thread>
#include <atomic>
#include <limits>

using namespace std;
struct Vec {
    float x,y,z;
    Vec operator+(Vec v) const {return {x+v.x,y+v.y,z+v.z};}
    Vec operator-(Vec v) const {return {x-v.x,y-v.y,z-v.z};}
    Vec operator*(float t) const {return {x*t,y*t,z*t};}
    Vec inv() const {return {1.f/x,1.f/y,1.f/z};}
    float at(int k) const {return k==0?x:k==1?y:z;}
    float dot(Vec v) const {return x*v.x+y*v.y+z*v.z;}
    Vec cross(Vec v) const {return {y*v.z-z*v.y,z*v.x-x*v.z,x*v.y-y*v.x};}
    Vec unit() const {return *this*(1.f/sqrtf(max(1e-14f,dot(*this))));}
};
struct Vertex{
    Vec p;
    int8_t normal[4];
    float u,v;
    uint8_t tint[4];
    int16_t bone[4];
    uint8_t edge[4];
};
static_assert(sizeof(Vertex)==40,"Update for the vertex format");
struct Box {
    Vec lo={1e30f,1e30f,1e30f}, hi={-1e30f,-1e30f,-1e30f};
    void grow(Vec p){
        lo={min(lo.x,p.x),min(lo.y,p.y),min(lo.z,p.z)};
        hi={max(hi.x,p.x),max(hi.y,p.y),max(hi.z,p.z)};
    }
    bool hit(Vec p,Vec inv,float limit) const {
        const Vec a=lo-p,b=hi-p;
        float x0=a.x*inv.x,x1=b.x*inv.x;
        float y0=a.y*inv.y,y1=b.y*inv.y;
        float z0=a.z*inv.z,z1=b.z*inv.z;
        const float near=max(max(min(x0,x1),min(y0,y1)),min(z0,z1));
        const float far=min(min(max(x0,x1),max(y0,y1)),max(z0,z1));
        return near<limit&&far>0&&near<=far;
    }
};
struct Face{
    Vec p,e1,e2,centroid;
    int mask;
    float u,du,dv,v,vu,vv;
};
struct Node{
    Box bounds;
    int offset,count,axis;
};
vector<Vertex> verts;
vector<Face> faces;
vector<Node> tree;
vector<uint8_t> masks[256];
vector<uint8_t> result;
int N;
float range,epsilon;
int build(int lo,int hi,int id){
    Box centers;
    Node node;
    for(int i=lo;i<hi;i++){
        const auto &f=faces[i];
        node.bounds.grow(f.p);node.bounds.grow(f.p+f.e1);node.bounds.grow(f.p+f.e2);
        centers.grow(f.centroid);
    }
    node.offset=lo;node.count=hi-lo;node.axis=0;
    if(node.count>6){
        Vec diag=centers.hi-centers.lo;
        int k=diag.x>=diag.y?0:1;
        if(diag.z>diag.at(k))k=2;
        int mid=(lo+hi)/2;
        nth_element(faces.begin()+lo,faces.begin()+mid,faces.begin()+hi,[k](const Face& a,const Face& b){
            return a.centroid.at(k)<b.centroid.at(k);
        });
        node.offset=(int)tree.size();node.count=0;node.axis=k;
        tree.resize(tree.size()+2);
        build(lo,mid,node.offset);
        build(mid,hi,node.offset+1);
    }
    tree[id]=node;
    return id;
}
inline float closest(Vec p,Vec d){
    const Vec inv=d.inv();
    float distance=range;
    int stack[64],depth=0;
    stack[depth++]=0;
    while(depth){
        const auto &node=tree[stack[--depth]];
        if(!node.bounds.hit(p,inv,distance))continue;
        if(node.count==0){
            const int back=int(d.at(node.axis)<0);
            stack[depth++]=node.offset+1-back;
            stack[depth++]=node.offset+back;
            continue;
        }
        for(int k=node.offset;k<node.offset+node.count;k++){
            const auto &f=faces[k];
            const auto h=d.cross(f.e2);
            const float det=f.e1.dot(h);
            if(fabsf(det)<1e-12f)continue;
            const float scale=1.f/det;
            const auto s=p-f.p;
            float u=s.dot(h)*scale;
            if(u<0||u>1)continue;
            const auto q=s.cross(f.e1);
            float v=d.dot(q)*scale;
            if(v<0||u+v>1)continue;
            float t=f.e2.dot(q)*scale;
            if(t<epsilon||t>distance)continue;
            if(f.mask>=0){
                float x=1024.f*(f.u+f.du*u+f.dv*v);
                float y=1024.f*(f.v+f.vu*u+f.vv*v);
                if(masks[f.mask][(int(x)&1023)|((int(y)&1023)<<10)]<109)continue;
            }
            distance=t;
            if(t<epsilon*3)return distance;
        }
    }
    return distance;
}
inline uint8_t toByte(float x){return uint8_t(255.f*clamp(x,0.f,1.f)+.5f);}
void integrate(int index){
    auto &v=verts[index];
    Vec normal=Vec{float(v.normal[0]),float(v.normal[1]),float(v.normal[2])}.unit();
    if(normal.dot(normal)<.7f)return;
    Vec tangent=normal.cross(fabsf(normal.x)>.82f?Vec{0,0,1}:Vec{1,0,0}).unit();
    Vec across=tangent.cross(normal);
    // Scramble each golden-angle sequence over longitude. A separate pair
    // of origins reduces self hits on smoothly interpolated normals.
    float angle=(uint32_t(index*2654435761U)>>12)*(6.28318531f/1048576.f);
    float x=cosf(angle),y=sinf(angle);
    float vis[2]={},clear[2]={};
    for(int j=0;j<N;j++){
        float r2=(float(j)+.5f)/float(N),z=sqrtf(1.f-r2);
        Vec d=(tangent*x+across*y)*sqrtf(r2);
        const float rot=-.737368878f*x-.675490294f*y;
        y=.675490294f*x-.737368878f*y;x=rot;
        for(int side=0;side<2;side++){
            const float sign=side?-1.f:1.f;
            Vec u=normal*sign;
            float t=closest(v.p+u*epsilon,d+u*z);
            float a=t/range;
            vis[side]+=a*(2.f-a);
            clear[side]+=min(a*5.f,1.f);
        }
    }
    for(int side=0;side<2;side++){
        result[index*4+side]=toByte(vis[side]/N);
        result[index*4+side+2]=toByte(clear[side]/N);
    }
}
template<class T>void receive(T *p,size_t n){
    if(fread(p,sizeof(T),n,stdin)!=n)exit(2);
}
int main(){
    int count,indices,layers;
    receive(&count,1);receive(&indices,1);receive(&N,1);receive(&layers,1);
    receive(&range,1);receive(&epsilon,1);
    for(int i=0;i<layers;i++){
        uint32_t layer;
        receive(&layer,1);
        masks[layer].resize(1024*1024);
        receive(masks[layer].data(),1024*1024);
    }
    verts.resize(count);receive(verts.data(),count);
    vector<uint32_t> ix(indices);receive(ix.data(),indices);
    faces.reserve(indices/3);
    for(int i=0;i<indices;i+=3){
        auto &a=verts[ix[i]],&b=verts[ix[i+1]],&c=verts[ix[i+2]];
        int layer=a.tint[3];
        Vec u=b.p-a.p,v=c.p-a.p;
        Vec n=u.cross(v);
        if(n.dot(n)<1e-23f)continue;
        faces.push_back({a.p,u,v,(a.p+b.p+c.p)*(1.f/3.f),
            masks[layer].empty()?-1:layer,a.u,b.u-a.u,c.u-a.u,a.v,b.v-a.v,c.v-a.v});
    }
    tree.resize(1);build(0,(int)faces.size(),0);
    result.assign(count*4,255);
    atomic<int> next(0);
    auto work=[&]{
        for(int base=next.fetch_add(96);base<count;base=next.fetch_add(96)){
            for(int j=base;j<min(count,base+96);j++)integrate(j);
        }
    };
    vector<thread> workers;
    for(unsigned k=1;k<min(thread::hardware_concurrency(),6u);k++)workers.emplace_back(work);
    work();
    for(auto &w:workers)w.join();
    return fwrite(result.data(),1,result.size(),stdout)==result.size()?0:3;
}
