"""Build offline Asia terrain from cached Mapzen Terrarium z5 tiles.

Requires Python 3, numpy, scipy, Pillow and Node.js. No network access is
performed. Tile URL template:
https://s3.amazonaws.com/elevation-tiles-prod/terrarium/5/{x}/{y}.png
Cache tiles at dist/geo/asia/5/{x}/{y}.png, x=21..28, y=9..15.
Source and attribution: https://registry.opendata.aws/terrain-tiles/
"""
from pathlib import Path
import base64
import json
import math
import subprocess

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / 'dist/geo/asia/5'
RAD = math.pi / 180


def read_tiles():
    rows = []
    for y in range(9, 16):
        row = []
        for x in range(21, 29):
            with Image.open(CACHE / str(x) / f'{y}.png') as image:
                a = np.asarray(image.convert('RGB'), dtype=np.int32)
            if a.shape != (256, 256, 3):
                raise ValueError(f'Unexpected tile size at {x}/{y}')
            row.append(a[:, :, 0] * 256 + a[:, :, 1] + a[:, :, 2] / 256 - 32768)
        rows.append(np.concatenate(row, axis=1))
    return np.concatenate(rows, axis=0).astype(np.float32)


def grid_parameters():
    script = """const g=require('./asia-grid.js');
    process.stdout.write(JSON.stringify({n:g.n,m:g.m,R:g.R,lon0:g.lon0,
      lat0:g.lat0,origin:g.origin,dx:g.dx,dy:g.dy,bounds:g.bounds,
      standardParallels:g.standardParallels}));"""
    return json.loads(subprocess.check_output(['node', '-e', script], cwd=ROOT))


def build():
    z = read_tiles()
    # Negative pixels connected to the outer ocean are sea. Isolated
    # below-sea-level basins remain land. Four-connected components avoid
    # diagonal leakage across narrow coastlines.
    labels, _ = ndimage.label(z < -1)
    border = np.unique(np.concatenate((labels[0], labels[-1], labels[:, 0], labels[:, -1])))
    border = border[border != 0]
    sea = np.isin(labels, border)
    del labels
    g = grid_parameters()
    n, m = g['n'], g['m']
    col, row = np.meshgrid(np.arange(n), np.arange(m))
    x = g['origin'][0] + col * g['dx']
    y = g['origin'][1] - row * g['dy'] - (col % 2) * g['dy'] / 2
    p1, p2 = np.array(g['standardParallels']) * RAD
    t = lambda p: np.tan(np.pi / 4 + p / 2)
    cone = np.log(np.cos(p1) / np.cos(p2)) / np.log(t(p2) / t(p1))
    f = np.cos(p1) * t(p1) ** cone / cone
    rf = g['R'] * f
    rho0 = rf / t(g['lat0'] * RAD) ** cone

    def inverse(px, py):
        rho = np.hypot(px, rho0 - py)
        lon = g['lon0'] + np.arctan2(px, rho0 - py) / cone / RAD
        lat = (2 * np.arctan((rf / rho) ** (1 / cone)) - np.pi / 2) / RAD
        return lon, lat

    lon, lat = inverse(x, y)
    west, south, east, north = g['bounds']
    valid = (lon >= west) & (lon <= east) & (lat >= south) & (lat <= north)
    xv, yv = x[valid], y[valid]
    samples, seas = [], []
    # Sample the center and six points within each hexagon. At z5 the source
    # pixel spacing is roughly 2–5 km over the requested latitude range.
    offsets = [(0., 0.)] + [
        (4.5 * math.cos(i * math.pi / 3), 4.5 * math.sin(i * math.pi / 3))
        for i in range(6)]
    for ox, oy in offsets:
        slon, slat = inverse(xv + ox, yv + oy)
        world = 256 * 2 ** 5
        px = np.floor((slon + 180) / 360 * world).astype(int) - 21 * 256
        py = np.floor((1 - np.arcsinh(np.tan(slat * RAD)) / np.pi) / 2 * world).astype(int) - 9 * 256
        if np.any(px < 0) or np.any(py < 0) or np.any(px >= z.shape[1]) or np.any(py >= z.shape[0]):
            raise ValueError('Tile cache does not cover sample positions')
        samples.append(z[py, px])
        seas.append(sea[py, px])
    samples = np.stack(samples)
    water = np.sum(seas, axis=0) >= 4
    land_samples = np.where(np.stack(seas), np.nan, samples)
    # Ignore ocean depths when estimating land height and local relief.
    count = np.sum(~np.isnan(land_samples), axis=0)
    mean = np.divide(np.nansum(land_samples, axis=0), count,
                     out=np.zeros(count.shape), where=count > 0)
    low = np.min(np.where(np.isnan(land_samples), np.inf, land_samples), axis=0)
    high = np.max(np.where(np.isnan(land_samples), -np.inf, land_samples), axis=0)
    relief = np.where(count > 1, high - low, 0)
    kind = np.zeros(mean.shape, dtype=np.uint8)
    kind[relief >= 100] = 1
    kind[(relief >= 400) | ((mean >= 2500) & (relief >= 200))] = 2
    kind[(relief >= 1000) | ((mean >= 4500) & (relief >= 400))] = 3
    kind[water] = 5
    height = np.zeros(n * m, dtype='<i2')
    terrain = np.zeros(n * m, dtype=np.uint8)
    height[valid.ravel()] = np.where(water, 0, np.rint(mean)).clip(-32768, 32767).astype('<i2')
    terrain[valid.ravel()] = kind
    encode = lambda a: base64.b64encode(a.tobytes()).decode('ascii')
    credits = ('Mapzen Terrain Tiles / AWS Open Data — '
               'https://registry.opendata.aws/terrain-tiles/ '
               '(Terrarium z5, aggregated; sources and attribution at the linked registry)')
    output = """'use strict';
// Generated by tools/build_asia.py from Mapzen Terrarium z5 tiles.
globalThis.AsiaTerrain=(()=>{
  const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const bytes=decode(HEIGHT);
  const height=new Int16Array(bytes.length/2);
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  for(let i=0;i<height.length;i++)height[i]=view.getInt16(i*2,true);
  const terrain=decode(TERRAIN);
  return {height,terrain,credits:CREDITS};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.AsiaTerrain;
"""
    output = output.replace('HEIGHT', json.dumps(encode(height))).replace(
        'TERRAIN', json.dumps(encode(terrain))).replace('CREDITS', json.dumps(credits))
    (ROOT / 'asia-terrain.js').write_text(output, encoding='ascii')
    print(f'{n} x {m}, {valid.sum()} cells, terrain counts '
          f'{dict(zip(*np.unique(kind, return_counts=True)))}, '
          f'height {height.min()}..{height.max()} m')


if __name__ == '__main__':
    build()
