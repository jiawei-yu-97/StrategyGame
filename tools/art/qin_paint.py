"""Deterministic, padded tile painter for the Qinling / Hanzhong terrain study.

All texture phases use global pixel coordinates. Supply at least four cells of
padding and discard them after painting, so interpolation and gradients at
adjacent output tile edges see the same source data.
"""
from PIL import Image, ImageFilter
import numpy as np


def _resize(a, size, ox=0):
    """Bilinear sampling of the editor's odd-column, half-cell offset grid."""
    a = np.asarray(a, dtype=np.float32)
    w, h = size
    scale = w / a.shape[1]
    px = (np.arange(w, dtype=np.float32) + .5) / scale - .5
    x0 = np.floor(px).astype(np.int32)
    fx = px - x0
    py = (np.arange(h, dtype=np.float32) + .5) / scale - .5
    def column(xi):
        shift = ((xi + int(ox)) & 1) * .5
        yy = py[:, None] - shift[None, :]
        y0 = np.floor(yy).astype(np.int32)
        fy = yy - y0
        xx = np.clip(xi, 0, a.shape[1]-1)[None, :]
        return (a[np.clip(y0, 0, a.shape[0]-1), xx] * (1-fy) +
                a[np.clip(y0+1, 0, a.shape[0]-1), xx] * fy)
    return column(x0) * (1-fx)[None, :] + column(x0+1) * fx[None, :]


def _smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def _noise(x, y, period, seed):
    """Continuous value noise, anchored in global pixel coordinates."""
    u, v = x / period, y / period
    ix, iy = np.floor(u), np.floor(v)
    fx, fy = u - ix, v - iy
    fx = fx * fx * (3 - 2 * fx)
    fy = fy * fy * (3 - 2 * fy)
    def h(a, b):
        z = np.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453
        return z - np.floor(z)
    return ((1-fy)*((1-fx)*h(ix, iy)+fx*h(ix+1, iy)) +
            fy*((1-fx)*h(ix, iy+1)+fx*h(ix+1, iy+1))) * 2 - 1


