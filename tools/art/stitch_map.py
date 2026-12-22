#!/usr/bin/env python3
"""Stitch the 20 AI-repainted map tiles into one battle map without seams.

Tiles: 4 columns x 5 rows of 720x540 crops of maps/qinchuan-10km-v2.webp, step 576x405
(made by this script with --cut). Each tile was repainted with the edit prompt in
tools/art/map-tile-prompt.txt (log: tools/art/prompts.jsonl, assets map-tile-RC).

Steps:
1. Check geometry: phase correlation of 128 px patches between source and AI tile;
   any patch shifted by more than 3 px fails the tile.
2. Feather-blend the tiles (raised-cosine weights in the overlaps).
3. Remove per-tile colour casts: fit one global linear map from source colours to AI
   colours, take the residual, blur it (sigma 110 px, a few tiles wide) and subtract it.
   Regional colour that the source explains stays; tile-to-tile casts go.

Usage:
  python3 tools/art/stitch_map.py --cut <src.webp> <tiledir>
  python3 tools/art/stitch_map.py <src.webp> <tiledir> <rawdir> <out.webp> [style_keyframe.png]
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

TW, TH, SX, SY, NC, NR = 720, 540, 576, 405, 4, 5


def cut(src, d):
    im = Image.open(src).convert("RGB")
    os.makedirs(d, exist_ok=True)
    for r in range(NR):
        for c in range(NC):
            im.crop((c * SX, r * SY, c * SX + TW, r * SY + TH)).save(os.path.join(d, f"src-{r}{c}.png"))


def shift(p, q):
    p, q = p - p.mean(), q - q.mean()
    F = np.fft.fft2(p) * np.conj(np.fft.fft2(q))
    r = np.fft.ifft2(F / (np.abs(F) + 1e-6)).real
    y, x = np.unravel_index(r.argmax(), r.shape)
    h, w = r.shape
    return (y if y < h / 2 else y - h, x if x < w / 2 else x - w)


def drift(a, b):
    a = np.asarray(a.convert("L").filter(ImageFilter.GaussianBlur(2)), float)
    b = np.asarray(b.convert("L").filter(ImageFilter.GaussianBlur(2)), float)
    d = [shift(a[y:y + 128, x:x + 128], b[y:y + 128, x:x + 128])
         for y in range(0, TH - 128, 96) for x in range(0, TW - 128, 96)]
    return float(np.max(np.hypot(*np.array(d, float).T)))


def ramp(n, lo, hi):
    w = np.ones(n)
    if lo:
        w[:lo] = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, lo))
    if hi:
        w[-hi:] = 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, hi))
    return w


def grade(m, keyframe, k=0.5):
    """Move the colour mean and spread of m (H x W x 3, 0..255) a fraction k toward the L3 keyframe's map area."""
    ref = np.asarray(Image.open(keyframe).convert("RGB"), float)
    h, w = ref.shape[:2]
    ref = ref[int(h * .12):int(h * .82), int(w * .06):int(w * .66)].reshape(-1, 3)
    mu, sd, rmu, rsd = m.reshape(-1, 3).mean(0), m.reshape(-1, 3).std(0), ref.mean(0), ref.std(0)
    return (m - mu) / sd * (sd + k * (rsd - sd)) + (mu + k * (rmu - mu))


def main():
    if sys.argv[1] == "--cut":
        return cut(sys.argv[2], sys.argv[3])
    src_path, tiles, raw, out = sys.argv[1:5]
    src = np.asarray(Image.open(src_path).convert("RGB"), float)
    H, W = src.shape[:2]
    acc, wsum = np.zeros_like(src), np.zeros((H, W, 1))
    bad = []
    for r in range(NR):
        for c in range(NC):
            s = Image.open(os.path.join(tiles, f"src-{r}{c}.png")).convert("RGB")
            ai = Image.open(os.path.join(raw, f"map-tile-{r}{c}.png")).convert("RGB").resize((TW, TH), Image.LANCZOS)
            dmax = drift(s, ai)
            print(f"tile {r}{c} max patch shift {dmax:.1f}px")
            if dmax > 3:
                bad.append(f"{r}{c}")
                ai = s
            wy = ramp(TH, TH - SY if r else 0, TH - SY if r < NR - 1 else 0)
            wx = ramp(TW, TW - SX if c else 0, TW - SX if c < NC - 1 else 0)
            w = (wy[:, None] * wx[None, :])[..., None]
            y0, x0 = r * SY, c * SX
            acc[y0:y0 + TH, x0:x0 + TW] += np.asarray(ai, float) * w
            wsum[y0:y0 + TH, x0:x0 + TW] += w
    m = acc / np.maximum(wsum, 1e-6)
    X = np.concatenate([src.reshape(-1, 3), np.ones((H * W, 1))], 1)[::37]
    A, *_ = np.linalg.lstsq(X, m.reshape(-1, 3)[::37], rcond=None)
    pred = np.concatenate([src, np.ones((H, W, 1))], 2) @ A
    res = m - pred
    small = Image.fromarray(np.clip(res + 128, 0, 255).astype("uint8")).resize((W // 8, H // 8), Image.BILINEAR)
    low = np.asarray(small.filter(ImageFilter.GaussianBlur(110 / 8)).resize((W, H), Image.BILINEAR), float) - 128
    m = m - (low - low.reshape(-1, 3).mean(0))
    # 4. grade halfway toward the L3 keyframe's map colours (darker slate mountains, more contrast)
    if len(sys.argv) > 5:
        m = grade(m, sys.argv[5])
    Image.fromarray(np.clip(m, 0, 255).astype("uint8")).save(out, quality=86, method=6)
    print("wrote", out, "fallback tiles:", bad or "none")


if __name__ == "__main__":
    main()
