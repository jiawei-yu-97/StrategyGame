"""Sample the Asia detail DEM in the game renderer's projected coordinates."""

import base64
from functools import lru_cache
from io import BytesIO
import math
from pathlib import Path
import re
import json
import subprocess

import numpy as np
from PIL import Image

_ROOT = Path(__file__).resolve().parents[2]
_TILES = _ROOT / 'maps' / 'asia-tiles'
_GRID = json.loads(subprocess.check_output(
    ['node', '-e', "const g=require(process.argv[1]);console.log(JSON.stringify({R:g.R,lon0:g.lon0,lat0:g.lat0,standardParallels:g.standardParallels,dx:g.dx,dy:g.dy,origin:g.origin,bounds:g.bounds}))", str(_ROOT / 'asia-grid.js')],
    text=True, encoding='utf-8'))
_RAD = math.pi / 180
_R = _GRID['R']
_DX, _DY = _GRID['dx'], _GRID['dy']
_LON0, _LAT0 = _GRID['lon0'], _GRID['lat0']
_P1, _P2 = _GRID['standardParallels']
_T = lambda lat: math.tan(math.pi / 4 + lat * _RAD / 2)
_CONE = math.log(math.cos(_P1 * _RAD) / math.cos(_P2 * _RAD)) / math.log(_T(_P2) / _T(_P1))
_F = math.cos(_P1 * _RAD) * _T(_P1) ** _CONE / _CONE
_RHO0 = _R * _F / _T(_LAT0) ** _CONE
_ORIGIN = _GRID['origin']


@lru_cache(maxsize=64)
def _tile(tx, ty):
    path = _TILES / f'{tx}_{ty}.js'
    try:
        text = path.read_text(encoding='utf-8')
    except FileNotFoundError as exc:
        raise FileNotFoundError(f'缺少精细地形瓦片 {tx}_{ty}: {path}') from exc
    match = re.search(r"'([A-Za-z0-9+/=]+)'", text)
    if not match:
        raise ValueError(f'精细地形瓦片格式无效: {path}')
    with Image.open(BytesIO(base64.b64decode(match.group(1)))) as image:
        image = image.convert('RGB')
        if image.size != (722, 722):
            raise ValueError(f'精细地形瓦片尺寸无效: {path}: {image.size}')
        return np.asarray(image).copy()


def detail(ox, oy, w, h, scale):
    """Return (h*scale, w*scale) float32 elevation in metres.

    ox/oy are global grid coordinates. Include any padding in the arguments.
    Pixel centres and nearest DEM samples match render_asia_game.cjs.
    """
    if any(not isinstance(v, (int, np.integer)) for v in (ox, oy, w, h, scale)):
        raise TypeError('grid coordinates, dimensions and scale must be integers')
    if w <= 0 or h <= 0 or scale <= 0:
        raise ValueError('width, height and scale must be positive')
    x = _ORIGIN[0] + (ox + (np.arange(w * scale) + .5) / scale - .5) * _DX
    y = _ORIGIN[1] - (oy + (np.arange(h * scale) + .5) / scale - .5) * _DY
    x, y = np.meshgrid(x, y)
    rho = np.hypot(x, _RHO0 - y)
    lon = _LON0 + np.arctan2(x, _RHO0 - y) / _CONE / _RAD
    lat = (2 * np.arctan((_R * _F / rho) ** (1 / _CONE)) - np.pi / 2) / _RAD
    gx, gy = (lon - _GRID['bounds'][0]) * 360, (_GRID['bounds'][3] - lat) * 360
    tx, ty = np.floor(gx / 720).astype(int), np.floor(gy / 720).astype(int)
    px, py = np.floor(gx - tx * 720).astype(int) + 1, np.floor(gy - ty * 720).astype(int) + 1
    result = np.empty((h * scale, w * scale), dtype=np.float32)
    # Encode tile pairs into one integer, avoiding the expensive axis-wise sort.
    min_x, min_y = int(tx.min()), int(ty.min())
    stride = int(ty.max()) - min_y + 1
    keys = (tx - min_x) * stride + (ty - min_y)
    for key in np.unique(keys):
        a, b = int(key // stride) + min_x, int(key % stride) + min_y
        selected = keys == key
        rgb = _tile(int(a), int(b))[py[selected], px[selected]].astype(np.int32)
        result[selected] = np.maximum(0, rgb[:, 0] * 256 + rgb[:, 1] - 1024)
    return result
