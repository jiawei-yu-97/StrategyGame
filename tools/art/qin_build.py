"""Build an isolated terrain experiment from the editable East Asia master map."""
import argparse
import hashlib
import json
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from qin_paint import paint
from qin_rivers import draw_rivers

SCALE, CHUNK, PAD = 48, 16, 4


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', default='maps/东亚主地图.asia')
    parser.add_argument('--output', default='experiment/qin/terrain.webp')
    parser.add_argument('--cache', default='dist/qin-cache')
    parser.add_argument('--edit', help='local x,y,height delta for incremental timing')
    args = parser.parse_args()
    start = time.perf_counter()
    source = ROOT / args.source
    raw = subprocess.check_output(['node', str(ROOT / 'tools/art/qin_export.cjs'), str(source)], cwd=ROOT)
    data = json.loads(raw)
    arrays = [np.asarray(data[key], dtype=np.int32) for key in ('heightData', 'cover', 'water')]
    if args.edit:
        x, y, delta = map(int, args.edit.split(','))
        if not (0 <= x < data['width'] and 0 <= y < data['height']):
            raise ValueError('edit outside region')
        arrays[0][y + PAD, x + PAD] += delta
    cache = ROOT / args.cache
    cache.mkdir(parents=True, exist_ok=True)
    output = ROOT / args.output
    output.parent.mkdir(parents=True, exist_ok=True)
    # Hash rendering implementation and all DEM tiles, so changing the painter or
    # source imagery invalidates existing cached chunks.
    version = hashlib.sha256()
    for path in sorted([ROOT / 'tools/art/qin_paint.py', ROOT / 'tools/art/qin_detail.py', ROOT / 'asia-grid.js', *list((ROOT / 'maps/asia-tiles').glob('*.js'))]):
        if path.exists():
            version.update(str(path.relative_to(ROOT)).encode())
            version.update(path.read_bytes())
    version_bytes = version.digest()
    canvas = Image.new('RGB', (data['width'] * SCALE, data['height'] * SCALE))
    hits = misses = 0
    for y in range(0, data['height'], CHUNK):
        for x in range(0, data['width'], CHUNK):
            w, h = min(CHUNK, data['width'] - x), min(CHUNK, data['height'] - y)
            chunk = [a[y:y+h+2*PAD, x:x+w+2*PAD] for a in arrays]
            ox, oy = data['left'] + x - PAD, data['top'] + y - PAD
            digest = hashlib.sha256(version_bytes)
            digest.update(f'{ox},{oy},{SCALE},{w},{h}'.encode())
            for a in chunk:
                digest.update(a.tobytes())
            file = cache / (digest.hexdigest() + '.png')
            if file.exists():
                with Image.open(file) as im:
                    tile = im.convert('RGB')
                hits += 1
            else:
                painted = paint(*chunk, ox, oy, SCALE)
                if painted.size != ((w+2*PAD)*SCALE, (h+2*PAD)*SCALE):
                    raise ValueError(f'unexpected paint size: {painted.size}')
                tile = painted.crop((PAD*SCALE, PAD*SCALE, (PAD+w)*SCALE, (PAD+h)*SCALE)).convert('RGB')
                tile.save(file, format='PNG')
                misses += 1
            canvas.paste(tile, (x*SCALE, y*SCALE))
    draw_rivers(canvas, data)
    canvas.save(output, format='WEBP', quality=94, method=4)
    meta = {k: data[k] for k in ('left', 'top', 'width', 'height', 'sites')}
    meta.update(scale=SCALE, source='East Asia master map')
    output.with_name('metadata.js').write_text('window.QIN_METADATA = ' + json.dumps(meta, ensure_ascii=False, indent=2) + ';\n', encoding='utf-8')
    preview = ROOT / 'dist/qin-preview.png'
    preview.parent.mkdir(parents=True, exist_ok=True)
    canvas.resize((1100, round(canvas.height * 1100 / canvas.width)), Image.LANCZOS).save(preview)
    print(f'{output}: {canvas.width}x{canvas.height}; cache hits={hits}, rendered={misses}; {time.perf_counter()-start:.2f}s')


if __name__ == '__main__':
    main()
