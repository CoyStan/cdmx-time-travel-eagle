// Sparse surface charts. A wall only occupies the pixels of its own
// projection. The stored depth allows the shader to reject another floor
// or the far side of a parapet. The offset inside a stack overlaps by
// 24 cm at either end to prevent seams across sloping surfaces.
#pragma once
#include "day.h"
#include <array>
using I=array<int,3>;
struct Texel {
    float depth=-100.f;
    u32 normal=0;
    bool set()const{return depth>=-.25f;}
    V direction()const{return norm(rgb(normal)*2.f-white);}
};
struct Page {
    I block;
    int layer;
    vector<Texel> points;
    Page(I b,int l,int n):block(b),layer(l),points(n*n){}
};
constexpr V spectral={.2126f,.7152f,.0722f};
struct Result {
    Pair colour{},slope{};
    float access=0,lowBeam=0,highBeam=0;
    void add(const Result& other,float weight){
        colour+=other.colour*weight;slope+=other.slope*weight;
        access+=other.access*weight;lowBeam+=other.lowBeam*weight;highBeam+=other.highBeam*weight;
    }
    void scale(float f){
        colour=colour*f;slope=slope*f;
        access*=f;lowBeam*=f;highBeam*=f;
    }
    static u32 derivative(V gradient,float direct,V energy,int axis){
        float inv=1.f/max(.006f,dot(energy,spectral));
        auto encode=[&](int index){
            float k=clamp(elem(gradient,index)*inv,-1.39f,1.39f);
            return u32(int(roundf(k*22.f))+31);
        };
        return encode((axis+1)%3)+(encode((axis+2)%3)<<6)+(u32(roundf(15.f*sat(direct*inv)))<<12);
    }
    u32 pair(int axis)const{
        return derivative(slope.low,lowBeam,colour.low,axis)|
            (derivative(slope.high,highBeam,colour.high,axis)<<16);
    }
};
struct Address {int x,y,z,layer;};
struct Atlas {
    I from{},count{};
    vector<int> indices;
    vector<Page> pages;
    vector<vector<Result>> results;
    int n;
    float spacing;
    Atlas(){
        int d[6];load(d,6);
        from={d[0],0,d[1]};count={d[2]/2,d[4]/2,d[3]/2};n=d[5];
        if(n<2||n>16||min({count[0],count[1],count[2]})<1)throw runtime_error("Page field size");
        indices.assign(count[0]*count[1]*count[2]*6,-1);
        spacing=2.f/n;
    }
    inline int address(I b,int layer)const{
        return 6*(b[0]+count[0]*(b[2]+count[2]*b[1]))+layer;
    }
    inline void cover(I b,int layer,int pixel,float depth,V normal){
        int& index=indices[address(b,layer)];
        if(index<0){
            index=int(pages.size());
            pages.emplace_back(b,layer,n);
        }
        auto& sample=pages[index].points[pixel];
        if(sample.set()){
            const float order=layer%2?1.f:-1.f;
            // Within the same two metres, prefer the wall closer to the
            // open street. Crossing into a page during the overlap must
            // never displace a surface in the middle of that page.
            bool primary=depth>=0&&depth<2,prior=sample.depth>=0&&sample.depth<2;
            if(primary!=prior){if(prior)return;}
            else if((depth-sample.depth)*order<=0)return;
        }
        sample.depth=depth;
        sample.normal=bytes(normal*.5f+white*.5f);
    }
    void face(V a,V b,V c,V direction){
        const float ax=fabsf(direction.x),ay=fabsf(direction.y),az=fabsf(direction.z);
        const int axis=ax>=ay&&ax>=az?0:ay>=az?1:2;
        const int u=(axis+1)%3,v=(axis+2)%3;
        const int layer=axis*2+int(elem(direction,axis)>0);
        const float s=.5f*n;
        const float x=(elem(a,u)-from[u])*s-.5f,y=(elem(a,v)-from[v])*s-.5f;
        const float h=elem(a,axis)-from[axis];
        V ab=b-a,ac=c-a;
        const float dx1=elem(ab,u)*s,dx2=elem(ac,u)*s;
        const float dy1=elem(ab,v)*s,dy2=elem(ac,v)*s;
        const float dh1=elem(ab,axis),dh2=elem(ac,axis);
        const int x0=max(0,int(ceilf(x+min(0.f,min(dx1,dx2))-.0002f)));
        const int x1=min(n*count[u]-1,floori(x+max(0.f,max(dx1,dx2))+.0002f));
        const int y0=max(0,int(ceilf(y+min(0.f,min(dy1,dy2))-.0002f)));
        const int y1=min(n*count[v]-1,floori(y+max(0.f,max(dy1,dy2))+.0002f));
        if(x0>x1||y0>y1)return;
        const float r=1.f/(dx1*dy2-dx2*dy1);
        // Keep a second copy only when a sample can genuinely be a
        // neighbour of a pixel at the other side of the 2m boundary.
        const float slope=(fabsf(elem(direction,u))+fabsf(elem(direction,v)))/fabsf(elem(direction,axis));
        const float pad=min(.235f,.05f+spacing*slope);
        for(int j=y0;j<=y1;j++)for(int i=x0;i<=x1;i++){
            const float w1=((i-x)*dy2-(j-y)*dx2)*r;
            const float w2=((j-y)*dx1-(i-x)*dy1)*r;
            if(min({w1,w2,1.f-w1-w2})<-.00009f)continue;
            const float d=h+w1*dh1+w2*dh2;
            const int slice=floori(.5f*d);
            if(slice<0||slice>=count[axis])continue;
            if((u==1&&(i+.5f)*spacing<.054f)||(v==1&&(j+.5f)*spacing<.054f)||(axis==1&&d<.054f))continue;
            I t;t[u]=i/n;t[v]=j/n;t[axis]=slice;
            const int pixel=i%n+n*(j%n);
            const float z=d-2.f*slice;
            cover(t,layer,pixel,z,direction);
            if(z<pad&&slice){t[axis]--;cover(t,layer,pixel,z+2,direction);}
            if(z>2-pad&&slice+1<count[axis]){t[axis]++;cover(t,layer,pixel,z-2,direction);}
        }
    }
    V position(const Page& page,int i) const{
        const int axis=page.layer/2;
        float p[3];
        for(int j=0;j<3;j++)p[j]=from[j]+2.f*page.block[j];
        p[axis]+=page.points[i].depth;
        p[(axis+1)%3]+=spacing*(i%n+.5f);
        p[(axis+2)%3]+=spacing*(i/n+.5f);
        return {p[0],p[1],p[2]};
    }
    size_t samples() const{
        size_t sum=0;
        for(auto& page:pages)for(auto& x:page.points)sum+=x.set();
        return sum;
    }
    void allocate(){
        results.resize(pages.size());
        for(auto& v:results)v.resize(n*n);
    }
    // Relative projection indices. Single missing bits cost no light
    // storage. One popcount in WGSL locates a present texel in the row.
    void serialise(vector<u32>& out,unsigned header)const{
        for(int i=0;i<3;i++){
            out[header+i]=from[i];
            out[header+4+i]=count[i];
        }
        out[header+3]=n;out[header+7]=out.size();
        auto table=out.size();
        out.resize(table+indices.size());
        for(size_t k=0;k<pages.size();k++){
            const auto& page=pages[k];
            if(none_of(page.points.begin(),page.points.end(),[](auto& x){return x.set();}))continue;
            const auto data=out.size();
            out[table+address(page.block,page.layer)]=data;
            out.resize(data+n);
            for(int j=0;j<n;j++){
                u32 mask=u32(out.size()-data)<<16;
                for(int i=0;i<n;i++){
                    int b=j*n+i;
                    auto& p=page.points[b];
                    if(!p.set())continue;
                    auto& colour=results[k][b];
                    mask|=1u<<i;
                    u32 z=quant((p.depth+.25f)*.4f);
                    u32 sky=quant(colour.access);
                    out.push_back((z<<24u)|pack(colour.colour.low*.59f));
                    out.push_back((sky<<24u)|pack(colour.colour.high*.59f));
                    if(out[0]==0x32454741)out.push_back(colour.pair(page.layer/2));
                }
                out[data+j]=mask;
            }
        }
    }
};
