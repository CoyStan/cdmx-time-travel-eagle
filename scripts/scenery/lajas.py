"""Cut, chip and dress an original seamless 8 m patch of plaza paving.

Units are metres. RGB is the diffuse colour, A is the cut depth encoded
from -20 to +5 mm. The linear layer stores the normal on X/Z, roughness
and sky visibility. Physical dimensions in lajas.wgsl agree with this bake.
Run from the game directory using Python with NumPy, SciPy and Pillow.
"""
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from PIL import Image

rng = np.random.default_rng(15192026)
N = 2048
L = 8.
dx = L/N
def field(n, m=0, order=3):
    m = m or n
    a = rng.standard_normal((m,n), dtype=np.float32)
    return nd.zoom(a, (N/m,N/n), order=order, mode='grid-wrap', grid_mode=True, prefilter=order>1)
def gauss(a, w):
    return nd.gaussian_filter(a, w, mode='wrap')
def v(a,b,x):
    y = np.clip((x-a)/(b-a),0.,1.)
    return y*y*(3.-2.*y)
def soften(a,b,t):
    return (1-t)*a+t*b
def cast(a):
    return np.clip(np.rint(a*255),0,255).astype('uint8')
def solid(a,k):
    return rng.uniform(-k,k,a).astype('f')
def bands(n,lo=.62,hi=1.57):
    span = rng.uniform(lo,hi,n)
    return np.r_[0.,L*np.cumsum(span)/span.sum()].astype('f')
def buckling():
    return field(5)*.01+field(11)*.006+field(39)*.0037+field(75)*.0028+field(179)*.0018+field(413)*.0012+field(N)*.0007

z,x = np.mgrid[0:N,0:N].astype('f')*dx
z = (z+buckling())%L
x = (x+buckling())%L
runs = bands(11,.71,1.14)
# Assign IDs and signed distances in the warped plan. Let short cracks
# start from one edge. A few diagonal splits run all the way to a corner.
ids = np.zeros((N,N),'i')
edge = np.empty_like(x)
breaks = np.zeros_like(x)
cut = np.zeros_like(x)
step = np.empty_like(x)
slope = np.empty_like(x)
n = 0
for k,(a,b) in enumerate(zip(runs,runs[1:])):
    mask = (z>=a)&(z<b)
    u = (x[mask]+rng.uniform(0.,L))%L
    w = z[mask]-a
    along = w/(b-a)
    count = rng.integers(7,11)
    starts = bands(count,.59,1.48)
    lean = solid(count,.078)
    lean[0] = 0.
    # Angled connections terminate in the next course.
    widths = np.diff(starts)
    lean = np.r_[lean,lean[0]]
    slot = np.zeros_like(u,'i')
    for j in range(1,count):
        slot += u>starts[j]+lean[j]*(along-.5)
    span = widths[slot]+(lean[slot+1]-lean[slot])*(along-.5)
    p = u-starts[slot]-lean[slot]*(along-.5)
    ids[mask] = n+slot
    q = np.minimum(p,span-p)
    r = np.minimum(w,b-a-w)
    # Wide chiselled corners and a few later chips.
    nib = rng.uniform(-.002,.059,count*4).astype('f')[(slot*4+(p>span*.5)+2*(along>.5))]
    bevel = np.minimum(np.minimum(q,r),.707*(q+r-nib))
    edge[mask] = bevel
    split = rng.uniform(.17,.88,count).astype('f')[slot]
    slant = solid(count,.94)[slot]
    distance = np.abs(p-span*split+slant*(along-.5))
    weight = v(.012,-.002,distance)
    long = rng.uniform(-.86,.87,count).astype('f')[slot]
    long = np.maximum(long,((slot==2)&(k%4==0))*1.35)
    across = np.where(slant<0,along,1-along)
    breaks[mask] = weight*v(-.136,.036,long-across)
    cut[mask] = (solid(count,.0046)[slot] * v(.026,.0,distance))*v(-.136,.036,long-across)
    step[mask] = solid(count,.0033)[slot]
    slope[mask] = (p/span-.5)*solid(count,.0037)[slot]+(along-.5)*solid(count,.0032)[slot]
    n += count