def paint(height, cover, water, ox, oy, scale):
    """Paint padded cell arrays and return a full-size RGB PIL image.

    height is metres; cover is the renderer's 10/20/30/40/50/70/80/90
    classification; water is a boolean water mask. ox, oy are the global
    coordinates of the first padded cell and scale is pixels per cell.
    """
    height = np.asarray(height, dtype=np.float32)
    cover = np.asarray(cover)
    water = np.asarray(water)
    if height.ndim != 2 or cover.shape != height.shape or water.shape != height.shape:
        raise ValueError('height, cover and water must be equally sized 2D arrays')
    scale = int(scale)
    if scale <= 0 or not height.size:
        raise ValueError('scale and array dimensions must be positive')
    rows, cols = height.shape
    size = (cols * scale, rows * scale)
    x = np.arange(size[0], dtype=np.float64)[None, :] + int(ox) * scale
    y = np.arange(size[1], dtype=np.float64)[:, None] + int(oy) * scale
    z = _resize(np.nan_to_num(height, nan=0, posinf=0, neginf=0), size, ox)
    # Add only sub-cell real relief: the edited cell heights stay authoritative.
    # Both source and blur are globally cell-aligned; padded margins are discarded.
    try:
        from .qin_detail import detail
    except ImportError:
        from qin_detail import detail
    fine = np.asarray(detail(int(ox), int(oy), cols, rows, scale), dtype=np.float32)
    if fine.shape != z.shape or not np.isfinite(fine).all():
        raise ValueError('qin_detail returned invalid elevation raster')
    fine_im = Image.fromarray(fine, mode='F')
    coarse = fine_im.resize((cols, rows), Image.BOX)
    baseline = np.asarray(coarse.resize(size, Image.BICUBIC), dtype=np.float32)
    z = z + np.clip(fine - baseline, -650, 650) * .8
    # Smooth class weights give natural transition rather than a visible cell grid.
    def weight(mask):
        return np.clip(_resize(mask.astype(np.float32), size, ox), 0, 1)
    wet = weight((water != 0) | (cover == 80))
    forest = weight(cover == 10)
    grass = weight(cover == 20)
    barren = weight((cover == 40) | (cover == 70))
    rock = weight(cover == 50)
    marsh = weight(cover == 90)
    n0 = _noise(x, y, scale * 3.8, 1)
    n1 = _noise(x, y, scale * 1.05, 2)
    n2 = _noise(x, y, scale * .29, 3)
    n3 = _noise(x, y, max(2.0, scale * .085), 4)
    # Work at three relief scales so broad mountain masses remain legible
    # while the fine DEM supplies quieter painted ridge detail.
    def soften(a, factor):
        small = (max(1, size[0] // factor), max(1, size[1] // factor))
        return np.asarray(Image.fromarray(a.astype(np.float32), mode='F').resize(
            small, Image.BICUBIC).resize(size, Image.BICUBIC), dtype=np.float32)
    broad = soften(z, max(1, scale // 3))
    mid = soften(z, 2)
    gy, gx = np.gradient(mid)
    by, bx = np.gradient(broad)
    slope = np.sqrt(gx*gx + gy*gy)
    rugged = _smoothstep(.7, 8.0, slope)
    upland = _smoothstep(200, 2000, z)
    light = np.clip((-gx * .7 - gy * .9) / (5 + slope), -.8, .8)
    broadlight = np.clip((-bx * .7 - by * .9) / (5 + np.hypot(bx, by)), -.8, .8)
    valley = (1 - _smoothstep(180, 1000, z)) * (1 - rugged*.65)
    rgb = np.empty((*z.shape, 3), dtype=np.float32)
    rgb[:] = (174, 166, 111)
    def mix(color, amount):
        nonlocal rgb
        a = np.clip(amount, 0, 1)[..., None]
        rgb = rgb * (1-a) + np.asarray(color, dtype=np.float32) * a
    # Water cells are painted as valley land; river lines are a separate layer.
    mix((145, 160, 111), grass * .4)
    mix((64, 110, 88), forest * (.66 + .16 * upland))
    mix((110, 135, 106), upland * .32)
    mix((155, 151, 117), barren * .36)
    mix((136, 145, 120), np.maximum(rock * .35, rugged * upland * .22))
    mix((125, 153, 113), marsh * .32)
    shadow = np.clip(-(.58*light + .8*broadlight), 0, 1) * (0.3 + .65*upland)
    highlight = np.clip(.65*light + .8*broadlight, 0, 1) * (0.3 + .7*upland)
    mix((38, 83, 75), shadow * .62)
    mix((229, 200, 137), highlight * .65)
    pigment = 3*n0 + 2*n1 + 1.4*n2 + .5*n3
    # Crown clusters and small sunlit edges are anchored in global coordinates.
    crowns = _noise(x, y, max(3, scale*.13), 11)
    crownlight = _noise(x-1.8, y-2.2, max(3, scale*.13), 11) - crowns
    canopy = forest * (crowns * 5 + crownlight * 18)
    rgb += (pigment + canopy + light * 4)[..., None]
    # Small irregular, contrasting parcels in the flatter basin.
    field_x = (x + n0*scale*.23 + n1*scale*.08) / (scale*.32)
    field_y = (y + n0*scale*.17) / (scale*.22)
    fx, fy = field_x - np.floor(field_x), field_y - np.floor(field_y)
    parcel = _noise(np.floor(field_x), np.floor(field_y), 1, 24)
    edge = ((fx < .065) | (fy < .08)).astype(np.float32)
    farm = valley * (1-forest*.8) * (1-rock*.7)
    rgb += (farm * (parcel*8 - edge*10))[..., None] * np.array([1.0, .85, .55], dtype=np.float32)
    # Cool atmospheric glaze on the distant, elevated mountain layers.
    mix((129, 157, 142), upland * np.clip(.09 + n0*.035, .04, .16))
    return Image.fromarray(np.uint8(np.clip(rgb, 0, 255)), 'RGB')
