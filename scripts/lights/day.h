// Radians, metres and scene-linear reflectance. Two illuminants share
// all diffuse paths. Direct visibility remains live and is never packed.
#pragma once
#include "intersect.h"
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstring>
#include <vector>
#include <chrono>
#include <thread>
#include <limits>
#include <string>
#include <stdexcept>

using namespace std;
using V=Float3;
using u32=uint32_t;
constexpr float pi=3.141592653589793f;
inline V operator+(V a,V b){return {a.x+b.x,a.y+b.y,a.z+b.z};}
inline V operator-(V a,V b){return {a.x-b.x,a.y-b.y,a.z-b.z};}
inline V operator*(V a,V b){return {a.x*b.x,a.y*b.y,a.z*b.z};}
inline V operator*(V a,float k){return {a.x*k,a.y*k,a.z*k};}
inline V operator/(V a,float k){return a*(1.f/k);}
inline V operator/(V a,V b){return {a.x/b.x,a.y/b.y,a.z/b.z};}
inline V& operator+=(V& a,V b){return a=a+b;}
inline V& operator*=(V& a,V b){return a=a*b;}
inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
inline V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
inline float len(V a){return sqrtf(dot(a,a));}
inline V norm(V a){return a/max(1.e-9f,len(a));}
inline float elem(V a,int i){return (i==0?a.x:i==1?a.y:a.z);}
inline float maximum(V a){return max(a.x,max(a.y,a.z));}
inline float sat(float q){return max(0.f,min(1.f,q));}
inline float frac(float q){return q-floorf(q);}
inline V mix3(V a,V b,float t){return a+(b-a)*t;}
inline float square(float x){return x*x;}
inline float ramp(float a,float b,float t){float k=sat((t-a)/(b-a));return k*k*(3-2*k);}
inline V under(V a,float m){return {min(a.x,m),min(a.y,m),min(a.z,m)};}
inline unsigned char quant(float s){return (unsigned char)(255.f*sat(s)+.5f);}
inline V rgb(u32 x){return V{float(x&255),float((x>>8)&255),float((x>>16)&255)}*(1.f/255);}
inline u32 bytes(V q){return quant(q.x)+(u32(quant(q.y))<<8)+(u32(quant(q.z))<<16);}
inline u32 pack(V q){return bytes({sqrtf(max(0.f,q.x)),sqrtf(max(0.f,q.y)),sqrtf(max(0.f,q.z))});}
inline V srgb(u32 q){
    auto channel=[](float x){return x<.04045f?x/12.92f:powf((x+.055f)/1.055f,2.4f);};
    V c=rgb(q);return {channel(c.x),channel(c.y),channel(c.z)};
}
inline int floori(float x){return int(floorf(x));}
template<class T> inline void load(T* data,size_t n=1){
    if(fread(data,sizeof(T),n,stdin)!=n)throw runtime_error("Truncated city stream");
}
template<class T> inline void load(vector<T>& data,size_t n){data.resize(n);load(data.data(),n);}
constexpr V white={1,1,1};
const V lowSun=norm({-.426f,.169f,-.86f});
const V highSun=norm({-.426f,1.19f,-.86f});
const V lowColour=V{6.32f,4.49f,2.89f}*(1.146f/pi);
const V highColour=V{7.34f,6.793f,6.062f}*(1.146f/pi);
struct Pair {
    V low={},high={};
    Pair operator+(Pair b)const{return {low+b.low,high+b.high};}
    Pair operator*(float k)const{return {low*k,high*k};}
    Pair operator*(V b)const{return {low*b,high*b};}
    Pair& operator+=(Pair b){low+=b.low;high+=b.high;return *this;}
};
constexpr int skyRes=192;
struct Material {
    vector<u32> maps[48];
    V intensity[48];
    Pair sky[skyRes*skyRes];
    int side;
    Material(){
        int count;load(&count);load(&side);
        if(count<1||count>48||side!=128)throw runtime_error("Material table");
        for(int i=0;i<48;i++)intensity[i]=white;
        float gains[]={1,2.46,1.72,2.31,1.34,3.18,1.23,.94,1};
        for(int i=1;i<=8;i++)intensity[i]=white*gains[i];
        V scans[]={{1,1,1},{1,1,1},{1.15,1.26,1.46},{2.13,3.02,4.53},{1.45,1.91,2.22},{1.14,1.23,1.52},{1.39,1.47,1.5},{2.79,3.09,3.64}};
        for(int i=0;i<8;i++)intensity[27+i]=scans[i];
        for(int i=0;i<count;i++){
            int id;load(&id);
            if(id<0||id>=48)throw runtime_error("Map index");
            auto& a=maps[id];load(a,side*side);
            for(auto& e:a)e=bytes(srgb(e)*intensity[id])|(e&0xff000000u);
        }
        // Integrate the plate onto a cosine-preserving hemispherical
        // map. The solar disc is sampled explicitly, not twice.
        vector<u32> plate;load(plate,1024*512);
        V mean{},noon{};
        for(int j=0;j<skyRes;j++)for(int i=0;i<skyRes;i++){
            float x=(2*i+1)/float(skyRes)-1,z=(2*j+1)/float(skyRes)-1;
            float y=sqrtf(max(0.f,1-x*x-z*z));
            float angle=asinf(y);
            float u=.618652344f+(atan2f(x,-z)+.45992f)/(2*pi);
            float v=.5f-max(.002f,angle-.07152805f*(1-ramp(.36,1.57,angle)))/pi;
            V col=srgb(plate[(floori(1024*u)&1023)+1024*floori(v*512)]);
            V tint=col*V{.862f,.979f,1.147f}*(1.087f+.426f*col.x);
            V horizon=mix3({.84f,.834f,.779f},{.607f,.733f,.898f},ramp(.002,.152,y));
            float a=max(0.f,dot({x,y,z},lowSun));
            float air=.128f*powf(a,4)+.348f*powf(a,24)+.54f*powf(a,165);
            Pair& k=sky[j*skyRes+i];
            k.low=mix3(horizon,tint,ramp(.078f,.169f,y))+V{1,.645f,.376f}*air;
            float b=max(0.f,dot({x,y,z},highSun));
            float mask=1-ramp(.178f,.459f,len(V{x,y,z}-lowSun));
            int offset=(floori(1024*(u-.244f))&1023)+1024*max(0,floori((v-.018f)*512));
            V survey=mix3(col,srgb(plate[offset]),mask);
            V path={expf(-4.684f*y),expf(-3.79f*y),expf(-3.17f*y)};
            V clear=(V{.109f,.255f,.522f}*(white-path)+V{.853f,.902f,.94f}*path)*(.962f+.104f*b*b);
            V cloud=mix3({.732f,.824f,.959f},{1.024f,1.01f,.986f},ramp(.134f,.689f,survey.y))*(.047f+1.64f*powf(survey.y,.884f));
            k.high=mix3(clear,cloud,ramp(.051f,.174f,y)*ramp(.022f,.187f,survey.x-.388f*survey.z))
                +V{1,.962f,.914f}*(.198f*powf(b,9)+1.177f*powf(b,182));
            if(y>0){mean+=k.low;noon+=k.high;}
        }
        mean=mean*(4.f/(pi*skyRes*skyRes));
        noon=noon*(4.f/(pi*skyRes*skyRes));
        for(auto& k:sky){
            k.low*=V{.348f,.44f,.607f}/mean;
            k.high*=V{.381f,.511f,.723f}/noon;
        }
    }
    Pair lookup(V d)const{
        const int x=clamp(int((d.x*.5f+.5f)*skyRes),0,skyRes-1);
        const int z=clamp(int((d.z*.5f+.5f)*skyRes),0,skyRes-1);
        return sky[z*skyRes+x];
    }
    static int layer(int i){
        if(i==60)return 44;
        if(i==55)return 40;
        if(i>=52)return 0;
        if(i>=47)return i-12;
        if(i==32)return 2;
        if(i==46)return 29;
        if(i>=41&&i<=45)return i-11;
        if(i>=30)return 0;
        return i;
    }
    u32 colour(int id,float u,float v)const{
        const auto& a=maps[layer(id)];
        if(a.empty())return 0xffffffffu;
        return a[(floori(u*side)&(side-1))+side*(floori(v*side)&(side-1))];
    }
};