print(n,'stones',flush=True)
water = field(9)*.42+field(24)*.29+field(67)*.18+field(161)*.11
flake = field(58)*.37+field(121)*.31+field(271)*.21+field(515)*.189
dust = field(451)*.53+field(N)*.389+field(1248)*.31
scrub = field(111)*.47+field(271)*.318+field(647)*.237+field(N)*.176
feldspar = field(173)*.26+field(361)*.34+field(991)*.38+field(N)*.274
pores = v(.58,1.34,field(577)*.42+field(1122)*.365+field(N)*.343+.29*scrub)
bites = v(.508,1.087,flake*.69+.273*scrub-.226*water)
cut_width = solid(n,.0058)[ids]+.0087
limit = edge-.0174*bites-.008*v(.43,1.15,scrub)+.0019*feldspar
open_joint = v(cut_width+.0135,cut_width-.006,limit)
joint = (1.-(1.-open_joint)*(1.-breaks*.87))
patch = v(.36,1.17,water*.69-scrub*.23+flake*.508)
veil = v(-.5,.33,water-.542*joint+.366*scrub)
pale = v(.398,.951,feldspar+.121*scrub)
# Gentle convex wear on the face. Deep channels are variably filled
# with fines and broken grains, in distinct strata.
heel = np.exp(-np.maximum(0.,edge-.006)/.041)
h = -.0014+step+slope+water*.0016+flake*.00091+scrub*.00083+feldspar*.00033
h -= .0026*heel+.0033*patch+.0041*bites+.0022*pores
h += .00061*pale+cut
joint_depth = -.0161+.0062*water+.0035*flake+.0013*scrub+.0017*dust
high = np.minimum(joint_depth,h-.007)
h = soften(h,high,joint)
h = np.clip(gauss(h,.692),-.02,.005)

# Directional visibility from the highest nearby slope in each direction.
obscure = np.zeros_like(h)
for az in np.arange(12)*np.pi/6:
    ray = np.zeros_like(h)
    for s in [1,2,4,7,12,19,27]:
        dz,du = int(np.rint(np.sin(az)*s)),int(np.rint(np.cos(az)*s))
        run = np.sqrt(dz*dz+du*du)*dx
        back = np.roll(h,(dz,du),(0,1))
        ray = np.maximum(ray,(back-h-.00048)/run)
    obscure += ray*ray/(1+ray*ray)
ao = np.clip(1.-obscure/11.-.146*joint-.115*pores,.17,1.)
colour = solid(n,.091)[ids]+solid(n,.036)[ids]
red = solid(n,.044)[ids]+.011*water+.023*flake
quartz = np.minimum(.199,.128*pale+.066*veil)
base = .585+colour+water*.062+flake*.037+scrub*.036+.023*dust+quartz
base -= .126*pores+.065*patch+.061*bites+.068*heel
lithic = .434+.037*dust+.037*scrub+.067*pale+.037*water+.087*veil
red *= 1.-joint
base = soften(base,lithic,joint)
pigment = np.stack((base+.022+red,base-.011-red*.216,base-.032-red*.679),axis=2)
depth = np.clip((h+.02)/.025,0.,1.)
roughness = np.clip(.673+.098*scrub+.037*dust+.17*joint+.104*pores+.067*flake,.389,.94)
path = Path('public/art')
path.mkdir(exist_ok=True)
def resize(a):
    return np.asarray(Image.fromarray(a.astype('f')).resize((1536,1536),Image.Resampling.LANCZOS))
colour = np.stack([resize(pigment[...,k]) for k in range(3)]+[resize(depth)],axis=2)
# WebP encodes alpha separately. Use a fine quantiser on the height.
diffuse = cast(colour)
diffuse[:,:,3] = (np.maximum(diffuse[:,:,3],4)//3)*3
Image.fromarray(diffuse).save(path/'lajas.webp',quality=93,method=6)
def half(a):
    return a.reshape(N//2,2,N//2,2).mean((1,3))
g = half(h)
def component(axis):
    return (np.roll(g,1,axis)-np.roll(g,-1,axis))/(dx*4.)
a,b = component(1),component(0)
mag = .5/np.sqrt(1.+a*a+b*b)
normal = np.stack((.5+a*mag,.5+b*mag,half(roughness),half(ao)),axis=2)
out = cast(normal)
Image.fromarray(out).save(path/'trace_lajas.webp',lossless=True,method=4)
for name,plane in [('depth',g*1000),('albedo',base),('nx',normal[...,0]),('sky',normal[...,3])]:
    print(name,np.quantile(plane,[0,.004,.05,.25,.5,.75,.95,.996,1]).round(3))
