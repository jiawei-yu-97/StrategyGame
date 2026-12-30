"""East Asia adapter for regions-v3. Prepare references, then validate and merge painted tiles."""
import argparse
import hashlib
import io
import json
import math
from pathlib import Path
import subprocess
import sys

import numpy as np
from PIL import Image, ImageFilter
import render_regions as rr
import asia_water

HERE = Path(__file__).resolve().parent
PROMPT = rr.PROMPT.format(
    region="East Asia. Follow the reference relief and local vegetation exactly.",
    legend="Pale rock is high relief, ochre plains are fields, green ridges are wooded mountains.")


def spans(length, limit, overlap=144):
    if length <= limit:
        return [(0, length)]
    count = math.ceil((length - limit) / (limit - overlap)) + 1
    starts = np.linspace(0, length - limit, count).round().astype(int)
    return [(int(x), int(x + limit)) for x in starts]


def weights(axis, i):
    a, b = axis[i]
    return rr.sm.ramp(b-a, axis[i-1][1]-a if i else 0,
                      b-axis[i+1][0] if i+1 < len(axis) else 0)


def process(base, folder, limit, out, generate=False, grid=None):
    if grid:
        base, water_mask = asia_water.guide(base, grid)
    xs, ys = spans(base.width, limit), spans(base.height, limit)
    print(f"{len(xs)} x {len(ys)} = {len(xs)*len(ys)} tiles")
    folder.mkdir(parents=True, exist_ok=True)
    (folder/'prompt.txt').write_text(PROMPT, encoding='utf8')
    if out:
        canvas = np.zeros((base.height, base.width, 4), np.float32)
    for r, (y, bottom) in enumerate(ys):
        for c, (x, right) in enumerate(xs):
            src = base.crop((x, y, right, bottom))
            if not grid:
                src.thumbnail((1080, 1200))
            key = hashlib.sha256(PROMPT.encode()+src.tobytes()).hexdigest()[:12]
            name = f'{r}-{c}-{key}'
            ref = folder/f'{name}.png'
            src.save(ref)
            hit = folder/f'{name}-paint.png'
            if not out:
                print(ref)
                continue
            rr.sm.TW, rr.sm.TH = src.size
            for attempt in range(5):
                if hit.exists():
                    ai = Image.open(hit).convert('RGB')
                    try:
                        if grid and (ai.width < src.width or ai.height < src.height):
                            raise ValueError(f'Painting is smaller than {src.size}')
                        check = ai.resize(src.size, Image.Resampling.LANCZOS)
                        if grid:
                            check = asia_water.restore_land(check, water_mask[y:bottom, x:right])
                        accepted = rr.tile_ok(src, check)
                    except ValueError as error:
                        print(name, error)
                        accepted = False
                    print(name, 'accepted', accepted)
                    if accepted:
                        break
                if not generate or attempt == 4:
                    raise ValueError(f'Missing or rejected painting: {hit}')
                result = subprocess.run([sys.executable, str(HERE/'gen.py'), 'asia-'+name,
                                         PROMPT, '--ref', str(ref), '--aspect', '1:1'],
                                        check=True, stdout=subprocess.PIPE, text=True)
                Image.open(result.stdout.strip().splitlines()[-1]).save(hit)
            w = weights(ys, r)[:, None] * weights(xs, c)
            area = canvas[y:bottom, x:right]
            tile = check if grid else ai.resize((right-x, bottom-y))
            rgb = np.asarray(tile, np.float32)
            if grid:
                # Blend broad colours across the overlap, but switch tree crowns
                # and other fine strokes in a narrow band to avoid double images.
                coarse = np.asarray(tile.filter(ImageFilter.GaussianBlur(5)), np.float32)
                def detail(t):
                    return t**4 / (t**4 + (1-t)**4)
                sharp = detail(weights(ys, r))[:, None] * detail(weights(xs, c))
                area[:, :, :3] += coarse*w[..., None] + (rgb-coarse)*sharp[..., None]
            else:
                area[:, :, :3] += rgb*w[..., None]
            area[:, :, 3] += w
    if not out:
        return
    if canvas[:, :, 3].min() <= 0:
        raise ValueError('Uncovered pixels')
    painted = Image.fromarray(np.clip(canvas[:, :, :3]/canvas[:, :, 3:], 0, 255).astype('uint8'))
    del canvas
    # Restore water after stitching. Process with a halo to bound peak RAM.
    for y in range(0, base.height, 512):
        top, end = max(0, y-96), min(base.height, y+512+96)
        box = (0, top, base.width, end)
        raw = np.asarray(base.crop(box), np.int16)
        wet = (raw[:, :, 2]-raw[:, :, 0] > 25).astype(float)
        if grid:
            wet = water_mask[top:end]
        strip = rr.paint_water(painted.crop(box), wet)
        if grid:
            # Keep depth and highlights, but make shallow water distinguishable from forest.
            pixels = np.asarray(strip, np.float32) + wet[..., None] * [-39, 3, 19]
            strip = Image.fromarray(np.clip(pixels, 0, 255).astype('uint8'))
        base.paste(strip.crop((0, y-top, base.width, min(y+512, end)-top)), (0, y))
    if grid:
        base = asia_water.finish_banks(base, grid)
    encoded = io.BytesIO()
    base.save(encoded, format='WEBP', quality=92)
    if grid:
        scores = asia_water.coverage(Image.open(encoded), grid)
        failed = [k for k, ratio in scores.items() if ratio <= .5]
        if failed:
            raise ValueError(f'Insufficient water coverage: {failed}')
        if scores:
            print(f'Water cells: {len(scores)}, minimum {min(scores.values()):.2%}, '
                  f'mean {np.mean(list(scores.values())):.2%}')
        (folder/'coverage.json').write_text(json.dumps(scores, indent=2), encoding='utf8')
    Path(out).write_bytes(encoded.getvalue())


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('map', type=Path)
    p.add_argument('folder', type=Path)
    p.add_argument('--hanzhong', action='store_true')
    p.add_argument('--master', action='store_true', help='Use the compiled master-map campaign crop')
    p.add_argument('--limit', type=int)
    p.add_argument('--out', type=Path)
    p.add_argument('--generate', action='store_true')
    a = p.parse_args()
    if a.limit is None:
        a.limit = 1152 if a.hanzhong else 1440
    if a.limit < 512 or (a.generate and not a.out):
        p.error('limit >= 512; --generate requires --out')
    a.folder.mkdir(parents=True, exist_ok=True)
    path = a.folder/'base.png'
    subprocess.run(['node', str(HERE.parent/'render_asia_game.cjs'), '--art',
                    *(['--hanzhong'] if a.hanzhong else []),
                    *(['--master'] if a.master else []), str(a.map), str(path)], check=True)
    grid = json.loads(path.with_suffix('.png.json').read_text(encoding='utf8')) if a.hanzhong else None
    process(Image.open(path).convert('RGB'), a.folder, a.limit, a.out, a.generate, grid)
