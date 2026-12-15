"""Art-directed 1519 lake extents. Input pairs in km east and south
of the sacred precinct. The graphic references and vertical exaggeration
are discussed in scripts/valley/README.md.
"""
import numpy as np
from scipy.ndimage import distance_transform_edt, map_coordinates
from PIL import Image, ImageDraw

# Points are approximate, deliberately coarser than the surface simulation.
texcoco = [
    (-2.7,-11.1),(-2.26,-9.46),(-.36,-8.74),(.54,-7.31),(2.06,-6.51),
    (4.31,-7.47),(5.62,-9.47),(8.48,-11.33),(11.36,-14.66),(13.48,-16.6),
    (12.61,-18.29),(13.47,-21.7),(12.37,-24.21),(14.16,-25.4),
    (16.34,-24.84),(17.73,-22.82),(21.93,-22.6),(23.1,-19.32),
    (22.61,-16.03),(23.25,-13.29),(26.4,-14.13),(27.08,-12.95),
    (24.39,-10.03),(23.63,-8.86),(25.6,-6.27),(28.73,-4.08),
    (27.58,-1.53),(27.21,2.06),(24.67,1.01),(22.11,1.43),
    (20.24,3.52),(21.37,6.6),(19.51,9.17),(16.09,8.66),
    (14.42,10.47),(11.1,10.74),(9.32,9.57),(7.45,8.42),(6.11,8.11),
    (5.21,8.56),(4.69,9.89),(2.57,11.04),(1.45,12.62),(.4,11.56),
    (-1.77,9.02),(-3.69,8.01),(-3.83,6.54),(-4.98,5.87),(-5.43,4.76),
    (-5.16,3.71),(-4.87,2.07),(-4.99,1.36),(-5.74,-.31),(-5.99,-1.79),
    (-5.73,-3.64),(-5.97,-4.91),(-5.37,-6.32),(-4.86,-8.33),
    (-3.22,-9.14)
]
south = [(1.21,11.),(2.55,11.28),(3.4,13.17),(6.58,15.18),(12.35,16.04),
         (17.11,18.16),(22.94,13.79),(27.53,15.21),(32.3,19.75),
         (28.58,22.4),(26.32,24.64),(22.18,23.26),(14.97,20.38),
         (6.72,21.47),(1.38,20.16),(-.71,17.68),(.62,14.5)]
north = [(13.11,-20.01),(11.34,-22.97),(7.21,-25.72),(3.41,-29.74),
         (3.42,-33.69),(8.17,-34.13),(12.98,-32.33),(15.52,-33.86),
         (17.24,-32.32),(16.21,-29),(13.34,-26.14),(12.86,-23.44),
         (14.12,-20.11)]

# Small islets break up the broad water. The central island and the
# approaches to the running game are separate three-dimensional geometry.
islets=[(-1.78,-6.71,.57,.57),(-3.3,-6.16,.34,.51),(-.21,-5.91,.42,.61),
        (6.27,-1.02,.84,.51),(2.03,5.723,.83,.7),(1.72,7.147,.403,.373),
        (2.2,8.831,.421,.493),(-2.57,5.91,.44,.28),(-.29,7.056,.32,.47),
        (12.62,7.341,.832,.676),(-.94,-7.21,.332,.416),(3.79,17.8,.41,.38)]
def mainland(east,south_km):
    scale=45
    ox,oy=10,36
    grid=Image.new('L',(46*scale,64*scale),1)
    draw=ImageDraw.Draw(grid)
    point=lambda x,z: (round((x+ox)*scale),round((z+oy)*scale))
    for body in [texcoco,south,north]:
        draw.polygon([point(*p) for p in body],fill=0)
    for x,z,a,b in islets:
        draw.ellipse([point(x-a,z-b),point(x+a,z+b)],fill=1)
    mask=np.asarray(grid,dtype=bool)
    signed=(distance_transform_edt(mask)-distance_transform_edt(~mask)).astype('f')
    sample=[(south_km+oy)*scale,(east+ox)*scale]
    d=map_coordinates(signed,sample,order=1,mode='constant',cval=12*scale)
    return d*(1000./scale)
