"""Compile a polar terrain mesh, relief and land cover for the GPU.

Run from project root after node scripts/valley/fetch.mjs. Source elevation
is modern, from Mapzen Terrain Tiles (INEGI Continental relief 2016,
USGS SRTM and GMTED2010). All horizontal and vertical transformations
and the invented shoreline are part of the game.
"""
import gzip
import struct
import sys
import hashlib
from pathlib import Path
from time import monotonic

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

from shores import mainland

cache=Path('output/sculpt/relief')
target=Path('output/sculpt/trial' if '--trial' in sys.argv else 'public/art')
target.mkdir(parents=True,exist_ok=True)
start=monotonic()
def log(*a):
    print(f'{monotonic()-start:.2f}s',*a,flush=True)

def saturate(x): return np.clip(x,0,1)
def ramp(a,b,x):
    t=saturate((x-a)/(b-a))
    return t*t*(3-2*t)

def input_dem():
    stamp={x[1]:x[0] for x in [s.split() for s in Path('scripts/valley/tiles.sha256').read_text().splitlines()]}
    dem=np.zeros((2560,2560),dtype='f')
    for y in range(10):
        for x in range(10):
            file=cache/f'11-{455+x}-{906+y}.png'
            if hashlib.sha256(file.read_bytes()).hexdigest()!=stamp[file.name]:
                raise ValueError(f'Unexpected source tile {file}')
            rgb=np.asarray(Image.open(file).convert('RGB'),dtype='f')
            dem[y*256:(y+1)*256,x*256:(x+1)*256]=rgb[:,:,0]*256+rgb[:,:,1]+rgb[:,:,2]/256-32768
    # One rectangular discontinuity in these specific source tiles rises
    # ~800 m in a single sample. Fill only this patch, solving for the
    # harmonic continuation of the unmodified border in both directions.
    patch=dem[1690:1716,1479:1498]
    patch[1:-1,1:-1]=patch[0].mean()
    for _ in range(300):
        patch[1:-1,1:-1]=(patch[:-2,1:-1]+patch[2:,1:-1]+patch[1:-1,:-2]+patch[1:-1,2:])*.25
    return dem

def geographic_radius(r):
    # A radial change of scale preserves the azimuth to each peak.
    # Distances contract faster beyond the near shore.
    e=r*5.
    for _ in range(8):
        t=np.exp(-e/5630.)
        e=e-(.077*e+1340*(1.-t)-r)/(.077+1340/5630*t)
    return e

