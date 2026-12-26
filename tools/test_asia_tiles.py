"""Decode every published raster and verify both sides of every seam."""
import base64
from concurrent.futures import ThreadPoolExecutor
import io
import numpy as np
from PIL import Image
from build_asia_detail import OUT, PALETTE


def edges(pair):
    x,y = pair
    text = (OUT / f'{x}_{y}.js').read_text('ascii').strip()
    prefix = f"AsiaDetail.tile({x},{y},'"
    assert text.startswith(prefix) and text.endswith("');"), pair
    data = base64.b64decode(text[len(prefix):-3], validate=True)
    rgb = np.asarray(Image.open(io.BytesIO(data)).convert('RGB'))
    assert rgb.shape == (722,722,3), pair
    z = rgb[:,:,0].astype('i')*256 + rgb[:,:,1] - 1024
    assert -500 <= z.min() <= z.max() <= 9000, pair
    assert set(np.bincount(rgb[:,:,2].ravel()).nonzero()[0]) <= set(PALETTE), pair
    return [a.copy() for a in (rgb[:,:2],rgb[:,-2:],rgb[:2],rgb[-2:])]


if __name__ == '__main__':
    above = {}
    with ThreadPoolExecutor(6) as pool:
        for y in range(24):
            for x,(left,right,top,bottom) in enumerate(pool.map(edges, [(x,y) for x in range(43)])):
                if x:
                    assert np.array_equal(previous,left), ('west', x,y)
                if y:
                    assert np.array_equal(above[x],top), ('north', x,y)
                previous,above[x] = right,bottom
    print('Verified 1032 rasters and 1997 shared edges')
