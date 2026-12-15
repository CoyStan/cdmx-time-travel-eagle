#pragma once
// Offline path integration for the live WebGPU renderer. Positions are
// reconstructed from the posed game meshes. All moving light, including
// the sun and water caustics, is evaluated independently during play.
#include "buildings.h"
#include "pages.h"

double elapsed(){
    static auto start=chrono::steady_clock::now();
    return chrono::duration<double>(chrono::steady_clock::now()-start).count();
}
inline u32 permute(u32 x){
    x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;return x;
}
struct Random {
    u32 key;
    float next(){key+=0x9e3779b9u;return (permute(key)>>8u)*(1.f/16777216.f);}
};
struct Frame {
    V x,y,z;
    explicit Frame(V n){
        float sign=copysignf(1,n.z),a=-1.f/(sign+n.z),b=n.x*n.y*a;
        x={1+sign*n.x*n.x*a,sign*b,-sign*n.x};
        y={b,sign+n.y*n.y*a,-n.y};
        z=n;
    }
    V cosine(float radius,float angle)const{
        float radial=sqrtf(radius);
        return (x*cosf(angle*2*pi)+y*sinf(angle*2*pi))*radial+z*sqrtf(1-radius);
    }
};
struct Integrator {
    const Buildings& world;
    int samples,hops;
    long long traced=0,solar=0;
    long long trapped=0,closed=0;
    Pair sun(V p,V n,float leaf,Random& rng) {
        Pair power;
        Intersection t;
        Surface s;
        auto test=[&](V d){
            float cosine=dot(n,d);
            if(cosine<=0&&leaf<=0)return 0.f;
            // A finite disc spreads transport across thin canopy shafts.
            Frame basis(d);
            float r=.00463f*sqrtf(rng.next()),phi=2*pi*rng.next();
            V v=d+(basis.x*sinf(phi)+basis.y*cosf(phi))*r;
            auto ray=World::ray(p+n*copysignf(.003f,cosine),v,420.f,.0023f);
            ++solar;
            if(world.cast(ray,t,s,rng.next()))return 0.f;
            return cosine<0?-cosine*leaf:cosine;
        };
        power.low=lowColour*test(lowSun);
        power.high=highColour*test(highSun);
        return power;
    }
    Pair path(V p,V d,Random& rng,float& open,Pair* reflectedSun=nullptr){
        V throughput=white;
        Pair sum{};
        bool wet=false;
        for(int i=0;i<=hops;i++){
            Intersection q;
            Surface s;
            float plane=d.y<-.00001f&&p.y>0?-p.y/d.y:1.e6f;
            ++traced;
            if(!world.cast(World::ray(p,d,min(plane,235.f),.002f),q,s,rng.next())){
                if(d.y>0){
                    sum+=world.materials.lookup(d)*throughput;
                    if(i==0)open+=1;
                    break;
                }
                if(plane<69.f&&!wet&&i<hops){
                    // The changing focused solar image stays live, in the
                    // water pass. Trace broad reflected environment paths.
                    float fresnel=.021f+.883f*powf(1.f+d.y,5.f);
                    V haze=V{.023f,.061f,.064f}*(1.f-fresnel);
                    sum+=Pair{haze,haze*1.34f}*throughput;
                    throughput=throughput*fresnel;
                    p=p+d*plane;
                    p.y=.012f;
                    d.y=-d.y;
                    wet=true;
                    continue;
                }
                V far{.086f,.082f,.077f};
                sum+=Pair{far,far*1.32f}*throughput;
                break;
            }
            if(i==hops)break;
            p=p+d*q.ray.t1;
            V n=norm(q.ng);
            if(dot(n,d)>0)n=n*(-1.f);
            float transmit=s.kind==25||s.kind==16||s.kind==15?.641f:s.kind==10||s.kind==51?.094f:0.f;
            throughput*=s.colour;
            if(maximum(throughput)<.0018f)break;
            Pair solarLight=sun(p,n,transmit,rng)*throughput;
            sum+=solarLight;
            if(reflectedSun)*reflectedSun+=solarLight;
            if(i+1==hops&&n.y<-.973f)break;
            if(i>=1){
                const float survive=clamp(2.6f*maximum(throughput),.145f,.87f);
                if(rng.next()>=survive)break;
                throughput=throughput/survive;
            }
            if(transmit>0&&rng.next()<transmit/(1+transmit))n=n*(-1.f);
            throughput=throughput*(1+transmit);
            p+=n*.0037f;
            const float radius=rng.next(),theta=rng.next();
            d=Frame(n).cosine(radius,theta);
        }
        return sum;
    }
    Result integrate(V p,V n,u32 seed){
        Random rng{permute(seed)};
        Frame basis(n);
        const float shift=rng.next(),offset=rng.next();
        Result sum{};
        // Test for a genuinely open side. Sliver volumes sealed between
        // two layers of bricks and the reverse faces inside a beam must
        // not blacken the street through a two-centimetre wall.
        int open=0;
        for(int i=0;i<11&&open<2;i++){
            V d=basis.cosine((float(i)+.4f)/11,frac(i*.61803399f+offset));
            if(!world.rays.blocked(World::ray(p+n*.0061f,d,.166f,.003f)))open++;
        }
        if(open<2){trapped++;return sum;}
        // One uniformly shifted Fibonacci disc per texel. Use the same
        // sequence for both sun positions so switching skies cannot move
        // a contour. Aperture is measured on the first segment alone.
        for(int i=0;i<samples;i++){
            V d=basis.cosine((float(i)+shift)/samples,frac(i*.61803399f+offset));
            Pair direct{};
            Pair incoming=path(p+n*.0061f,d,rng,sum.access,&direct);
            sum.colour+=incoming;
            // Derivative of a cosine integral for a small change of
            // normal at a fixed point. Limit singular grazing variance
            // and keep the response to both sun altitudes independent.
            float z=dot(n,d);
            V slope=(d-n*z)/max(.142f,z);
            sum.slope.low+=slope*dot(spectral,incoming.low);
            sum.slope.high+=slope*dot(spectral,incoming.high);
            sum.lowBeam+=dot(spectral,direct.low);
            sum.highBeam+=dot(spectral,direct.high);
        }
        sum.scale(1.f/samples);
        if(sum.access==0&&maximum(sum.colour.low+sum.colour.high)<.011f){closed++;return Result{};}
        return sum;
    }
};