def build():
    dem=input_dem()
    log('Source terrain range',dem.min(),dem.max())
    cols,rows=3072,385
    t=np.linspace(0,1,rows,dtype='f')[None,:]
    angle=(np.arange(cols,dtype='f')*(np.pi*2/cols))[:,None]
    start=809.
    linear,quad=1420.,5015.
    scale=32.
    radius=start+t*(linear+quad*t)
    radius_geo=geographic_radius(radius)
    east=np.cos(angle)*radius_geo
    south=np.sin(angle)*radius_geo
    xy=np.stack([south,east])
    world=np.stack([np.sin(angle)*radius,-np.cos(angle)*radius])
    centre=(19.435,-99.132)
    mercator=2**19
    pixel=40075016.7/mercator*np.cos(np.deg2rad(centre[0]))
    xy0=np.array([(455.62655141138*2-906)*256,(230.02453333333*2-455)*256],dtype='f')[:,None,None]-.5
    gen=np.random.default_rng(1519)
    field=gen.random((512,512),dtype='f')-.5
    def noise(size):
        return map_coordinates(field,world/size+gen.uniform(0,512,(2,1,1)).astype('f'),mode='grid-wrap',order=3)
    def pair(size):
        return np.stack([noise(size),noise(size)])
    # The source is denser than the geometry along the outer rings.
    # Keep the mass of the volcanoes, sharpening cols and eroded spurs.
    indices=xy/pixel+xy0
    def dem_at(source): return map_coordinates(source,indices,order=1,mode='nearest')
    original=dem_at(dem)
    wide=dem_at(gaussian_filter(dem,6.7))
    small=dem_at(gaussian_filter(dem,1.77))
    ledges=original-small
    folds=small-wide
    relief=(original-2245.3)+.154*folds+.443*ledges
    log('Elevation on mesh',original.min(),original.max(),'radii',radius_geo[0,0],radius_geo[0,-1])
    # Restore peninsulas, marshes and littoral islands lost to reclamation.
    shore=xy+pair(83)*206+pair(26)*92+pair(7.1)*49
    coast=mainland(shore[1]*.001,shore[0]*.001)
    coast+=noise(5)*32
    clear=coast>0
    log('Low water',radius[np.newaxis,0,np.argmax(clear,axis=1)].min())
    bluffs=noise(137)+noise(47)*.52+noise(19)*.29+noise(7)*.123
    width=1.91+noise(44)*.712
    beach=np.clip(coast*.033,-5.2,4.1)+1.13*bluffs
    h=np.maximum(-2,relief)*(.225+.066*np.exp(-radius_geo/23000.))
    rock=ramp(35,440,relief+abs(folds)*4)
    ridge=noise(48)*7.36+noise(23)*4.28+noise(11)*2.121+noise(6)*1.389
    rugged=(.21+.79*rock)*ridge
    heights=np.where(coast< -170,-6.,beach+ramp(0,365+np.clip(h*11.0,0,1210),coast)*np.maximum(-.81,h+rugged+bluffs*width))
    # No terrestrial mesh beneath the navigable island.
    heights=np.clip(heights,-7.9,1710.)
    log('Game height',heights.min(),heights.max())
    # Spatially correlated rain shadow, green belts, bare patches and moss.
    damp=noise(207)*.32+noise(99)*.264+noise(27)*.136+noise(9)*.063
    dry=np.sin(angle*.5+1.725)**2
    verdure=saturate(.53+.097*dry+damp+.088*bluffs-.207*ramp(0,71,folds))
    occl=np.ones_like(south)
    spacing=(radius*(2*np.pi/cols))
    radial=(linear+2*quad*t)/(rows-1)
    sunken=.39*(ramp(-18,63,-folds)+.61*ramp(0,24,-ledges))
    # Small-scale creases/knolls in the actual displaced mesh.
    curve=(np.roll(heights,1,0)+np.roll(heights,-1,0)-2*heights)/spacing
    curve+=(np.roll(heights,1,1)+np.roll(heights,-1,1)-2*heights)/radial
    occl=saturate(1.-sunken*.636-np.clip(curve,0,1)*.43)
    garden=pair(174)*31+pair(44)*6
    patch=world+garden
    px=patch[1]+.277*patch[0]
    py=patch[0]-.277*patch[1]
    row=np.floor(py/16)
    px+=row*32.317
    bins=field[np.floor(px/37).astype(int)%512,row.astype(int)%512]
    harvest=(.558+.69*bins+.144*noise(32))*(1.-ramp(5.,94.,relief)) * ramp(0,136,coast)
    # Eight bytes per sample, angular deltas improve compression.
    # Normals are reconstructed after decompression in world coordinates.
    packed=np.empty((cols,rows,8),dtype=np.uint8)
    def metric(i,x):
        values=np.round(x).astype(np.int32)
        dif=values-np.roll(values,1,axis=0)
        dif[0]=values[0]
        packed[:,:,i]=dif&255
        packed[:,:,i+1]=(dif>>8)&255
    metric(0,(heights+8)*scale)
    metric(2,original)
    packed[:,:,4]=np.round(occl*255)
    packed[:,:,5]=np.round(verdure*255)
    packed[:,:,6]=np.round(saturate(harvest)*255)
    packed[:,:,7]=np.round(ramp(-22,210,coast)*255)
    raw=struct.pack('<4sIIffffI',b'TEX1',cols,rows,start,linear,quad,scale,8)+packed.tobytes()
    data=gzip.compress(raw,compresslevel=6,mtime=0)
    out=target/'valley.bin.gz'
    out.write_bytes(data)
    log('Saved',out,len(data),'bytes',hashlib.sha256(data).hexdigest())

if __name__=='__main__':build()
