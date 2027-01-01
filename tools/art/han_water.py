"""Detailed Han River surface for the 12-cell terrain study.

The reference is the projected modern river, not a reconstructed historical bank.
"""
import json
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image

from han_config import LEFT, TOP, N, S

ROOT = Path(__file__).resolve().parents[2]


def river():
    """Return signed shore distance in pixels (land positive), and path progress."""
    size = N * S
    lines = json.loads(subprocess.check_output(
        ['node', str(ROOT / 'tools/art/qin_river_lines.cjs'), str(LEFT), str(TOP), str(N), str(N)], cwd=ROOT))
    d = np.full((size, size), 1e4, dtype=np.float32)
    t = np.zeros_like(d)
    for line in lines:
        if line['name'] != '汉水':
            continue
        pts = np.asarray(line['points'], dtype=np.float32) * S
        if len(pts) < 2:
            continue
        # Remove sharp vertices from the low-resolution reference while preserving endpoints.
        for _ in range(2):
            pts[1:-1] = .2 * pts[:-2] + .6 * pts[1:-1] + .2 * pts[2:]
        lengths = np.linalg.norm(np.diff(pts, axis=0), axis=1)
        progress = np.r_[0, np.cumsum(lengths)]
        total = max(float(progress[-1]), 1.)
        for i, (a, b) in enumerate(zip(pts[:-1], pts[1:])):
            length = float(lengths[i])
            if length < .001:
                continue
            # Long segments are subdivided; radii vary smoothly along the path.
            steps = max(1, int(np.ceil(length / 8)))
            for j in range(steps + 1):
                f = j / steps
                p = a + (b-a)*f
                phase = (progress[i] + f*length) / S
                radius = 31 + 9*np.sin(phase*.73 + .4) + 5*np.sin(phase*1.63 + 1.2)
                radius = float(np.clip(radius, 20, 47))
                margin = int(radius + 340)
                x0, x1 = max(0, int(p[0]-margin)), min(size, int(p[0]+margin+1))
                y0, y1 = max(0, int(p[1]-margin)), min(size, int(p[1]+margin+1))
                if x0 >= x1 or y0 >= y1:
                    continue
                yy, xx = np.ogrid[y0:y1, x0:x1]
                distance = np.sqrt((xx-p[0])**2 + (yy-p[1])**2) - radius
                old = d[y0:y1, x0:x1]
                mask = distance < old
                old[mask] = distance[mask]
                t[y0:y1, x0:x1][mask] = (progress[i]+f*length)/total
    return d, t


def _noise(width, height, scale, seed):
    """Smooth deterministic irregular patches with no periodic repetition."""
    rng = np.random.default_rng(seed)
    small = rng.integers(0, 256, (max(2, height//scale+2), max(2, width//scale+2)), dtype=np.uint8)
    bicubic = getattr(Image, "Resampling", Image).BICUBIC
    return np.asarray(Image.fromarray(small).resize((width, height), bicubic), dtype=np.float32) / 255


def water(rgb, z, d, t):
    """Paint broken currents, shallow alluvium and irregular gravel banks."""
    h, w = d.shape
    broad = _noise(w, h, 105, 714)
    medium = _noise(w, h, 35, 715)
    fine = _noise(w, h, 9, 716)
    grit = _noise(w, h, 3, 717)
    # Noise distorts the water's edge and forms local tongues of sand, not an outline.
    edge = d + (broad-.5)*19 + (medium-.5)*10 + (fine-.5)*4
    sand_patch = np.clip((broad*.65 + medium*.35-.39)*3.2, 0, 1)
    sand_reach = 5 + sand_patch*22
    sand = np.clip((sand_reach-edge)/11, 0, 1) * np.clip((edge+10)/13, 0, 1)
    sand *= np.clip((sand_patch-.18)*1.3, 0, .86)
    # Pale point bars extend into the channel in only selected reaches.
    bars = np.clip((broad*.55 + medium*.45-.61)*4, 0, 1)
    bars *= np.clip((d+12)/8, 0, 1) * np.clip((edge+25)/16, 0, 1) * np.clip((-edge+3)/7, 0, 1)
    sand = np.maximum(sand, bars*.85)
    # Preserve at least the central 20 px of the original channel.
    sand[d < -10] = 0
    wet = ((edge < 0) & (bars < .32)) | (d < -10)
    shadow = np.clip((9-d)/15, 0, 1) * (d >= 0) * (1-sand) * (.12 + .12*medium)
    base = rgb.astype(np.float32)
    base *= 1-shadow[...,None]
    sandcol = np.empty_like(base)
    variation = (fine-.5)*23 + (grit-.5)*19
    sandcol[...,0] = 195 + variation
    sandcol[...,1] = 187 + variation
    sandcol[...,2] = 143 + variation*.8
    base = base*(1-sand[...,None]) + sandcol*sand[...,None]
    # Dark pebbles and smaller sunlit flecks distributed in alluvial deposits.
    stone = (grit > .7) & (fine > .54) & (sand > .2)
    base[stone] *= .72
    fleck = (grit < .24) & (sand > .32)
    base[fleck] += 15
    depth = np.clip(-edge / 30, 0, 1)
    current = (broad-.5)*15 + (medium-.5)*17 + (fine-.5)*6
    glint = np.clip((fine*.55 + grit*.45-.67)*5, 0, .65) * np.clip((medium-.27)*2,0,1)
    colors = np.empty_like(base)
    colors[...,0] = 69 - depth*25 + current + glint*55
    colors[...,1] = 139 - depth*26 + current + glint*54
    colors[...,2] = 128 - depth*20 + current*.8 + glint*43
    base[wet] = colors[wet]
    rgb[:] = np.clip(base, 0, 255).astype(np.uint8)
    z[wet] = 0
