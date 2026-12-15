// Directional irradiance of the street, at arbitrary positions in air.
// Each probe samples the *radiance* sphere. The analytic cosine integral
// retains coloured first moments, the five independent second moments
// of luminance, and distances to solid geometry around the probe.
#include "integration.h"

#include "coefficients.h"
struct Region {
    int x,z,width,length,height,res;
    int nx,ny,nz;
    float spacing;
    size_t size;
    Region(){
        int d[6];load(d,6);
        x=d[0];z=d[1];width=d[2];length=d[3];height=d[4];res=d[5];
        if(res<2||res>16||min({width,length,height})<2)throw runtime_error("Grid extent");
        nx=width*res/2;ny=height*res/2;nz=length*res/2;
        spacing=2.f/res;size=size_t(nx)*ny*nz;
    }
    V point(size_t k)const{
        return V{float(x),0,float(z)}+V{float(k%nx)+.5f,float(k/(nx*nz))+.5f,float(k/nx%nz)+.5f}*spacing;
    }
};
constexpr int checks=14;
struct Sample {
    Coefficients morning{},day{};
    float open=0;
    Pair reference[checks]{};
    V dir[checks]{};
    void trace(Integrator& kernel,V p,u32 seed,u32* out,float cell,Evaluation& validation,bool validate){
        Random rng{permute(seed)};
        // Distances in six directions include solid walls and large
        // awnings. Ignore tiny leaves here. Their transmission is already
        // part of the path integral.
        u32 hull=0;
        int free=0;
        for(int k=0;k<6;k++){
            V v=unit3(k/2)*(k%2?1.f:-1.f);
            Intersection t;
            Surface s;
            float a=1.535f*cell;
            if(kernel.world.cast(World::ray(p,v,a),t,s,.97f))a=t.ray.t1;
            free+=a>cell*.194f;
            hull|=u32(roundf(31.f*sat(a/(cell*1.535f))))<<(5*k);
        }
        if(free<2)return;
        const float offset=rng.next();
        const int n=kernel.samples;
        if(validate)for(int k=0;k<checks;k++){
            float y=1-2*rng.next(),angle=2*pi*rng.next();
            float r=sqrtf(1-y*y);
            dir[k]={r*cosf(angle),y,r*sinf(angle)};
        }
        for(int index=0;index<n;index++){
            float y=1-2*(index+.5f)/n,alpha=frac(index*.61803399f+offset);
            float h=sqrtf(1-y*y);
            V d{h*cosf(2*pi*alpha),y,h*sinf(2*pi*alpha)};
            float clear=0;
            Pair value=kernel.path(p,d,rng,clear);
            morning.sample(d,value.low,clear>0);
            day.sample(d,value.high,clear>0);
            open+=clear;
            if(validate)for(int k=0;k<checks;k++)reference[k]+=value*(max(0.f,dot(d,dir[k]))*4.f/n);
        }
        if(luma(morning.mean+day.mean)<.027f*n)return;
        out[0]=hull|0x80000000u;
        morning.packTo(out+1,n,open/n);
        day.packTo(out+6,n,open/n);
        if(validate)for(int k=0;k<checks;k++){
            validation.include(Coefficients::evaluate(out+1,dir[k]),reference[k].low);
            validation.include(Coefficients::evaluate(out+6,dir[k]),reference[k].high);
        }
    }
};
void run(){
    int h[6];load(h,6);
    if(h[0]!=0x31434741)throw runtime_error("Expected a light volume job");
    const int cores=h[1],samples=h[2],hops=h[3],areas=h[4],models=h[5];
    if(cores<1||cores>8||samples<0||areas<1||areas>32||models<1)throw runtime_error("Scene settings");
    vector<Region> regions(areas);
    Buildings city(cores);
    for(int i=0;i<models;i++)city.mesh([](V,V,V,V,int,int){});
    size_t total=0;
    for(auto& r:regions)total+=r.size;
    fprintf(stderr,"%.2fs  %lld triangles, %zu probes, %.3g MiB runtime\n",elapsed(),city.triangles,total,total*24./1048576);
    if(!samples)return;
    if(total>2800000)throw runtime_error("Split regions to limit workbench storage");
    city.rays.build();
    vector<u32> output(4+8*regions.size());
    output[0]=h[0];output[2]=areas;output[3]=samples;
    vector<Evaluation> eval(cores);
    for(int i=0;i<areas;i++){
        const Region& r=regions[i];
        unsigned base=4+8*i,start=output.size();
        output[base]=r.x;output[base+1]=0;output[base+2]=r.z;output[base+3]=r.res;
        output[base+4]=r.nx;output[base+5]=r.ny;output[base+6]=r.nz;output[base+7]=start;
        output.resize(output.size()+11*r.size);
        vector<thread> workers;
        atomic<size_t> cursor=0,valid=0;
        atomic<long long> rays=0,shadows=0;
        for(int j=0;j<cores;j++)workers.emplace_back([&,j](){
            Integrator kernel{city,samples,hops};
            for(;;){
                size_t block=cursor.fetch_add(32);
                if(block>=r.size)break;
                if(block%65536==0)fprintf(stderr,"%.2fs  Angular district %d, %zu / %zu\n",elapsed(),i,block,r.size);
                for(size_t k=block;k<min(r.size,block+32);k++){
                    V p=r.point(k);
                    u32 seed=permute(u32(floori(128*p.x)))^permute(u32(floori(128*p.y))+11651u)^permute(u32(floori(128*p.z))+5175021u);
                    u32* out=output.data()+start+11*k;
                    Sample{}.trace(kernel,p,seed,out,r.spacing,eval[j],(k%31)==0);
                    if(out[0])valid++;
                }
            }
            rays.fetch_add(kernel.traced);shadows.fetch_add(kernel.solar);
        });
        for(auto& t:workers)t.join();
        city.rays.check();
        fprintf(stderr,"%.2fs  %zu / %zu usable, %lld diffuse and %lld solar queries\n",
            elapsed(),valid.load(),r.size,rays.load(),shadows.load());
    }
    Evaluation check;
    for(auto& q:eval)check+=q;
    check.show();
    output[1]=u32(output.size());
    if(fwrite(output.data(),4,output.size(),stdout)!=output.size())throw runtime_error("Output failure");
}
int main(){
    elapsed();
    try{run();return 0;}catch(const exception& ex){fprintf(stderr,"%s\n",ex.what());return 1;}
}
