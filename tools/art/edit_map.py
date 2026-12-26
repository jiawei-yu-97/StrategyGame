#!/usr/bin/env python3
"""Apply map-editor terrain edits to the painted L3-A battle map, locally and in the same style.

The approved painting of the unedited map is the base. Cells whose class (平原, 林地, 丘陵, 山地,
险峰, 水域) differs from the unedited map are grouped into windows. For each window the image model
gets the painted crop plus a colour-coded mask of the changed cells and repaints only the masked
area as the new class. The result is aligned to the crop (phase correlation on the unmasked part),
colour-matched to it, and blended back through a feathered mask, so every pixel outside the edited
cells stays the approved painting. Windows are cached by a hash of their content: re-running after
another edit only calls the model for windows that changed.

Usage:
  python3 tools/art/edit_map.py <map> [--out file.webp] [--plan] [--stem <painted map name>]
    --plan   list the windows and whether each is cached; no image calls
  The pristine painting is copied once to ArtAssets/L3A-dev/mapedits/<stem>/pristine.webp from
  maps/<stem>.webp (or pass --pristine <file> the first time).
"""
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.expanduser("~/Documents/Personal/ArtAssets/L3A-dev/mapedits")
PY = "/Users/jiaweiyu/Documents/Technical/.venv/bin/python3"  # has Playwright for build_battle_map.py
VERSION = "edit-v2"

# Mask colour and painting instruction per class.
CLASSES = {
    "险峰": ((255, 255, 255), "sheer peaks, seen straight from above like the rest of the map: tight clusters of steep, jagged ridges in muted grey stone with deep shadows, little vegetation, colours as muted as the surrounding mountains"),
    "山地": ((150, 90, 40), "high forested mountains with sharp ridges and deep valleys, like the mountains elsewhere in image 1"),
    "丘陵": ((255, 150, 0), "low rolling hills: many small rounded hills with soft shading in the same greens and ochres as the land around them, not pale and not glowing"),
    "平原": ((255, 255, 0), "a flat open farmland plain: a soft patchwork of ochre and pale green fields like the plains elsewhere in image 1, no hills, no ridges, no roads and no grid lines"),
    "林地": ((0, 200, 0), "flat land under dense forest, painted as soft clustered tree crowns"),
    "草地": ((80, 190, 80), "open grassland with low green grasses"),
    "戈壁": ((180, 150, 120), "flat stony gobi with sparse vegetation"),
    "水域": ((0, 120, 255), "a lake: calm open water in the muted blue-green of the rivers in image 1, with a natural irregular shoreline and slightly darker banks, crisp and not blurred"),
}
PROMPT = (
    "Image 1 is a tile of a painted strategy-game terrain map seen from directly above: painterly realism, "
    "muted jade greens and warm ochres, soft visible brush texture, light from the north-west. "
    "Image 2 is a mask of the same tile. Repaint only {where}: {legend}. Everything that is black in image 2 "
    "must stay exactly as in image 1. The new terrain gets the same level of brush detail and sharpness as image 1. "
    "Match image 1's painting style, scale, lighting and colour palette, and blend the repainted areas into the "
    "surrounding terrain so ridges, valleys and rivers continue naturally across the border. Do not paint the "
    "mask colours or the mask outline itself. Keep the same straight top-down view (no perspective, no 3D side views) and the same framing as image 1. No text, labels, borders or grid lines."
)
ASPECTS = {"4:3": 4 / 3, "1:1": 1.0, "3:4": 3 / 4}


def art_class(c):
    """Painted class from the cell fields [z, land, cover, water, access, edited, battle class].

    The battle class marks every closed cell 险峰 (closed 山地 included), so the art reads the land field.
    """
    if c[3]:
        return "水域"
    return {5: "戈壁", 4: "草地", 3: "险峰", 2: "山地", 1: "丘陵"}.get(c[1], "林地" if c[2] == 0 else "平原")


def build_cells(map_path, tmp, stem):
    """Per-cell class of the edited map and of the unedited map (<repo>/<stem>.map, else the same file without edits)."""
    data = json.load(open(map_path))
    orig = os.path.join(ROOT, stem + ".map")
    plain = json.load(open(orig)) if os.path.exists(orig) else dict(data, edits={})
    out = {}
    for tag, d in (("edited", data), ("plain", plain)):
        p = os.path.join(tmp, f"{tag}.map")
        json.dump(d, open(p, "w"), ensure_ascii=False)
        subprocess.run([PY, os.path.join(ROOT, "tools/build_battle_map.py"), p, os.path.join(tmp, tag)],
                       check=True, capture_output=True)
        out[tag] = [art_class(c) for c in json.load(open(os.path.join(tmp, tag, f"{tag}.cells.json")))]
    return data, out["edited"], out["plain"]


