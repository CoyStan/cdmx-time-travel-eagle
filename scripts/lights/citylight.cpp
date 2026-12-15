#include "integration.h"
// De-noise the incident field without filtering the albedo or crossing
// a crease. Use actual distance to the two tangent planes, including
// texels on a neighbouring page. Reads are exclusively from the raw pass.
void filter(Atlas& field,int passes){
    const int n=field.n;
    const float inv=1.f/(.31f*field.spacing);
    for(int k=0;k<passes;k++){
        auto dest=field.results;
        for(size_t id=0;id<field.pages.size();id++){
            const auto& page=field.pages[id];
            int axis=page.layer/2,a=(axis+1)%3,b=(axis+2)%3;
            for(int i=0;i<n*n;i++){
                const auto& pixel=page.points[i];
                if(!pixel.set())continue;
                const auto& self=field.results[id][i];
                const V p=field.position(page,i),normal=pixel.direction();
                Result out=self;
                float mass=1;
                for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
                    if(x==0&&y==0)continue;
                    int u=i%n+x,v=i/n+y;
                    int at=int(id);
                    if(u<0||v<0||u>=n||v>=n){
                        I other=page.block;
                        other[a]+=(u<0?-1:u>=n);
                        other[b]+=(v<0?-1:v>=n);
                        if(other[a]<0||other[b]<0||other[a]>=field.count[a]||other[b]>=field.count[b])continue;
                        at=field.indices[field.address(other,page.layer)];
                        if(at<0)continue;
                        u=(u+n)%n;v=(v+n)%n;
                    }
                    int q=u+v*n;
                    auto& near=field.pages[at];
                    if(!near.points[q].set())continue;
                    const auto& value=field.results[at][q];
                    V delta=field.position(near,q)-p;
                    V direction=near.points[q].direction();
                    float plane=max(fabsf(dot(delta,normal)),fabsf(dot(delta,direction)));
                    float hinge=square(max(0.f,dot(direction,normal)));
                    float aperture=(value.access-self.access)*(k?.0f:3.89f);
                    float contrast=dot(value.colour.low-self.colour.low,{1.1f,2.2f,.7f});
                    float weight=(x&&y?.416f:.731f)*square(hinge)/
                        (1+square(plane*inv)+aperture*aperture+contrast*contrast);
                    out.add(value,weight);mass+=weight;
                }
                out.scale(1.f/mass);
                dest[id][i]=out;
            }
        }
        field.results.swap(dest);
    }
}
void run(){
    int h[6];load(h,6);
    if(h[0]!=0x31454741&&h[0]!=0x32454741)throw runtime_error("Expected a scene");
    const int cores=h[1],samples=h[2],hops=h[3],areas=h[4],models=h[5];
    if(cores<1||cores>8||samples<0||areas<1||areas>32||models<1)throw runtime_error("Scene settings");
    vector<Atlas> regions(areas);
    Buildings buildings(cores);
    for(int i=0;i<models;i++)buildings.mesh([&](V a,V b,V c,V n,int,int){
        for(auto& region:regions)region.face(a,b,c,n);
    });
    fprintf(stderr,"%.2fs  %lld triangles, %lld vertices\n",elapsed(),buildings.triangles,buildings.vertices);
    size_t total=0;
    for(auto& r:regions){
        size_t count=r.samples();total+=count;
        size_t words=r.indices.size()+r.pages.size()*r.n+count*2;
        fprintf(stderr,"%d,%d  %d samples/m x2, %zu oriented pages, %zu texels. %.1f MiB\n",
            r.from[0],r.from[2],r.n,r.pages.size(),count,double(words)*4/(1<<20));
    }
    if(!samples)return;
    buildings.rays.build();
    fprintf(stderr,"%.2fs  Acceleration structures ready. %zu camera-independent paths requested.\n",elapsed(),total*samples);
    vector<u32> storage(4+areas*8);storage[0]=h[0];storage[2]=areas;storage[3]=samples;
    for(int i=0;i<areas;i++){
        Atlas& r=regions[i];
        r.allocate();
        atomic<int> next(0),done(0);
        atomic<long long> rays(0),shadows(0),trapped(0),closed(0);
        vector<thread> workers;
        for(int j=0;j<cores;j++)workers.emplace_back([&](){
            Integrator kernel{buildings,samples,hops};
            for(;;){
                size_t q=next++;
                if(q>=r.pages.size())break;
                auto& page=r.pages[q];
                for(int b=0;b<r.n*r.n;b++){
                    if(!page.points[b].set())continue;
                    V p=r.position(page,b),n=page.points[b].direction();
                    u32 seed=permute(u32(floori(128*p.x)))^permute(u32(floori(128*p.y))+11651u)^permute(u32(floori(128*p.z))+5175021u);
                    r.results[q][b]=kernel.integrate(p,n,seed);
                    if(maximum(r.results[q][b].colour.low+r.results[q][b].colour.high)==0)
                        page.points[b]=Texel{};
                }
                int k=++done;
                if(k==1||k%max(1ul,r.pages.size()/20)==0)fprintf(stderr,"%.2fs  District %d, %d / %zu\n",elapsed(),i,k,r.pages.size());
            }
            rays.fetch_add(kernel.traced);shadows.fetch_add(kernel.solar);
            trapped.fetch_add(kernel.trapped);closed.fetch_add(kernel.closed);
        });
        for(auto& t:workers)t.join();
        buildings.rays.check();
        fprintf(stderr,"%.2fs  %lld diffuse and %lld solar queries\n",elapsed(),rays.load(),shadows.load());
        fprintf(stderr,"%.2fs  %zu retained, %lld slivers and %lld enclosed\n",elapsed(),r.samples(),trapped.load(),closed.load());
        filter(r,samples<=24?2:1);
        r.serialise(storage,4+i*8);
        r.results.clear();
    }
    storage[1]=u32(storage.size());
    if(fwrite(storage.data(),4,storage.size(),stdout)!=storage.size())throw runtime_error("Output failure");
    fprintf(stderr,"%.2fs  Packed %zu bytes\n",elapsed(),4*storage.size());
}
int main(){
    elapsed();
    try{run();return 0;}catch(const exception& ex){fprintf(stderr,"%s\n",ex.what());return 1;}
}
