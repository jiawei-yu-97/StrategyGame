"""Build the Han campaign art at the original battle grid's pixel bounds."""
import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
from PIL import Image, ImageDraw
from qin_detail import detail
from han_campaign_water import apply_water
from han_land import land
from han_trees import trees

ROOT = Path(__file__).resolve().parents[2]
MAP = ROOT / 'maps/asia-hanzhong.js'
BASE = ROOT / 'maps/asia-hanzhong-game.webp'
OUT = ROOT / 'maps/asia-hanzhong-art-v2.webp'


def main():
    script = "require(process.argv[1]);console.log(JSON.stringify(globalThis.AsiaV03Map))"
    data = json.loads(subprocess.check_output(['node', '-e', script, str(MAP)], encoding='utf-8'))
    n, m = data['n'], data['m']
    first = data['localLookup'][0]
    # The compiled lookup is authoritative for the campaign crop.
    grid_width = json.loads(subprocess.check_output(['node', '-e', "console.log(JSON.stringify(require(process.argv[1]).n))", str(ROOT / 'asia-grid.js')], encoding='utf-8'))
    left, top = first % grid_width, first // grid_width
    expected = [(top + y) * grid_width + left + x for y in range(m) for x in range(n)]
    if data['localLookup'] != expected or left % 2:
        raise ValueError('campaign lookup is not an aligned rectangular crop')
    width, height = n * 42, round((m + .5) * 36)
    image = Image.open(BASE).convert('RGB')
    if image.size != (width, height):
        raise ValueError('base image does not match campaign bounds')
    result = Image.new('RGB', image.size)
    lines = json.loads(subprocess.check_output(['node', str(ROOT / 'tools/art/qin_river_lines.cjs'), str(left), str(top), str(n), str(m)], encoding='utf-8'))
    reference = Image.new('1', (width, height))
    draw = ImageDraw.Draw(reference)
    for line in lines:
        points = np.asarray(line['points'], dtype=np.float32)
        for _ in range(2):
            points[1:-1] = .2*points[:-2] + .6*points[1:-1] + .2*points[2:]
        points[:,0] *= 42
        points[:,1] *= 36
        draw.line([tuple(p) for p in points], fill=1, width=7, joint='curve')
    reference = np.asarray(reference)
    heights = np.empty((height, width), np.float16)
    distances = np.empty((height, width), np.float16)
    # Padding is cropped away after relief, water and lighting calculations.
    for row in range(0, m, 8):
        r0, r1 = max(0, row - 2), min(m, row + 10)
        y0, y1 = r0 * 36, (r1 * 36 if r1 < m else height)
        # DEM sampling uses square 42px cells, then scales to the game's 42×36 grid.
        dem = detail(left, top + r0, n, r1-r0, 42)
        dem = np.asarray(Image.fromarray(dem).resize((width, (r1-r0)*36), Image.Resampling.BILINEAR), dtype=np.float32)
        if r1 == m:
            dem = np.pad(dem, ((0, 18), (0, 0)), mode='edge')
        dummy = np.zeros((y1-y0, width, 3), np.uint8)
        d = apply_water(dummy, data, (0, y0, width, y1), 1, distance_only=True, reference=reference[y0:y1])
        rgb, z = land(d*3, np.zeros_like(d), dem=dem, offset_y=y0)
        apply_water(rgb, data, (0, y0, width, y1), 1, reference=reference[y0:y1])
        start, end = row*36-y0, min((row+8)*36, height)-y0
        if row+8 >= m:
            end = height-y0
        result.paste(Image.fromarray(rgb[start:end]), (0, row*36))
        heights[row*36:row*36+end-start] = z[start:end]
        distances[row*36:row*36+end-start] = d[start:end]
        print(f'rows {row}–{min(row+8,m)} / {m}', flush=True)
    rgb = np.asarray(result).copy()
    trees(rgb, heights, distances, scale=1/3)
    result = Image.fromarray(rgb)
    result.save(OUT, 'WEBP', quality=95, method=4)
    print(f'{OUT}: {width}x{height}, crop {left},{top}', flush=True)


if __name__ == '__main__':
    main()
