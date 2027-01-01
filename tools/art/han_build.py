"""Build the independent Han valley image from reproducible, cached stages."""
import argparse
import hashlib
import json
import subprocess
import time
from pathlib import Path
import numpy as np
from PIL import Image
from han_config import LEFT, TOP, N, S
from han_water import river, water
from han_land import land
from han_trees import trees

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
CACHE = ROOT / 'dist/han-cache'
OUT = ROOT / 'experiment/han'
SIZE = N * S


def key(paths, inputs=()):
    h = hashlib.sha256()
    h.update(f'{LEFT},{TOP},{N},{S}'.encode())
    for path in sorted(paths):
        h.update(str(path.relative_to(ROOT)).encode())
        h.update(path.read_bytes())
    for a in inputs:
        h.update(np.ascontiguousarray(a).tobytes())
    return h.hexdigest()[:24]


def stage(name, digest, fn):
    path = CACHE / f'{name}-{digest}.npz'
    start = time.perf_counter()
    if path.exists():
        with np.load(path) as f:
            values = tuple(f[k] for k in sorted(f.files))
        status = 'hit'
    else:
        values = fn()
        np.savez_compressed(path, *values)
        status = 'built'
    print(f'{name}: {status} {time.perf_counter()-start:.2f}s', flush=True)
    return values


def project(rgb, z, d):
    """Rasterize an orthographic height field, nearer rows occluding farther rows.

    Camera tilt changes only vertical position. Missing pixels between samples and
    beyond the projected boundary are filled from the nearest visible sample in
    the same column, so edges and steep slopes cannot leave transparent holes.
    """
    h, w = z.shape
    row = np.arange(h, dtype=np.int32)[:, None]
    col = np.arange(w, dtype=np.int32)[None, :]
    dest_y = np.clip(np.rint(row * 1.12 - h * .06 - z * .42), 0, h - 1).astype(np.int32)
    dest = (dest_y * w + col).ravel()
    src = np.arange(h * w, dtype=np.int32)
    visible = np.full(h * w, -1, dtype=np.int32)
    np.maximum.at(visible, dest, src)
    visible = visible.reshape(h, w)
    present = visible >= 0
    nearest_up = np.maximum.accumulate(np.where(present, row, -h), axis=0)
    nearest_down = np.minimum.accumulate(np.where(present, row, 2*h)[::-1], axis=0)[::-1]
    chosen = np.where(row - nearest_up <= nearest_down - row, nearest_up, nearest_down)
    chosen = np.clip(chosen, 0, h - 1)
    visible = visible[chosen, col]
    if (visible < 0).any():
        raise ValueError('projection contains an unfilled column')
    return rgb.reshape(-1, 3)[visible], z.ravel()[visible], d.ravel()[visible]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', help='map save; defaults to the local master if available')
    args = parser.parse_args()
    start = time.perf_counter()
    source = ROOT / (args.source or 'maps/东亚主地图.asia')
    if args.source and not source.is_file():
        parser.error(f'source does not exist: {source}')
    edits = json.loads(subprocess.check_output(['node', str(HERE / 'han_edits.cjs'), str(source), str(LEFT), str(TOP), str(N)], cwd=ROOT)) if source.is_file() else []
    if not source.is_file():
        print('master map missing: using detail DEM without edited cells', flush=True)
    print(f'explicit edited cells: {len(edits)}', flush=True)
    CACHE.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    water_files = [HERE / 'han_water.py', HERE / 'han_config.py', HERE / 'qin_river_lines.cjs', ROOT / 'asia-grid.js', ROOT / 'asia-history.js']
    river_key = key(water_files)
    land_files = [HERE / 'han_land.py', HERE / 'han_config.py', HERE / 'qin_detail.py', *list((ROOT / 'maps/asia-tiles').glob('*.js'))]
    final_files = water_files + land_files + [HERE / 'han_build.py', HERE / 'han_trees.py', ROOT / 'experiment/qin/terrain.webp']
    edit_bytes = np.frombuffer(json.dumps(edits, sort_keys=True).encode(), dtype=np.uint8)
    final_key = key(final_files, (edit_bytes,))
    marker = CACHE / 'final-key.txt'
    outputs = [OUT / 'valley.webp', OUT / 'relief.webp', OUT / 'before.webp', ROOT / 'dist/han-preview.png']
    if marker.exists() and marker.read_text() == final_key and all(p.is_file() for p in outputs):
        print(f'final: hit, no encoding; total {time.perf_counter()-start:.2f}s', flush=True)
        return
    d, t = stage('river', river_key, river)
    if d.shape != (SIZE, SIZE) or t.shape != d.shape:
        raise ValueError('river arrays have wrong dimensions')
    rgb, z = stage('land', key(land_files, (d, t, edit_bytes)), lambda: land(d, t, edits))
    rgb = rgb.copy()
    z = z.copy()
    water(rgb, z, d, t)
    projected_rgb, projected_z, projected_d = project(rgb, z, d)
    Image.fromarray(projected_rgb).save(OUT / 'relief.webp', quality=95, method=4)
    trees(projected_rgb, projected_z, projected_d)
    image = Image.fromarray(projected_rgb)
    image.save(OUT / 'valley.webp', quality=95, method=4)
    image.resize((1000, 1000), Image.Resampling.LANCZOS).save(ROOT / 'dist/han-preview.png')
    with Image.open(ROOT / 'experiment/qin/terrain.webp') as original:
        box = ((LEFT - 584)*48, (TOP - 300)*48, (LEFT - 584 + N)*48, (TOP - 300 + N)*48)
        crop = original.crop(box).resize((SIZE, SIZE), Image.Resampling.LANCZOS).convert('RGB')
    zeros = np.zeros((SIZE, SIZE), dtype=np.float32)
    before, _, _ = project(np.asarray(crop), zeros, zeros)
    Image.fromarray(before).save(OUT / 'before.webp', quality=95, method=4)
    marker.write_text(final_key)
    print(f'outputs {SIZE}x{SIZE}; total {time.perf_counter()-start:.2f}s', flush=True)


if __name__ == '__main__':
    main()
