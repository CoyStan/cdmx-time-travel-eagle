"""Grow valley tree templates in 3D, then project four sets of crowns.
Run in Island using NumPy and cwebp. No game frame or scenery photo.
The lookup stores two surface slopes, hemispheric access and coverage.
Directions are in the radial plane and are relit at flight time.
"""
from pathlib import Path
import math,subprocess,hashlib
import numpy as np
from math import sin,cos,pi
base=256
size=base*2
rng=np.random.default_rng(6020081)
def lobes(style):
    group=style//4
    pine=group==3
    clusters=[]
    stem=[]
    R=rng.uniform
    twist=R(0,6.28)
    drift=R(-.087,.087)
    def centre(y):
        return np.array([(.013*sin(7*y+twist)+drift*y)*y,y,.052*y*cos(5*y-twist)],dtype='f')
    def branch(a,b,radius,power):
        length=np.linalg.norm(b-a)
        count=int(np.ceil(length*283))+2
        t=np.linspace(0.,1.,count,dtype='f')
        stem.append(np.column_stack([a+(b-a)*t[:,None],(1.-.643*t)*radius,t*0+power]))
    last=centre(0.)
    for j in range(12):
        next=centre((j+1)/12)
        branch(last,next,.014*(1.-.61*j/12),.37)
        last=next
    rings=[14,15,18,25][group]
    gap=[.22,.25,.36,.17][group]+R(-.077,.061)
    fullness=[.37,.452,.31,.212][group]*R(.824,1.066)
    for j in range(rings):
        f=(j+R(-.34,.33))/rings
        y=gap+f*(.953-gap)
        a=twist+j*2.399963+R(-.351,.35)
        span=(1.-f)**.633 if pine else max(.01,1.-(2*f-1)**2)**.337
        width=fullness*R(.688,1.17)*span
        spread=[.106,.123,.094,.061][group]*(.75+.25*span)
        if pine and j%4==1:spread*=.839
        up=R(.058,.223) if not pine else R(-.052,.086)
        if group==2:up+=.049
        root=centre(y)
        def fork(r,angle,rise):
            return root+np.array([r*cos(angle),rise,r*sin(angle)],'f')
        mid=fork(.497*width,a,.473*up)
        tip=fork(width,a+.053,up)
        branch(root,mid,.0094,.417)
        branch(mid,tip,.0061,.48)
        # Five sprays have a common branch. The second generation follows
        # a separate helix. The sheet is taken after all depth overlaps.
        for k in range(8 if pine else 7):
            u=.315+.687*k/7+R(-.11,.102)
            side=(k%2*2-1)*R(.14,.664)
            offset=fork(width*u,a+side,.921*up*u+R(-.036,.071))
            if group==0 and k%2==0:offset[1]-=.067
            branch(mid,offset,.0047,.421)
            radii=spread*np.array([R(.667,1.37),R(.642,1.19)*(.72 if pine else 1.),R(.667,1.15)],'f')
            if pine:radii*=.66+.499*span
            shade=R(.61,.991)
            for level in range(3):
                n=round(1190*max(.18,spread/.115)) if level==0 else 415
                uvec=rng.normal(size=(n,3)).astype('f')
                uvec/=np.maximum(np.linalg.norm(uvec,axis=1,keepdims=True),.00001)
                jitter=rng.random((n,1))**.6
                if level==0:
                    shift=np.zeros(3)
                    scale=1.
                else:
                    shift=rng.normal(size=3)*radii*.548
                    scale=.651
                p=offset+shift+uvec*radii*scale*jitter
                # The measured directions of individual sprays, the height
                # in the crown and the sky available over a spray.
                direct=.568+.269*uvec[:,1]+.165*uvec[:,2]+.432*p[:,1]
                clusters.append(np.column_stack([p,uvec[:,:2],direct*shade]))
    cloud=np.concatenate(clusters)
    logs=np.concatenate(stem)
    # All sprouts of a species have room inside the guard. Match the
    # original height and lateral spread later at each individual root.
    roof=cloud[:,1].max()
    left=max(-cloud[:,0].min(),cloud[:,0].max())
    Z=np.full((size,size),-np.inf,'f')
    P=np.zeros((size,size,3),'f')
    def cover(p,norm,carry):
        order=np.argsort(p[:,2])
        x=np.rint((.5+.429*p[:,0]/left)*size).astype('i')
        y=np.rint((.932-.862*p[:,1]/roof)*size).astype('i')
        zz=np.zeros((size*size,),dtype='i')-1
        order=order[(x[order]>0)&(x[order]<size)&(y[order]>0)&(y[order]<size)]
        index=x[order]+size*y[order]
        np.maximum.at(zz,index,np.arange(len(order),dtype='i'))
        flat=np.flatnonzero(zz>=0)
        sel=order[zz[flat]]
        i,j=flat//size,flat%size
        take=p[sel,2]>Z[i,j]
        i=i[take];j=j[take];sel=sel[take]
        P[i,j,:2]=norm[sel]
        P[i,j,2]=carry[sel]
        Z[i,j]=p[sel,2]
    offsets=rng.normal(size=(len(logs),22,3))
    offsets/=np.maximum(.01,np.linalg.norm(offsets,axis=2,keepdims=True))
    real=logs[:,None,:3]+offsets*logs[:,None,3:4]
    cover(real.reshape(-1,3),offsets[:,:,:2].reshape(-1,2)*.75,np.repeat(logs[:,4],22))
    cover(cloud[:,:3],cloud[:,3:5],cloud[:,5])
    populated=np.isfinite(Z)
    # Estimate the mean local plane from neighbouring occupied samples.
    # Keep the fracture of individual twigs, without imprinting black
    # air around the boundary on the filtered normal.
    def average(q,r=3):
        return sum(np.roll(q,(y,x),axis=(0,1)) for x,y in [(0,0),(1,0),(0,1),(0,-1),(-1,0),(r,-r),(r,r),(-r,r),(-r,-r),(0,r),(0,-r),(r,0),(-r,0)])/13
    def average2(q):return average(average(q,4),6)
    density=average2(populated.astype('f'))
    depth=average2(np.where(populated,Z,0))/np.maximum(.001,density)
    gx,gy=np.gradient(depth)
    sx=-gy*size/(2.34*left)
    sy=gx*size/(1.172*roof)
    span=np.sqrt(1.+sx*sx+sy*sy)
    y,x=np.mgrid[0:size,0:size]
    power=np.clip(P[:,:,2]*(.87+.49*(depth/left)+.263*(.61-density)),.12,1.)
    colour=np.stack([.5+.5*(.518*sx/span+.297*P[:,:,0]+.214*(x/size-.5)*2.),
          .5+.5*(.463*sy/span+.318*P[:,:,1]+.109+.2*(.59-y/size)),power],axis=2)
    # Closing small holes along the woody spine preserves a subpixel trunk.
    strength=sum(np.roll(populated.astype('f'),v,axis=(0,1)) for v in [(0,0),(0,1),(0,-1),(1,0),(-1,0)])
    alpha=np.clip(strength*.422,0.,1.)
    col=average(colour*populated[:,:,None],1)/np.maximum(.001,average(populated.astype('f'),1))[:,:,None]
    def half(v):return (v[::2,::2]+v[1::2,::2]+v[::2,1::2]+v[1::2,1::2])*.25
    a=half(alpha)
    rgb=half(col*alpha[:,:,None])/np.maximum(.002,a)[:,:,None]
    return rgb,a,dict(leaves=len(cloud),cover=float(a.mean()))
def bake():
    result=np.zeros((1024,1024,4),'u1')
    leaves=0
    def gamma(x):
        x=np.clip(x,0.,1.)
        return np.where(x>.0031308,1.055*x**(1./2.4)-.055,12.92*x)
    for style in range(16):
        rgb,a,data=lobes(style)
        leaves+=data['leaves']
        assert .08<data['cover']<.72 and not a[0,:].any() and not a[:,-1].any()
        y,x=divmod(style,4)
        dst=result[y*base:(y+1)*base,x*base:(x+1)*base]
        dst[:,:,:3]=np.rint(gamma(rgb)*255)
        dst[:,:,3]=np.rint(a*255)
        print(style,round(data['cover'],3),flush=True)
    out=Path('public/art/monte.webp')
    header=b'P7\nWIDTH 1024\nHEIGHT 1024\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n'
    cmd=['cwebp','-quiet','-lossless','-m','6','-o',str(out),'--','-']
    subprocess.run(cmd,input=header+result.tobytes(),check=True)
    print(out,leaves,out.stat().st_size,hashlib.sha256(out.read_bytes()).hexdigest())
if __name__=='__main__':bake()
