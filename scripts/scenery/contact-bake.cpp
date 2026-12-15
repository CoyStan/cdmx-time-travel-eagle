// Project the transfer of a measured mesh onto its support plane.
// Two integration lengths separate the sharp edge of an object from
// the larger shadow below a basket or plant. The first moment picks
// up the direction in which the visible part of the sky is biased.
#define SKYLENS_LIBRARY
#include "skylens.cpp"

static float smooth(float v){v=clamp(v,0.f,1.f);return v*v*(3-2*v);}
static float cycle(int i,int j){
  uint32_t v=(uint32_t(i)+1u)*0xb5297a4dU^(uint32_t(j)+7u)*0x68e31da4U;
  v^=v>>15;v*=0x1b56c4e9U;v^=v>>13;
  return (float(v&0xffffffu)+.5f)/16777216.f;
}
int main(){
  uint32_t nv,ne,n,samples;
  float span[5];
  while(fread(&nv,4,1,stdin)==1){
    if(fread(&ne,4,1,stdin)!=1||fread(&n,4,1,stdin)!=1||fread(&samples,4,1,stdin)!=1)return 2;
    if(!ne||ne%3||n<16||n>512||samples<8||samples>2048||nv>300000||ne>1800000)return 3;
    if(fread(span,4,5,stdin)!=5)return 4;
    vector<Vertex> p(nv);vector<uint32_t> faces(ne);
    if(fread(p.data(),sizeof(Vertex),nv,stdin)!=nv||fread(faces.data(),4,ne,stdin)!=ne)return 5;
    Tree t;
    for(size_t i=0;i<ne;i+=3){
      int a=faces[i],b=faces[i+1],c=faces[i+2];
      if(a>=int(nv)||b>=int(nv)||c>=int(nv)||min(a,min(b,c))<0)return 6;
      t.faces.emplace_back(p[a].p,p[b].p,p[c].p);
    }
    t.build(0,(int)t.faces.size());
    vector<array<float,4>> means(n*n);
    // Golden-angle cosine samples of the upper hemisphere with a small
    // deterministic azimuthal rotation. Every integration point is in metres.
    vector<V> directions(samples);
    for(size_t k=0;k<samples;k++){
      const float h=(float(k)+.5f)/samples,a=2.39996323f*k;
      directions[k]={sqrtf(h)*sinf(a),sqrtf(1-h),sqrtf(h)*cosf(a)};
    }
    for(int z=0;z<(int)n;z++)for(int x=0;x<(int)n;x++){
      const float u=(x+.5f)/n,v=(z+.5f)/n;
      const float a=cycle(x,z)*6.2831853f,s=sinf(a),c=cosf(a);
      V origin={span[0]+u*span[2],span[4]+.0018f,span[1]+v*span[3]};
      float pencil=0,halo=0,mx=0,mz=0,den=0;
      for(V q:directions){
        V ray={c*q.x-s*q.z,q.y,s*q.x+c*q.z};
        V inv={safe(ray.x),safe(ray.y),safe(ray.z)};
        float d=t.hit(origin,ray,inv,0,2.38f);
        float w=.57f+.43f*q.y;
        den+=w;
        if(d>=2.38f)continue;
        const float close=expf(-9.376f*d),far=expf(-1.561f*d);
        pencil+=w*close;halo+=w*far;
        mx-=w*far*ray.x;mz-=w*far*ray.z;
      }
      const float scale=smooth(min(min(u,v),min(1-u,1-v))*19.f)/den;
      means[z*n+x]={pencil*scale,halo*scale,mx*scale,mz*scale};
    }
    vector<array<uint8_t,4>> out(n*n);
    for(int z=0;z<(int)n;z++)for(int x=0;x<(int)n;x++){
      const int index=z*n+x;
      const auto& ref=means[index];
      float den=0,s[4]={};
      // Keep the hard outline where a foot or a pot touches the earth.
      for(int i=max(0,z-1);i<=min(int(n)-1,z+1);i++)for(int j=max(0,x-1);j<=min(int(n)-1,x+1);j++){
        const auto& m=means[i*n+j];
        const float t=(i==z?2.25f:1.f)*(j==x?2.25f:1.f);
        const float weight=t/(1+330.f*(ref[0]-m[0])*(ref[0]-m[0]));
        for(int f=0;f<4;f++)s[f]+=weight*m[f];
        den+=weight;
      }
      out[index]={value(s[0]/den),value(s[1]/den),value(128.f/255.f+1.75f*s[2]/den),value(128.f/255.f+1.75f*s[3]/den)};
    }
    if(fwrite(out.data(),4,n*n,stdout)!=n*n)return 7;
  }
}
