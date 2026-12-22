#!/usr/bin/env python3
"""Paint the battle map from altitude and the per-cell geography class, with no image model.

Inputs: the editor map (<name>.map), the DEM inside qinshu.js (altitude and land cover per
pixel), rivers.js, and a texture library cut from the approved L3-A map.
Output: a 2448x2160 image in the pixel frame of maps/qinchuan-10km-v2.webp.

Usage:
  python3 tools/art/paint_terrain.py --build-library [--src maps/qinchuan-10km-v2.webp] [--map qinchuan-10km-v2.map]
  python3 tools/art/paint_terrain.py <map> [--out file.webp] [--seed N]

Steps (see tools/art/README.md, "Map workflow"):
1. Library: per class (平原 林地 丘陵 山地 险峰 水域), texture patches of 96 to 160 px cut from the
   approved map where the class is clear, with low-frequency light and the DEM shading divided out;
   plus a colour table per class and altitude and a slow regional tint.
2. Class field: the per-cell class, looked up through a smooth domain warp (about 0.4 cell) and
   blended with a soft feather (about 0.5 cell), so no cell edge is a straight line.
3. Texture: per class, patch synthesis on a jittered grid with feathered overlaps; the classes
   are composited with the soft weights.
4. Relief: hillshade from the DEM (light from the north-west), multiplied in.
5. Water: rivers.js strokes with darker banks, water-cover pixels, and water texture for water
   cells that have no river geometry.
6. Grade toward the L3 keyframe with stitch_map.grade.
Python needs numpy, scipy and Pillow; the class step runs tools/build_battle_map.py, which
needs Playwright (it picks the first Python that imports it).
"""
import argparse
import base64
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import time

import numpy as np
import scipy.ndimage as ndi
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from stitch_map import grade  # noqa: E402

W, H = 2448, 2160
DY_M = 111200 / 360
DX_M = DY_M * np.cos(np.radians(32))
CLASSES = ["平原", "林地", "丘陵", "山地", "险峰", "水域"]
KEY = ["plain", "forest", "hill", "mountain", "peak", "water"]
PLAIN, FOREST, HILL, MOUNTAIN, PEAK, WATER = range(6)
LIB = os.path.expanduser("~/Documents/Personal/ArtAssets/L3A-dev/terrain-library")
KEYFRAME = os.path.expanduser("~/Documents/Personal/ArtAssets/proposal-L3-painterly/keyframe.png")
BIN = 100  # altitude bin of the colour table, m
NBIN = 62
CHROMA_KEEP = 0.5
TEX_GAIN = [0.85, 0.8, 0.7, 0.6, 0.5, 0.8]  # contrast of the synthesized texture per class; the DEM shading adds the rest
CHROMA_LIGHT = np.array([1.4, 1.0, 0.65], np.float32)  # lit slopes warmer, shaded slopes cooler


