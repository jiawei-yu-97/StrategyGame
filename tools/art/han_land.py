"""Relief and land colour for the Han River orthographic sample."""
import numpy as np
from PIL import Image, ImageFilter

from han_config import LEFT, TOP, N, S
from qin_detail import detail


def _noise(shape, cell, seed):
    rng = np.random.default_rng(seed)
    h, w = shape
    small = rng.random((max(2, h // cell + 2), max(2, w // cell + 2)), dtype=np.float32)
    return np.asarray(Image.fromarray(small, mode='F').resize((w, h), Image.Resampling.BICUBIC), dtype=np.float32)


def _blur(a, radius):
    # Pillow's Gaussian filter does not support F; encode bounded fields in 16-bit-friendly 8-bit.
    lo, hi = float(a.min()), float(a.max())
    if hi <= lo:
        return a.copy()
    im = Image.fromarray(np.uint8(np.clip((a - lo) * (255 / (hi - lo)), 0, 255)))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(radius)), dtype=np.float32) * ((hi - lo) / 255) + lo


def land(d, t, edits=None, dem=None, offset_y=0):
    """Return RGB and height in image pixels; river water has height zero."""
    d = np.asarray(d, dtype=np.float32)
    t = np.asarray(t, dtype=np.float32)
    if (dem is None and d.shape != (N * S, N * S)) or t.shape != d.shape:
        raise ValueError('d and t must match the configured map dimensions')
    campaign = dem is not None
    dem = _blur((dem if campaign else detail(LEFT, TOP, N, N, S)).astype(np.float32), 2.2)
    # Only explicitly edited cells replace DEM; blend the edge to avoid cliffs.
    terrain_masks = {}
    if edits:
        yy, xx = np.indices(d.shape)
        cols = xx // S
        rows = np.floor((yy / S) - (cols % 2) * .5).astype(np.int16)
        targets = dem.copy()
        changed = np.zeros(d.shape, dtype=np.float32)
        for entry in edits:
            mask = (cols == entry['col']) & (rows == entry['row'])
            if 'height' in entry:
                targets[mask] = entry['height']
                changed[mask] = 1
            if 'terrain' in entry:
                terrain_masks.setdefault(entry['terrain'], np.zeros(d.shape, dtype=np.float32))[mask] = 1
        weight = _blur(changed, 5)
        replacement = _blur(targets, 5)
        dem = dem * (1 - weight) + replacement * weight
    # DEM establishes real ridges, while the designed river carves a continuous floor.
    banks = (d >= 0) & (d < 24)
    base = 400.0 if campaign else (float(np.median(dem[banks])) if banks.any() else float(np.percentile(dem, 15)))
    relief = np.maximum(dem - base + 70, 0)
    valley = np.clip(d / 185, 0, 1)
    valley = valley * valley * (3 - 2 * valley)
    def noise(cell, seed):
        if not campaign:
            return _noise(d.shape, cell, seed)
        yy = (np.arange(d.shape[0], dtype=np.float32)[:,None] + offset_y) / cell
        xx = np.arange(d.shape[1], dtype=np.float32)[None,:] / cell
        return .5 + .19*np.sin(xx*1.37+yy*.83+seed) + .15*np.cos(xx*.71-yy*1.23+seed*.7)
    macro = noise(120, 41) - .5
    medium = noise(33, 42) - .5
    fine = noise(7, 43) - .5
    # Gentle exaggeration retains a readable miniature and avoids vertical walls.
    z = (2 + np.sqrt(relief) * 2.1 + macro * 8 + medium * 3.5 + fine * 1.2) * valley
    z += np.clip(d, 0, 12) * .12
    z = np.where(d > 0, np.maximum(z, 0), 0).astype(np.float32)
    gy, gx = np.gradient(z)
    slope = np.hypot(gx, gy)
    # Directional illumination with broad-scale self-shadow and ambient occlusion.
    light = np.clip((.82 + .70 * gx + .90 * gy) / np.sqrt(1 + gx * gx + gy * gy), .28, 1.17)
    smooth = _blur(z, 10)
    ao = np.clip((smooth - z) * .024, 0, .24)
    shade = np.clip(.75 + .25 * light - .15 * ao, .72, 1.04)
    vegetation = np.clip(.55 + macro * .28 + medium * .16, .2, .8)
    rgb = np.empty((*d.shape, 3), dtype=np.float32)
    rgb[..., 0] = 76 + vegetation * 31
    rgb[..., 1] = 105 + vegetation * 42
    rgb[..., 2] = 74 + vegetation * 23
    # Exposed sunlit strata on steeper, higher ground.
    rock = np.clip((slope - .13) * 1.5, 0, .68) * np.clip(d / 80, 0, 1)
    strata = .5 + .5 * np.sin(z * .72 + medium * 4)
    rockcol = np.stack((150 + 26 * strata, 137 + 22 * strata, 107 + 20 * strata), axis=-1)
    rgb = rgb * (1 - rock[..., None]) + rockcol * rock[..., None]
    # Small, irregular warm fields occupy gentler river terraces.
    yy, xx = np.indices(d.shape, dtype=np.float32)
    fieldmask = np.clip((.16 - slope) * 5, 0, .62) * np.clip((d - 15) / 38, 0, 1) * np.clip((235 - d) / 110, 0, 1)
    fieldmask *= np.clip((noise(67, 48) - .35) * 3, 0, 1)
    parcels = ((np.floor((xx + yy * .17) / 31) + np.floor((yy - xx * .12) / 23)) % 4) / 3
    fieldcol = np.stack((144 + 22 * parcels, 146 + 14 * parcels, 91 + 10 * parcels), axis=-1)
    rgb = rgb * (1 - fieldmask[..., None]) + fieldcol * fieldmask[..., None]
    # Explicit editor terrain changes alter material, retaining the relief shading.
    palette = {1: (138, 151, 98), 2: (155, 144, 115), 3: (150, 142, 120),
               4: (65, 108, 70), 6: (174, 161, 119), 7: (127, 153, 93),
               8: (153, 146, 112)}
    for kind, mask in terrain_masks.items():
        if kind in palette:
            weight = _blur(mask, 5)[..., None] * .7
            rgb = rgb * (1 - weight) + np.array(palette[kind], dtype=np.float32) * weight
    # Thin gravel margin at the river edge.
    bank = np.clip((8 - d) / 8, 0, 1) * (d > 0) * .36
    rgb = rgb * (1 - bank[..., None]) + np.array([181, 170, 129], dtype=np.float32) * bank[..., None]
    # Cool skylight fills the shaded slopes; direct sunlight warms exposed ridges.
    sun = np.clip((light - .45) / .65, 0, 1)
    cool = np.array([62, 105, 101], dtype=np.float32)
    fill = (.22 * (1 - sun))[..., None]
    rgb = rgb * (1 - fill) + cool * fill
    rgb *= shade[..., None]
    rgb += sun[..., None] * np.array([10, 6, 0], dtype=np.float32)
    return np.clip(rgb, 0, 255).astype(np.uint8), z
