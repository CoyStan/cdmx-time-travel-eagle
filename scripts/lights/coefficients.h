#pragma once
#include "day.h"
constexpr V Y={.2126f,.7152f,.0722f};
constexpr float rootScale=.89f;
inline V rotate3(V q){return {q.y,q.z,q.x};}
inline V above(V q,float k){return {max(q.x,k),max(q.y,k),max(q.z,k)};}
inline V pairwise(V n){return n*rotate3(n);}
inline V unit3(int k){return {float(k==0),float(k==1),float(k==2)};}
inline V sum3(V x,V y,V z,V n){return x*n.x+y*n.y+z*n.z;}
inline float luma(V c){return dot(c,Y);}
inline u32 snorm(V c,float v){
    auto ch=[](float x){return u32(int(roundf(clamp(x,-1.f,1.f)*127.f)))&255;};
    return ch(c.x)|(ch(c.y)<<8)|(ch(c.z)<<16)|(ch(v)<<24);
}
inline float signed8(u32 w){return int8_t(w&255)/127.f;}
inline V vec8(u32 x){return {signed8(x),signed8(x>>8),signed8(x>>16)};}
struct Coefficients {
    V mean{},dx{},dy{},dz{},first{},mixed{};
    float sky=0;
    void sample(V direction,V light,bool isSky){
        mean+=light;
        dx+=light*direction.x;
        dy+=light*direction.y;
        dz+=light*direction.z;
        float y=luma(light);
        first+=direction*direction*y;
        mixed+=pairwise(direction)*y;
        if(isSky)sky+=y;
    }
    void packTo(u32* w,int n,float open)const{
        V inv=white/above(mean,1.e-4f);
        float scale=1.f/max(1.e-4f,luma(mean));
        V diagonal=first*(1.5f*scale)-white*.5f;
        w[0]=pack(mean*(rootScale/n))|(u32(quant(open))<<24);
        w[1]=snorm(dx*inv,diagonal.x);
        w[2]=snorm(dy*inv,diagonal.y);
        w[3]=snorm(dz*inv,diagonal.z);
        w[4]=snorm(mixed*(2.f*scale),sky*scale);
    }
    static V evaluate(u32* w,V n){
        V dc=rgb(w[0])*rgb(w[0])/rootScale;
        V linear=sum3(vec8(w[1]),vec8(w[2]),vec8(w[3]),n);
        V diagonal{signed8(w[1]>>24),signed8(w[2]>>24),signed8(w[3]>>24)};
        float quad=1.25f*dot(n*n,diagonal)+1.875f*dot(pairwise(n),vec8(w[4]));
        return dc*above(white*(1+quad)+linear*2.f,.043f);
    }
};
struct Evaluation {
    double signal=0,bias=0,diff=0,mse=0,ref=0;
    uint64_t count=0;
    void include(V estimated,V actual){
        float d=luma(estimated-actual),level=luma(actual);
        diff+=fabsf(d);signal+=level;bias+=d;mse+=d*d;ref+=level*level;count++;
    }
    Evaluation& operator+=(const Evaluation& q){
        signal+=q.signal;bias+=q.bias;diff+=q.diff;mse+=q.mse;ref+=q.ref;count+=q.count;
        return *this;
    }
    void show()const{
        if(!count)return;
        fprintf(stderr,"Validation on %llu held-out cosine integrals. Mean %.6g, bias %+.6g, absolute error %.6g, relative RMSE %.3f%%\n",
            (unsigned long long)count,signal/count,bias/count,diff/count,100*sqrt(mse/max(.00001,ref)));
    }
};