# ---------------------------------------------------------------- helpers
def blur(a, s):
    """Gaussian blur of an H x W (x C) array; large sigmas run on a reduced copy."""
    a = np.asarray(a, np.float32)
    if s <= 3:
        return ndi.gaussian_filter(a, (s, s, 0)[:a.ndim], mode="nearest")
    f = int(min(16, max(2, s // 2.5)))
    h, w = a.shape[:2]
    ph, pw = -h % f, -w % f
    pad = [(0, ph), (0, pw)] + [(0, 0)] * (a.ndim - 2)
    b = np.pad(a, pad, mode="edge")
    sh = (b.shape[0] // f, f, b.shape[1] // f, f) + b.shape[2:]
    b = b.reshape(sh).mean(axis=(1, 3))
    b = ndi.gaussian_filter(b, (s / f, s / f, 0)[:a.ndim], mode="nearest")
    b = ndi.zoom(b, (f, f, 1)[:a.ndim], order=1)
    return b[:h, :w]


def smooth_noise(rng, sigma, shape=(H, W)):
    """Unit-variance smooth noise made on a reduced grid."""
    f = max(1, int(sigma // 3))
    sh = (shape[0] // f + 2, shape[1] // f + 2)
    n = ndi.gaussian_filter(rng.standard_normal(sh).astype(np.float32), sigma / f, mode="wrap")
    n = ndi.zoom(n, f, order=1)[:shape[0], :shape[1]]
    return n / (n.std() + 1e-6)


def python_with_playwright():
    for exe in [sys.executable, os.path.expanduser("~/Documents/Technical/.venv/bin/python3")]:
        if subprocess.run([exe, "-c", "import playwright"], capture_output=True).returncode == 0:
            return exe
    raise SystemExit("no Python with Playwright found (needed by tools/build_battle_map.py)")


# ---------------------------------------------------------------- inputs
def load_dem():
    text = open(os.path.join(ROOT, "qinshu.js"), encoding="utf-8").read()
    png = re.search(r'"png": "([^"]+)"', text).group(1)
    p = np.asarray(Image.open(io.BytesIO(base64.b64decode(png))).convert("RGBA"))
    assert p.shape[:2] == (H, W), p.shape
    return p[..., 0].astype(np.float32) * 256 + p[..., 1], p[..., 2]


def load_rivers():
    text = open(os.path.join(ROOT, "rivers.js"), encoding="utf-8").read()
    return json.loads(text[text.index("window.RIVERS=") + 14:].rstrip().rstrip(";"))


class Grid:
    """Cell geometry of the editor (hit() in editor.js) and the per-cell data of build_battle_map.py."""

    def __init__(self, map_path):
        d = json.load(open(map_path, encoding="utf-8"))
        self.x0, self.y0, x1, y1 = d["bounds"]
        self.n, self.m = d["n"], d["m"]
        self.dx, self.dy = (x1 - self.x0) / self.n, (y1 - self.y0) / (self.m + .5)
        py = python_with_playwright()
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run([py, os.path.join(ROOT, "tools/build_battle_map.py"), map_path, tmp],
                           check=True, capture_output=True)
            stem = os.path.splitext(os.path.basename(map_path))[0]
            cells = json.load(open(os.path.join(tmp, stem + ".cells.json"), encoding="utf-8"))
        self.cells = cells
        ground, water = [], []
        for z, land, cover, wat, access, edited, cls in cells:
            water.append(cls == "水域")
            if cls == "水域":  # the land under a water cell: same rule as build_battle_map.py
                cls = ("山地" if access == 1 else "险峰") if land >= 2 else "丘陵" if land == 1 else "林地" if cover == 0 else "平原"
            ground.append(CLASSES.index(cls))
        self.ground, self.is_water = np.array(ground, np.uint8), np.array(water)

    def cell_at(self, x, y):
        """Cell index of pixel coordinates (arrays), clamped into the grid."""
        i = np.clip(np.floor((x - self.x0) / self.dx), 0, self.n - 1).astype(np.int32)
        j = np.clip(np.floor((y - self.y0) / self.dy - (i & 1) / 2), 0, self.m - 1).astype(np.int32)
        return j * self.n + i


def river_mask(rivers, width1=3.4, width2=1.1):
    """Soft river strokes (0..1) and the same strokes thinner for counting river length per cell."""
    s = 2
    img = Image.new("L", (W * s, H * s), 0)
    d = ImageDraw.Draw(img)
    for tier, _name, pts in rivers:
        xy = [(pts[i] * s, pts[i + 1] * s) for i in range(0, len(pts), 2)]
        if len(xy) > 1:
            d.line(xy, fill=255, width=int(round((width1 if tier == 1 else width2) * s)), joint="curve")
    m = np.asarray(img.resize((W, H), Image.BOX), np.float32) / 255
    return ndi.gaussian_filter(m, 0.5)


# ---------------------------------------------------------------- relief
def shade_factor(h, ex=2.0, strength=0.55, elev=40.0):
    """Hillshade from the north-west, scaled so flat ground is 1."""
    h = ndi.gaussian_filter(h, 1.2)
    gy, gx = np.gradient(h, DY_M, DX_M)  # rows run south
    nx, ny = -gx * ex, gy * ex
    el = np.radians(elev)
    lx, ly, lz = -np.cos(el) * 0.7071, np.cos(el) * 0.7071, np.sin(el)
    hs = (nx * lx + ny * ly + lz) / np.sqrt(nx * nx + ny * ny + 1)
    return (np.clip(1 + strength * (hs / lz - 1), 0.52, 1.7) / 0.97).astype(np.float32)  # 0.95: mean of the Qin-Shu DEM


def slope_deg(h):
    gy, gx = np.gradient(ndi.gaussian_filter(h, 1.0), DY_M, DX_M)
    return np.degrees(np.arctan(np.hypot(gx, gy))).astype(np.float32)


# ---------------------------------------------------------------- library
def clear_boxes(mask, rng, count, sizes=(96, 160), thr=0.85, tries=60000):
    ii = np.pad(mask.astype(np.float64).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    out = []
    ys, xs = np.nonzero(mask[::8, ::8])
    if len(ys) == 0:
        return out
    for _ in range(tries):
        s = int(rng.integers(sizes[0], sizes[1] + 1))
        k = int(rng.integers(len(ys)))
        cy, cx = ys[k] * 8 + int(rng.integers(8)), xs[k] * 8 + int(rng.integers(8))
        y, x = cy - s // 2, cx - s // 2
        if y < 0 or x < 0 or y + s > H or x + s > W:
            continue
        frac = (ii[y + s, x + s] - ii[y, x + s] - ii[y + s, x] + ii[y, x]) / (s * s)
        if frac >= thr and all(abs(y - a) + abs(x - b) > 24 for a, b, _ in out):
            out.append((y, x, s))
            if len(out) >= count:
                break
    return out


def build_library(map_path, src, lib, seed, count=300):
    t0 = time.time()
    os.makedirs(lib, exist_ok=True)
    rng = np.random.default_rng(seed)
    art = np.asarray(Image.open(src).convert("RGB"), np.float32)
    h, _cover = load_dem()
    grid = Grid(map_path)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    ground = grid.ground[grid.cell_at(xx, yy)]
    cls = np.where(grid.is_water[grid.cell_at(xx, yy)], WATER, ground).astype(np.uint8)
    sh = shade_factor(h)
    lp = blur(art, 40)
    # texture = detail of the art, with its low-frequency light and the DEM shading removed
    tex = art / (lp + 1.0) / np.clip(sh / blur(sh, 40), 0.4, 2.5)[..., None]
    # the art shows light as warm and shade as cool, so the chroma of the patches carries the light direction of
    # the source; halve it, and the render puts warm and cool light back from the DEM (CHROMA_LIGHT)
    lum = tex.mean(-1, keepdims=True)
    tex = np.clip(lum + CHROMA_KEEP * (tex - lum), 0.35, 2.0)
    alt = blur(h, 8)
    slope = blur(slope_deg(h), 12)
    core = river_mask([r for r in load_rivers() if r[0] == 1], 3.0, 3.0) > 0.9
    core &= art[..., 2] > art[..., 0] + 10  # blue-ish river pixels of the approved art
    river_rgb = np.median(art[core], 0)
    print("river colour", river_rgb, core.sum(), "px")
    info = {"river_rgb": [round(float(v), 1) for v in river_rgb], "source": os.path.relpath(src, ROOT) if src.startswith(ROOT) else src, "seed": seed,
            "classes": {}, "bins": BIN}
    # colour by altitude over all land, used where a class has no pixels at that altitude (险峰 on low ground)
    landcore = ndi.binary_erosion(cls != WATER, iterations=4)
    lf = landcore.astype(np.float32)
    landcol = blur(art * lf[..., None], 40) / (blur(lf, 40)[..., None] + 1e-6)
    gidx = np.clip((alt[landcore] / BIN).astype(int), 0, NBIN - 1)
    gtab = np.full((NBIN, 3), np.nan)
    for b in range(NBIN):
        sel = gidx == b
        if sel.sum() >= 400:
            gtab[b] = landcol[landcore][sel].mean(0)
    for c, name in enumerate(CLASSES):
        mask = cls == c
        core = ndi.binary_erosion(mask, iterations=4)
        note = ""
        if c == PEAK:  # the highest, steepest 险峰: the sheer rock
            core &= (alt >= np.median(alt[core])) & (slope >= np.median(slope[core]))
        patches, thr = [], 0.85
        while thr >= 0.3:
            boxes = clear_boxes(core, rng, count, thr=thr)
            if len(boxes) >= min(count, 60) or thr < 0.4:
                break
            thr -= 0.1
        for y, x, s in boxes:
            p = tex[y:y + s, x:x + s]
            patches.append((p / p.mean((0, 1))).astype(np.float16))
        np.savez_compressed(os.path.join(lib, KEY[c] + ".npz"), **{f"p{i:03d}": p for i, p in enumerate(patches)})
        # colour by altitude: low-frequency colour of the clear pixels in each 100 m bin
        m = core if core.sum() > 20000 else mask
        mf = m.astype(np.float32)
        col = blur(art * mf[..., None], 40) / (blur(mf, 40)[..., None] + 1e-6)
        a = alt[m]
        lo, hi = np.percentile(a, 3), np.percentile(a, 97)
        idx = np.clip((a / BIN).astype(int), 0, NBIN - 1)
        cc = col[m]
        table = np.full((NBIN, 3), np.nan)
        for b in range(NBIN):
            sel = idx == b
            if sel.sum() >= 400:
                table[b] = cc[sel].mean(0)
        ok = ~np.isnan(table[:, 0])
        xs = np.arange(NBIN)
        if c == PEAK:  # below the observed range follow the general altitude colour, not the lowest 险峰 bin
            gok = ~np.isnan(gtab[:, 0])
            for ch in range(3):
                g = np.interp(xs, xs[gok], gtab[gok, ch])
                table[:, ch] = np.where(ok, table[:, ch], g)
            ok[:] = True
            lo = 0.0
        for ch in range(3):
            table[:, ch] = np.interp(xs, xs[ok], table[ok, ch])
            table[:, ch] = ndi.gaussian_filter1d(table[:, ch], 1.5, mode="nearest")
        info["classes"][name] = {"key": KEY[c], "patches": len(patches), "box_fraction": round(thr, 2),
                                 "pixels": int(mask.sum()), "alt_lo": float(lo), "alt_hi": float(hi),
                                 "mean_colour": [round(float(v), 1) for v in art[mask].mean(0)],
                                 "table": [[round(float(v), 1) for v in r] for r in table]}
        print(f"{name}: {len(patches)} patches (box fraction {thr:.2f}), {int(mask.sum())} px, altitude {lo:.0f} to {hi:.0f} m")
        contact(patches, os.path.join(lib, f"contact-{KEY[c]}.png"))
    # slow regional tint: how far the approved map departs from the class and altitude colour table
    pred = np.zeros_like(art)
    for c, name in enumerate(CLASSES):
        t = np.array(info["classes"][name]["table"], np.float32)
        a = np.clip(alt, info["classes"][name]["alt_lo"], info["classes"][name]["alt_hi"])
        pred = np.where((cls == c)[..., None], t[np.clip((a / BIN).astype(int), 0, NBIN - 1)], pred)
    ratio = lp / (pred + 1.0)
    core = ndi.binary_erosion(cls == cls, iterations=1) & (cls != WATER)
    mf = core.astype(np.float32)
    tint = blur(ratio * mf[..., None], 45) / (blur(mf, 45)[..., None] + 1e-6)
    tint = np.clip(tint, 0.6, 1.6)
    small = np.asarray(Image.fromarray(np.uint8(np.clip((tint - 0.4) * 160, 0, 255))).resize((W // 8, H // 8), Image.BILINEAR))
    np.save(os.path.join(lib, "tint.npy"), small)
    info["tint"] = {"scale": 8, "offset": 0.4, "unit": 160}
    json.dump(info, open(os.path.join(lib, "library.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"library written to {lib} in {time.time() - t0:.0f} s")


def contact(patches, path, cols=10, rows=4, cell=96):
    sheet = Image.new("RGB", (cols * cell, rows * cell), (40, 40, 40))
    for i, p in enumerate(patches[:cols * rows]):
        v = np.clip(p.astype(np.float32) * 128, 0, 255).astype(np.uint8)
        sheet.paste(Image.fromarray(v).resize((cell, cell), Image.LANCZOS), ((i % cols) * cell, (i // cols) * cell))
    sheet.save(path)


def load_library(lib):
    info = json.load(open(os.path.join(lib, "library.json"), encoding="utf-8"))
    patches = []
    for name in KEY:
        z = np.load(os.path.join(lib, name + ".npz"))
        patches.append([z[k].astype(np.float32) for k in sorted(z.files)])
    tint = np.load(os.path.join(lib, "tint.npy")).astype(np.float32) / info["tint"]["unit"] + info["tint"]["offset"]
    return info, patches, tint


# ---------------------------------------------------------------- render
def synthesize(patches, rng, bbox, step=60):
    """Patch-based texture: random library patches (rotated, flipped) on a jittered grid, feathered overlaps.
    Returns H x W x 3 around 1; overlaps are blended so the variance stays the same."""
    y0, y1, x0, x1 = bbox
    acc = np.zeros((H, W, 3), np.float32)
    wsq = np.zeros((H, W), np.float32)
    for gy in range(y0 - step, y1 + step, step):
        for gx in range(x0 - step, x1 + step, step):
            p = patches[int(rng.integers(len(patches)))]
            p = np.rot90(p, int(rng.integers(4)))
            if rng.integers(2):
                p = p[:, ::-1]
            s = p.shape[0]
            y = gy + int(rng.integers(-step // 3, step // 3 + 1)) - s // 2 + step // 2
            x = gx + int(rng.integers(-step // 3, step // 3 + 1)) - s // 2 + step // 2
            ya, yb, xa, xb = max(y, 0), min(y + s, H), max(x, 0), min(x + s, W)
            if ya >= yb or xa >= xb:
                continue
            win = np.hanning(s + 2)[1:-1].astype(np.float32)
            win = win[:, None] * win[None, :]
            sub = (slice(ya - y, yb - y), slice(xa - x, xb - x))
            w = win[sub]
            acc[ya:yb, xa:xb] += (p[sub] - 1.0) * w[..., None]
            wsq[ya:yb, xa:xb] += w * w
    return 1.0 + acc / np.sqrt(np.maximum(wsq, 1e-4))[..., None]


def render(map_path, out, seed, lib=LIB, keyframe=KEYFRAME, grade_k=0.2):
    t0 = time.time()
    info, patches, tint_small = load_library(lib)
    rng = np.random.default_rng(seed)
    h, cover = load_dem()
    grid = Grid(map_path)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    cell = np.sqrt(grid.dx * grid.dy)

    # river geometry decides which water cells need water texture of their own
    all_rivers = load_rivers()
    main = river_mask([r for r in all_rivers if r[0] == 1])
    creeks = river_mask([r for r in all_rivers if r[0] != 1])
    rivers = np.maximum(main, creeks)
    per_cell = np.bincount(grid.cell_at(xx, yy)[rivers > 0.3], minlength=grid.n * grid.m)
    class_of = np.where(grid.is_water & (per_cell < 12), WATER, grid.ground).astype(np.uint8)

    # 2. class field: domain warp (std 0.2 cell, peaks about 0.4 cell), then soft weights (feather about 0.5 cell)
    wx = (0.75 * smooth_noise(rng, 26) + 0.25 * smooth_noise(rng, 9)) * 0.2 * cell
    wy = (0.75 * smooth_noise(rng, 26) + 0.25 * smooth_noise(rng, 9)) * 0.2 * cell
    pix_class = class_of[grid.cell_at(xx + wx, yy + wy)][::2, ::2]
    wts = np.stack([blur((pix_class == c).astype(np.float32), 0.2 * cell / 2) for c in range(6)], -1)
    wts = ndi.zoom(wts, (2, 2, 1), order=1)[:H, :W]
    wts /= wts.sum(-1, keepdims=True) + 1e-6
    print(f"class field {time.time() - t0:.1f} s")

    # 4. relief from the DEM; ground classes flatten or rise where the DEM disagrees with the class
    slope = slope_deg(h)
    lack = np.clip(1 - blur(slope, 22) / 2.5, 0, 1)  # 1 where the DEM is flat over a wide area
    flat = blur(h, 50)
    ridged = sum(a * (1 - np.abs(smooth_noise(rng, s))) ** 2 for a, s in [(.6, 40), (.3, 17), (.1, 7)])
    h_eff = h + (flat - h) * np.clip(0.8 * wts[..., PLAIN] + 0.95 * wts[..., WATER], 0, 1)
    h_eff = h_eff + (wts[..., PEAK] * 1500 + wts[..., MOUNTAIN] * 500) * lack * (ridged - 0.5)
    sh = shade_factor(h_eff)
    print(f"relief {time.time() - t0:.1f} s")

    # 3. texture and colour per class, composited by the weights
    land = np.zeros((H, W, 3), np.float32)
    alt = blur(h_eff, 6)
    for c, name in enumerate(CLASSES):
        w = wts[..., c]
        if w.max() < 1e-3:
            continue
        ci = info["classes"][name]
        t = np.array(ci["table"], np.float32)
        a = np.clip(alt, ci["alt_lo"], ci["alt_hi"])
        col = t[np.clip((a / BIN).astype(int), 0, NBIN - 1)]
        if c == PEAK:  # sheer pale rock: paler and greyer, most where the DEM is flat under the class
            push = 0.03 + 0.5 * lack
            grey = col.mean(-1, keepdims=True)
            col = col + (grey - col) * (push * 1.2)[..., None] + (230 - col) * (push * 0.35)[..., None]
        ys, xs = np.nonzero(w > 1e-3)
        bbox = (ys.min(), ys.max(), xs.min(), xs.max())
        tex = synthesize(patches[c], rng, bbox)
        land += w[..., None] * col * (1 + TEX_GAIN[c] * (tex - 1))
    print(f"texture {time.time() - t0:.1f} s")

    # altitude grading beyond the class tables: high ground cooler and paler, the highest near pale stone
    hi = np.clip((alt - 2800) / 1800, 0, 1) ** 1.5
    pale = np.array([214, 210, 198], np.float32)
    land = land + (pale - land) * (0.45 * hi * (1 - wts[..., WATER]))[..., None]
    tint = ndi.zoom(tint_small, (8, 8, 1), order=1)[:H, :W]
    land *= tint

    # 5. water: rivers, water-cover pixels (lakes, big rivers) and water cells without river geometry
    wi = info["classes"]["水域"]
    wcol = np.array(info["river_rgb"], np.float32)
    cover_w = blur((cover == 80).astype(np.float32), 1.2)
    wm = np.clip(np.maximum(np.maximum(main * 0.8, creeks * 0.4), cover_w), 0, 1)
    ring = np.clip(blur(wm, 2.4) * 1.9 - wm * 1.0, 0, 1)  # bank just outside the water
    land *= (1 - 0.20 * ring)[..., None]
    land = land * (1 - wm[..., None]) + wcol * (0.9 + 0.1 * sh[..., None]) * wm[..., None]
    dry = 1 - 0.7 * np.clip(wm + wts[..., WATER], 0, 1)
    img = land * sh[..., None] ** (dry[..., None] * CHROMA_LIGHT)
    print(f"water {time.time() - t0:.1f} s")

    # 6. grade toward the L3 keyframe
    if grade_k and os.path.exists(keyframe):
        img = grade(img, keyframe, grade_k)
    grey = img.mean(-1, keepdims=True)
    img = grey + (img - grey) * 1.1  # the approved art is a little more saturated than the table colours
    img = img + rng.standard_normal((H, W, 1)).astype(np.float32) * 0.8  # dither against banding
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(out, quality=88, method=4)
    print(f"wrote {out} in {time.time() - t0:.1f} s")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("map", nargs="?")
    ap.add_argument("--out")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--build-library", action="store_true")
    ap.add_argument("--src", default=os.path.join(ROOT, "maps/qinchuan-10km-v2.webp"))
    ap.add_argument("--map-for-library", default=os.path.join(ROOT, "qinchuan-10km-v2.map"))
    ap.add_argument("--lib", default=LIB)
    ap.add_argument("--keyframe", default=KEYFRAME)
    ap.add_argument("--grade", type=float, default=0.2)
    a = ap.parse_args()
    if a.build_library:
        return build_library(a.map or a.map_for_library, a.src, a.lib, a.seed)
    if not a.map:
        ap.error("give a map file or --build-library")
    stem = os.path.splitext(os.path.basename(a.map))[0]
    out = a.out or os.path.join(ROOT, "maps", stem + ".webp")
    render(os.path.abspath(a.map), out, a.seed, a.lib, a.keyframe, a.grade)


if __name__ == "__main__":
    main()
