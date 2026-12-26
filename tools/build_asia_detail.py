"""Build file:// compatible lossless overlays, independent of game terrain.

Run cache_asia_detail.py first. Requires numpy, Pillow and rasterio and
the ESA CCI 2020 GeoTIFF used by build_asia.py.
"""
import base64
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
import io
import numpy as np
from PIL import Image
import rasterio
from rasterio.windows import Window
from cache_asia_detail import ROOT, CACHE
from build_asia import LANDCOVER

OUT = ROOT / 'maps' / 'asia-tiles'
# Match the regional WorldCover palette by broad class, not numeric CCI ID.
PALETTE = np.zeros(256, dtype=np.uint8)
for code, classes in {
    10: [50,60,61,62,70,71,72,80,81,82,90,100,160],
    20: [120,121,122], 30: [40,110,130], 40: [10,11,12,20,30],
    50: [190], 60: [150,151,152,153,200,201,202], 70: [220],
    80: [210], 90: [180], 95: [170], 100: [140]
}.items():
    PALETTE[classes] = code


@lru_cache(512)
def source(x, y):
    with Image.open(CACHE / str(x) / f'{y}.png') as image:
        a = np.asarray(image.convert('RGB'), dtype=np.float32)
    z = a[:,:,0]*256 + a[:,:,1] + a[:,:,2]/256 - 32768
    # Some ocean tiles contain isolated 32767 sentinel values.
    z[z > 9000] = 0
    return z


def elevation(x, y, cover):
    # Target pixel centres, including one neighbouring sample on every side.
    offset = (np.arange(-1,721)+.5)/360
    u = (240+2*x+offset)*131072/360-.5
    v = (1-np.arcsinh(np.tan(np.radians(57-2*y-offset)))/np.pi)*65536-.5
    left, top = int(u[0])//256, int(v[0])//256
    a = np.block([[source(i,j) for i in range(left, int(u[-1]+1)//256+1)]
                  for j in range(top, int(v[-1]+1)//256+1)])
    u -= left*256
    v -= top*256
    i, j = u.astype(int), v.astype(int)
    f, g = (u-i).astype('f'), (v-j).astype('f')[:,None]
    rows = a[:,i]*(1-f) + a[:,i+1]*f
    z = np.rint(rows[j]*(1-g) + rows[j+1]*g)
    # Terrarium includes ocean bathymetry. Hide underwater relief on the land map.
    z[(cover == 210) & (z < 0)] = 0
    z[z < -500] = 0  # Deep ocean near mismatched coastlines.
    if z.min() < -1024 or z.max() > 9000:
        raise ValueError((x,y,z.min(),z.max()))
    return (z+1024).astype('uint16')


def build(args):
    x,y,c = args
    z = elevation(x,y,c)
    rgb = np.dstack([z>>8,z&255,PALETTE[c]]).astype('uint8')
    buf = io.BytesIO()
    Image.fromarray(rgb).save(buf, 'WEBP', lossless=True, method=2)
    encoded = base64.b64encode(buf.getvalue()).decode('ascii')
    (OUT / f'{x}_{y}.js').write_text(f"AsiaDetail.tile({x},{y},'{encoded}');\n", encoding='ascii')


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    with rasterio.open(LANDCOVER) as src, ThreadPoolExecutor(8) as pool:
        assert src.shape == (64800,129600) and src.index(60.001,56.999) == (11880,86400)
        for y in range(24):
            strip = src.read(1,window=Window(86399,11879+720*y,43*720+2,722))
            list(pool.map(build, ((x,y,strip[:,720*x:720*x+722]) for x in range(43))))
            print('Completed row',y,flush=True)