def cell_index(data, W, H):
    """Cell id per pixel (staggered columns, as editor.js hit())."""
    x0, y0, x1, y1 = data["bounds"]
    n, m = data["n"], data["m"]
    dx, dy = (x1 - x0) / n, (y1 - y0) / (m + 0.5)
    xs, ys = np.meshgrid(np.arange(W) + 0.5, np.arange(H) + 0.5)
    i = np.floor((xs - x0) / dx).astype(int)
    j = np.floor((ys - y0) / dy - (i & 1) / 2).astype(int)
    k = j * n + i
    k[(i < 0) | (i >= n) | (j < 0) | (j >= m)] = -1
    return k, dx, dy


def windows(changed_mask, dx):
    """Bounding boxes of connected groups of changed pixels, grown to an aspect the model supports."""
    from scipy import ndimage
    H, W = changed_mask.shape
    lab, num = ndimage.label(ndimage.binary_dilation(changed_mask, iterations=int(dx * 1.5)))
    boxes = []
    for sl in ndimage.find_objects(lab):
        y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
        pad = int(dx * 2.5)
        x0, y0, x1, y1 = max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), min(H, y1 + pad)
        w, h = max(x1 - x0, 384), max(y1 - y0, 288)
        name, r = min(ASPECTS.items(), key=lambda a: abs(np.log((w / h) / a[1])))
        if w / h < r:
            w = int(round(h * r))
        else:
            h = int(round(w / r))
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        x0 = int(min(max(0, cx - w // 2), W - w))
        y0 = int(min(max(0, cy - h // 2), H - h))
        boxes.append((x0, y0, x0 + w, y0 + h, name))
    return boxes


def align(crop, out, keep):
    """Shift the model output onto the crop using only the unchanged area, then match its colours."""
    from scipy import ndimage
    a = np.asarray(crop.convert("L"), float) * keep
    b = np.asarray(out.convert("L"), float) * keep
    F = np.fft.fft2(a - a.mean()) * np.conj(np.fft.fft2(b - b.mean()))
    r = np.fft.ifft2(F / (np.abs(F) + 1e-6)).real
    y, x = np.unravel_index(r.argmax(), r.shape)
    h, w = r.shape
    sy, sx = (y if y < h / 2 else y - h), (x if x < w / 2 else x - w)
    o = np.asarray(out, float)
    if abs(sy) + abs(sx) <= 40:
        o = ndimage.shift(o, (sy, sx, 0), mode="nearest")
    else:
        sy = sx = 0
    c = np.asarray(crop, float)
    # Low-frequency colour difference measured where nothing changed, spread into the edited area.
    k3 = keep[..., None]
    sig = 40
    num = ndimage.gaussian_filter((c - o) * k3, (sig, sig, 0))
    den = ndimage.gaussian_filter(np.repeat(k3, 3, 2), (sig, sig, 0))
    glob = ((c - o) * k3).sum((0, 1)) / max(k3.sum(), 1)
    corr = np.where(den > 0.05, num / np.maximum(den, 1e-6), glob)
    return np.clip(o + corr, 0, 255), (sy, sx)


def organic(m, dx, seed):
    """Warp a cell mask with smooth noise so its outline follows no cell edge."""
    from scipy import ndimage
    rng = np.random.default_rng(int(seed, 16))
    h, w = m.shape
    amp, sig = dx * 0.35, dx * 0.6
    wy = ndimage.gaussian_filter(rng.standard_normal((h, w)), sig)
    wx = ndimage.gaussian_filter(rng.standard_normal((h, w)), sig)
    wy, wx = wy / (wy.std() + 1e-9) * amp, wx / (wx.std() + 1e-9) * amp
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    f = ndimage.gaussian_filter(m.astype(float), dx * 0.25)
    return ndimage.map_coordinates(f, [yy + wy, xx + wx], order=1, mode="nearest") > 0.5


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("map")
    ap.add_argument("--out")
    ap.add_argument("--plan", action="store_true")
    ap.add_argument("--pristine")
    ap.add_argument("--stem", help="name of the painted map (default: the map file name)")
    a = ap.parse_args()
    stem = a.stem or os.path.splitext(os.path.basename(a.map))[0]
    cdir = os.path.join(CACHE, stem)
    os.makedirs(cdir, exist_ok=True)
    pristine = os.path.join(cdir, "pristine.webp")
    if not os.path.exists(pristine):
        shutil.copy(a.pristine or os.path.join(ROOT, "maps", stem + ".webp"), pristine)
    art = Image.open(pristine).convert("RGB")
    W, H = art.size

    with tempfile.TemporaryDirectory() as tmp:
        data, edited, plain = build_cells(a.map, tmp, stem)
    kidx, dx, dy = cell_index(data, W, H)
    changed_cells = {k for k, (e, p) in enumerate(zip(edited, plain)) if e != p and e in CLASSES}
    changed = np.isin(kidx, list(changed_cells)) if changed_cells else np.zeros((H, W), bool)
    print(f"{len(changed_cells)} cells changed class")
    result = np.asarray(art, float).copy()
    calls = 0
    for (x0, y0, x1, y1, aspect) in windows(changed, dx) if changed_cells else []:
        sub = kidx[y0:y1, x0:x1]
        cells_here = sorted({int(k) for k in np.unique(sub) if k in changed_cells})
        key = json.dumps([VERSION, PROMPT, [x0, y0, x1, y1], [(k, edited[k]) for k in cells_here]], ensure_ascii=False)
        h = hashlib.sha1(key.encode()).hexdigest()[:10]
        raw = os.path.join(cdir, f"win-{h}.png")
        classes = sorted({edited[k] for k in cells_here})
        print(f"window {x0},{y0}-{x1},{y1} {aspect} classes={','.join(classes)} {'cached' if os.path.exists(raw) else 'new'}")
        if a.plan:
            continue
        crop = art.crop((x0, y0, x1, y1))
        mask = np.zeros((y1 - y0, x1 - x0, 3), np.uint8)
        m = np.zeros(sub.shape, bool)
        for k in cells_here:
            mk = organic(sub == k, dx, h) if len(classes) > 1 else (sub == k)
            mask[mk] = CLASSES[edited[k]][0] if len(classes) > 1 else (255, 255, 255)
            m |= mk
        if len(classes) == 1:
            m = organic(m, dx, h)
            mask[:] = 0
            mask[m] = 255
        cp, mp = os.path.join(cdir, f"win-{h}-crop.png"), os.path.join(cdir, f"win-{h}-mask.png")
        crop.save(cp)
        Image.fromarray(mask).save(mp)
        if not os.path.exists(raw):
            if len(classes) == 1:
                where, legend = "the white area of image 2", "paint it as " + CLASSES[classes[0]][1]
            else:
                where = "the coloured areas of image 2, as the terrain named for each colour"
                legend = "; ".join(f"{n} {CLASSES[c][1]}" for c in classes for n in [{(255,255,255):'white',(150,90,40):'brown',(255,150,0):'orange',(255,255,0):'yellow',(0,200,0):'green',(0,120,255):'blue'}[CLASSES[c][0]]])
            p = subprocess.run([sys.executable, os.path.join(HERE, "gen.py"), f"map-edit-{stem}-{h}", PROMPT.format(where=where, legend=legend),
                                "--ref", cp, mp, "--aspect", aspect], capture_output=True, text=True)
            calls += 1
            path = p.stdout.strip().splitlines()[-1] if p.stdout.strip() else ""
            if not os.path.exists(path):
                print("FAILED", h, p.stderr[-300:])
                continue
            shutil.copy(path, raw)
        out = Image.open(raw).convert("RGB").resize(crop.size, Image.LANCZOS)
        keep = (~np.asarray(Image.fromarray(m.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(15)))).astype(bool).astype(float)
        fixed, sh = align(crop, out, keep)
        alpha = np.asarray(Image.fromarray(m.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(9))
                           .filter(ImageFilter.GaussianBlur(dx * 0.35)), float)[..., None] / 255
        print(f"  shift {sh}")
        result[y0:y1, x0:x1] = result[y0:y1, x0:x1] * (1 - alpha) + fixed * alpha
    if a.plan:
        return
    dest = a.out or os.path.join(ROOT, "maps", stem + ".webp")
    Image.fromarray(result.round().astype(np.uint8)).save(dest, quality=92)
    print(f"wrote {dest}; image calls {calls}")


if __name__ == "__main__":
    main()
