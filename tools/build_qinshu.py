"""Run at repo root with rasterio, numpy and Pillow. Cache stays in dist/geo."""
from pathlib import Path
from urllib.request import urlretrieve
import io
import base64
import hashlib
import json

import numpy as np
import rasterio as rio
from PIL import Image

cache = Path('dist/geo')
cache.mkdir(exist_ok=True, parents=True)


def elevation(y, x):
    path = cache / f'{y}-{x}.tif'
    if not path.exists():
        name = f'Copernicus_DSM_COG_30_N{y}_00_E{x}_00_DEM'
        urlretrieve(f'https://copernicus-dem-90m.s3.amazonaws.com/{name}/{name}.tif', path)
    with rio.open(path) as src:
        a = src.read(1, out_shape=(360,360), resampling=rio.enums.Resampling.average)
        assert a.min() > 0 and a.max() < 9000
        return a.round().astype('uint16')


def cover(y, x):
    path = cache / f'cover{y}-{x}.npy'
    if not path.exists():
        url = f'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N{y}E{x}_Map.tif'
        with rio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR'), rio.open(url) as src:
            np.save(path, src.read(1, out_shape=(1080,1080)))
    return np.load(path)


z = np.block([[elevation(y,x) for x in range(103,110)] for y in range(34,28,-1)])[:, :2448]
c = np.block([[cover(y,x) for x in (102,105,108)] for y in (33,30,27)])[360:2520,360:2808]
assert c.min() > 0
# Lossless RGB payload. Each pixel carries two elevation bytes and a class code.
rgb = np.dstack([z >> 8, z & 255, c]).astype('uint8')
buf = io.BytesIO()
Image.fromarray(rgb).save(buf, format='PNG')
data = dict(id='qinshu-'+hashlib.sha256(rgb.tobytes()).hexdigest()[:16],
            png=base64.b64encode(buf.getvalue()).decode())
Path('qinshu.js').write_text('window.QINSHU='+json.dumps(data)+';\n', encoding='ascii')
print(data['id'], z.shape, z.min(), z.max(), len(data['png']))
