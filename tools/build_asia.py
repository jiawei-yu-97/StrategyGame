"""Build offline Asia terrain from cached Mapzen Terrarium z5 tiles.

Requires Python 3, numpy, Pillow, rasterio and Node.js. No network access is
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

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / 'dist/geo/asia/5'
LANDCOVER = ROOT / 'dist/geo/asia/landcover.tif'
RAD = math.pi / 180


def ocean_mask(z):
    """Four-connected negative pixels reached from the tile boundary."""
    try:
        from scipy import ndimage
        labels, _ = ndimage.label(z < -1)
        border = np.unique(np.concatenate((labels[0], labels[-1], labels[:, 0], labels[:, -1])))
        return np.isin(labels, border[border != 0])
    except ImportError:
        # Scanline flood fill avoids requiring scipy in the rasterio environment.
        negative = z < -1
        sea = np.zeros(z.shape, dtype=bool)
        h, w = z.shape
        stack = [(0, x) for x in np.flatnonzero(negative[0])]
        stack += [(h-1, x) for x in np.flatnonzero(negative[-1])]
        stack += [(y, 0) for y in np.flatnonzero(negative[:, 0])]
        stack += [(y, w-1) for y in np.flatnonzero(negative[:, -1])]
        while stack:
            y, x = stack.pop()
            if sea[y, x] or not negative[y, x]:
                continue
            left = x
            right = x + 1
            while left > 0 and negative[y, left-1] and not sea[y, left-1]:
                left -= 1
            while right < w and negative[y, right] and not sea[y, right]:
                right += 1
            sea[y, left:right] = True
            for yy in (y-1, y+1):
                if not 0 <= yy < h:
                    continue
                pending = negative[yy, left:right] & ~sea[yy, left:right]
                starts = np.flatnonzero(pending & ~np.r_[False, pending[:-1]])
                stack.extend((yy, left+int(i)) for i in starts)
        return sea


def read_landcover():
    """Read ESA CCI classes into a 0.01-degree nearest-neighbor window."""
    import rasterio
    from rasterio.transform import from_origin
    from rasterio.warp import reproject, Resampling
    if not LANDCOVER.exists():
        raise FileNotFoundError(f'Missing ESA CCI raster: {LANDCOVER}')
    cover = np.zeros((4900, 8700), dtype=np.uint8)
    with rasterio.open(LANDCOVER) as src:
        if not src.crs or src.count != 1:
            raise ValueError('Land cover must be a georeferenced single-band raster')
        reproject(rasterio.band(src, 1), cover, src_transform=src.transform,
                  src_crs=src.crs, dst_transform=from_origin(59, 58, .01, .01),
                  dst_crs='EPSG:4326', dst_nodata=0, resampling=Resampling.nearest)
    return cover


def classify_cover(samples):
    """0 other/unknown, 4 tree cover, 6 bare ground.

    ESA CCI 201 is consolidated bare ground and 220 is permanent snow/ice.
    Class 200 is undifferentiated bare ground and 202 is unconsolidated
    bare ground. Neither necessarily represents desert.
    """
    forest = np.isin(samples, [50, 60, 61, 62, 70, 71, 72, 80, 81, 82, 90, 160, 170])
    bare = np.isin(samples, [200, 202])
    threshold = samples.shape[0] // 2 + 1
    result = np.zeros(samples.shape[1:], dtype=np.uint8)
    result[np.sum(forest, axis=0) >= threshold] = 4
    result[np.sum(bare, axis=0) >= threshold] = 6
    return result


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
    sea = ocean_mask(z)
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
    landcover = read_landcover()
    cover_samples = []
    # Sample two rings to reduce single-pixel sensitivity at cell boundaries.
    cover_offsets = [(0., 0.)]
    for radius, count_on_ring in ((2.5, 6), (4.5, 12)):
        cover_offsets.extend((radius * math.cos(i * 2 * math.pi / count_on_ring),
                              radius * math.sin(i * 2 * math.pi / count_on_ring))
                             for i in range(count_on_ring))
    for ox, oy in cover_offsets:
        slon, slat = inverse(xv + ox, yv + oy)
        cx = np.floor((slon - 59) * 100).astype(int)
        cy = np.floor((58 - slat) * 100).astype(int)
        if np.any(cx < 0) or np.any(cy < 0) or np.any(cx >= 8700) or np.any(cy >= 4900):
            raise ValueError('Land cover raster does not cover sample positions')
        cover_samples.append(landcover[cy, cx])
    cover_kind = classify_cover(np.stack(cover_samples))
    cover_kind[water] = 0
    # Forest on level ground uses the game's forest terrain. Steeper terrain
    # retains its relief-based movement rules, with cover available separately.
    kind[(kind == 0) & (cover_kind == 4)] = 4
    height = np.zeros(n * m, dtype='<i2')
    terrain = np.zeros(n * m, dtype=np.uint8)
    cover = np.zeros(n * m, dtype=np.uint8)
    height[valid.ravel()] = np.where(water, 0, np.rint(mean)).clip(-32768, 32767).astype('<i2')
    terrain[valid.ravel()] = kind
    cover[valid.ravel()] = cover_kind
    encode = lambda a: base64.b64encode(a.tobytes()).decode('ascii')
    credits = ('Mapzen Terrain Tiles / AWS Open Data — '
               'https://registry.opendata.aws/terrain-tiles/ '
               '(Terrarium z5, aggregated; sources and attribution at the linked registry). '
               'ESA CCI / Copernicus Climate Change Service land cover 2020, v2.1.1 '
               '(300 m; aggregated). https://cds.climate.copernicus.eu/datasets/satellite-land-cover')
    output = """'use strict';
// Generated by tools/build_asia.py from Mapzen Terrarium z5 tiles.
globalThis.AsiaTerrain=(()=>{
  const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const bytes=decode(HEIGHT);
  const height=new Int16Array(bytes.length/2);
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  for(let i=0;i<height.length;i++)height[i]=view.getInt16(i*2,true);
  const terrain=decode(TERRAIN);
  const cover=decode(COVER);
  return {height,terrain,cover,credits:CREDITS};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.AsiaTerrain;
"""
    output = output.replace('HEIGHT', json.dumps(encode(height))).replace(
        'TERRAIN', json.dumps(encode(terrain))).replace('COVER', json.dumps(encode(cover))).replace('CREDITS', json.dumps(credits))
    (ROOT / 'asia-terrain.js').write_text(output, encoding='ascii')
    print(f'{n} x {m}, {valid.sum()} cells, terrain counts '
          f'{dict(zip(*np.unique(kind, return_counts=True)))}, '
          f'cover counts {dict(zip(*np.unique(cover_kind, return_counts=True)))}, '
          f'height {height.min()}..{height.max()} m')


if __name__ == '__main__':
    build()
