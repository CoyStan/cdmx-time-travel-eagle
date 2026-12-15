// The distant environment resembles itself at thousands of positions.
// Share angular shapes across similar directional fields but keep both
// RGB means and all six nearest-surface distances exactly per sample.
// Principal-axis splitting is deterministic and entirely local.
#include "coefficients.h"
#include <array>
using Feature=array<float,33>;
struct Entry {
    Feature values;
    float weight=0,coord=0;
    u32 offset=0;
};
float product(const Feature& a,const Feature& b){
    float sum=0;
    for(size_t i=0;i<a.size();i++)sum+=a[i]*b[i];
    return sum;
}
void add(Feature& a,const Feature& b,float w){
    for(size_t i=0;i<a.size();i++)a[i]+=b[i]*w;
}
Feature read(u32* p){
    Feature f;size_t j=0;
    for(int k=0;k<2;k++)for(int i=1;i<=4;i++){
        auto x=p[1+k*5+i];
        for(int b=0;b<4;b++)f[j++]=signed8(x>>(8*b));
    }
    f[32]=float(p[1]>>24)/255.f;
    return f;
}
Feature metric(Feature f){
    for(int k=0;k<2;k++){
        int first=k*16;
        for(int i=0;i<3;i++){
            int j=first+i*4;
            float a=f[j],b=f[j+1],c=f[j+2];
            f[j]=.32f*(a-b);
            f[j+1]=1.153f*(.243f*a+.59f*b+.167f*c);
            f[j+2]=.272f*(c-b);
            f[j+3]*=.49f;
        }
        for(int i=12;i<15;i++)f[first+i]*=.481f;
        f[first+15]*=.231f;
    }
    f[32]*=.195f;
    return f;
}
struct Clusters {
    vector<u32>& source;
    vector<u32> centres,labels;
    vector<Entry> members;
    void classify(size_t left,size_t right,int levels){
        if(left>=right)return;
        Feature mean{};
        float mass=0;
        if(right-left<=2||levels<=0){
            u32 label=u32(centres.size()/9);
            for(size_t k=left;k<right;k++){
                auto& v=members[k];
                add(mean,read(source.data()+v.offset),v.weight);
                mass+=v.weight;
                labels[v.offset/11]=label;
            }
            for(auto& x:mean)x/=mass;
            centres.push_back(quant(mean[32]));
            for(int i=0;i<8;i++){
                auto a=mean.data()+4*i;
                centres.push_back(snorm({a[0],a[1],a[2]},a[3]));
            }
            return;
        }
        for(size_t k=left;k<right;k++){
            auto& v=members[k];add(mean,v.values,v.weight);mass+=v.weight;
        }
        for(auto& x:mean)x/=mass;
        Feature axis{};
        float maxdev=0;
        for(size_t k=left;k<right;k++){
            Feature e=members[k].values;
            add(e,mean,-1);
            if(float d=product(e,e);d>maxdev){maxdev=d;axis=e;}
        }
        if(maxdev<.000001f){classify(left,right,0);return;}
        for(int j=0;j<4;j++){
            Feature next{};
            float b=product(mean,axis),factor=0;
            for(size_t k=left;k<right;k++){
                auto& v=members[k];
                float w=(product(v.values,axis)-b)*v.weight;
                factor+=w;
                add(next,v.values,w);
            }
            add(next,mean,-factor);
            float inv=1.f/max(1.e-12f,sqrtf(product(next,next)));
            for(size_t i=0;i<axis.size();i++)axis[i]=next[i]*inv;
        }
        float b=product(mean,axis);
        for(size_t k=left;k<right;k++)members[k].coord=product(members[k].values,axis)-b;
        auto begin=members.begin();
        auto split=partition(begin+left,begin+right,[](const Entry& v){return v.coord<0;});
        size_t mid=split-begin;
        // Keep a very rare but bright lighting shape. An exceptionally
        // dark leaf with extremely few neighbours gets no extra budget.
        if(min(right-mid,mid-left)<max(size_t(1),(right-left)/12)){
            mid=left+(right-left)/2;
            nth_element(begin+left,begin+mid,begin+right,[](const Entry& a,const Entry& b){
                return a.coord==b.coord?a.offset<b.offset:a.coord<b.coord;
            });
        }
        classify(left,mid,levels-1);classify(mid,right,levels-1);
    }
    Clusters(vector<u32>& src,u32 first,int bits):source(src),labels(src.size()/11+1){
        members.reserve((src.size()-first)/11);
        for(size_t i=first;i<src.size();i+=11){
            auto a=src.data()+i;
            if(!a[0])continue;
            float m=.5f*(luma(rgb(a[1]))+luma(rgb(a[6])));
            members.push_back(Entry{metric(read(a)),.038f+square(square(m)*3.f),0,u32(i)});
        }
        classify(0,members.size(),bits);
        if(centres.empty())throw runtime_error("No open directions");
    }
    void validate(){
        V directions[22];
        for(int i=0;i<22;i++){
            float y=float(i+.5f)/11-1,r=sqrtf(1-y*y);
            directions[i]={r*sinf(2.4f*i),y,r*cosf(2.4f*i)};
        }
        Evaluation check;
        double chroma=0;
        for(size_t k=0;k<members.size();k+=3){
            auto& e=members[k];
            auto code=centres.data()+labels[e.offset/11]*9;
            for(int j=0;j<2;j++){
                auto orig=source.data()+e.offset+1+j*5;
                u32 est[5];est[0]=orig[0];copy_n(code+1+j*4,4,est+1);
                for(V n:directions){
                    V correct=Coefficients::evaluate(orig,n),pred=Coefficients::evaluate(est,n);
                    check.include(pred,correct);
                    V error=pred-correct;
                    chroma+=dot(error,error)/3.f;
                }
            }
        }
        fprintf(stderr,"%zu angular patterns for %zu probes, RMS channel error %.6g\n",centres.size()/9,members.size(),sqrt(chroma/max(1.,double(check.count))));
        check.show();
    }
};
void run(int bits){
    u32 h[4];load(h,4);
    if(h[0]!=0x31434741||h[1]<4||h[1]>(128<<18)||h[2]<1||h[2]>32||bits<4||bits>16)throw runtime_error("Expected compass");
    vector<u32> input(h[1]);
    copy_n(h,4,input.data());load(input.data()+4,input.size()-4);
    u32 first=4+8*h[2];
    if(input.size()<=first||(input.size()-first)%11)throw runtime_error("Truncated probe");
    Clusters clusters(input,first,bits);
    clusters.validate();
    vector<u32> packed(input.begin(),input.begin()+first);
    packed[0]=0x31434742;
    packed.push_back(u32(clusters.centres.size()/9));
    packed.insert(packed.end(),clusters.centres.begin(),clusters.centres.end());
    size_t next=first;
    for(u32 k=4;k<first;k+=8){
        if(input[k+7]!=next)throw runtime_error("Invalid area offset");
        size_t end=next+size_t(input[k+4])*input[k+5]*input[k+6]*11;
        if(end>input.size())throw runtime_error("Invalid area size");
        packed[k+7]=u32(packed.size());
        for(;next<end;next+=11){
            u32 key=clusters.labels[next/11];
            packed.push_back(input[next]);
            packed.push_back((input[next+1]&0x00ffffffu)|(key<<24));
            packed.push_back((input[next+6]&0x00ffffffu)|((key>>8)<<24));
        }
    }
    packed[1]=u32(packed.size());
    if(fwrite(packed.data(),4,packed.size(),stdout)!=packed.size())throw runtime_error("Disk");
}
int main(int argc,char** argv){
    try{run(argc>1?atoi(argv[1]):14);return 0;}catch(const exception& ex){fprintf(stderr,"%s\n",ex.what());return 1;}
}
