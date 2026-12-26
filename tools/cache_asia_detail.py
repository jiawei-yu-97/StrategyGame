"""Cache public Mapzen Terrarium z9 elevation for the East Asia detail tiles."""
import concurrent.futures as futures
import io
import math
from pathlib import Path
import threading
import time


from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / 'dist/geo/asia/9'
local = threading.local()


def mercator(lat):
    return 256 * (1 - math.asinh(math.tan(math.radians(lat))) / math.pi)


def fetch(pair):
    import requests
    x, y = pair
    path = CACHE / str(x) / f'{y}.png'
    if path.exists():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    if not hasattr(local, 'session'):
        local.session = requests.Session()
    for attempt in range(5):
        try:
            r = local.session.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/9/{x}/{y}.png', timeout=25)
            r.raise_for_status()
            with Image.open(io.BytesIO(r.content)) as img:
                img.load()
                if img.size != (256, 256):
                    raise ValueError('Unexpected tile size')
            path.with_suffix('.tmp').write_bytes(r.content)
            path.with_suffix('.tmp').replace(path)
            return
        except Exception as exc:
            if attempt == 4:
                print(pair, exc, flush=True)
                return pair
            time.sleep(2 ** attempt)


if __name__ == '__main__':
    pairs = [(x, y) for y in range(int(mercator(57.02)), int(mercator(8.98))+1)
             for x in range(int(239.98*512/360), int(326.02*512/360)+1)]
    failed = []
    with futures.ThreadPoolExecutor(16) as pool:
        for i, error in enumerate(pool.map(fetch, pairs), 1):
            if error:
                failed.append(error)
            if i % 250 == 0:
                print(i, len(pairs), flush=True)
    if failed:
        raise SystemExit(f'{len(failed)} tiles failed. Rerun to resume.')
