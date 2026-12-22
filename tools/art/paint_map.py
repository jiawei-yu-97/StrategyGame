#!/usr/bin/env python3
"""Repaint the battle map in the L3-A style (painterly realism) without moving any terrain.

Why not AI-repaint the whole map: asked to restyle a map tile, the image model either
redraws the geography (prompt with a style reference, edge correlation 0.32) or keeps
it only roughly (edit prompt, correlation 0.85) with a different colour cast per tile,
which would show seams and shift valley edges that the hex grid depends on.

So the AI paints one "teacher" tile (asset map-tile-test2-12 in tools/art/prompts.jsonl),
and this script learns its colours as a lookup table over features of the source map:
  brightness of the DEM hillshade, local light (sunlit or shadowed slope),
  open land versus vegetation (tan versus green in the source), and 险峰 weight from the
  game's terrain array.
The table is then applied to every pixel of the full map, so the geometry stays exact,
the whole map shares one palette, and no tile seams appear. A light Kuwahara filter adds
brush strokes and an AI canvas texture adds grain.

Usage:
  python3 tools/art/paint_map.py <src.webp> <out.webp> --teacher <ai_tile.png> --teacher-src <src_tile.png> [--texture tex.png]
"""
import argparse
import json
import os

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BINS = (24, 9, 5, 3)


def box(a, r):
    p = np.pad(a, ((r + 1, r), (r + 1, r)), mode="edge").cumsum(0).cumsum(1)
    k = 2 * r + 1
    return (p[k:, k:] - p[:-k, k:] - p[k:, :-k] + p[:-k, :-k]) / (k * k)


def kuwahara(rgb, r=2):
    """Painterly filter: each pixel takes the mean colour of its least-varied neighbouring window."""
    lum = rgb.mean(2)
    m, m2 = box(lum, r), box(lum * lum, r)
    var = m2 - m * m
    means = np.stack([box(rgb[..., c], r) for c in range(3)], 2)
    best, out = np.full(lum.shape, np.inf), rgb.copy()
    for dy, dx in [(-r, -r), (-r, r), (r, -r), (r, r)]:
        v = np.roll(var, (dy, dx), (0, 1))
        mm = np.roll(means, (dy, dx), (0, 1))
        pick = v < best
        best[pick] = v[pick]
        out[pick] = mm[pick]
    return out


def peak_weight(size):
    s = open(os.path.join(ROOT, "maps/qinchuan-10km-v2.js")).read()
    d = json.loads(s[s.index("{"):s.rindex("}") + 1])
    n, land = d["n"], d["land"]
    W, H = size
    u = np.arange(W) * 3968 / W + 16
    v = np.arange(H) * 3591 / H + 16
    col = np.clip(np.rint((u - 47) / 62).astype(int), 0, n - 1)
    row = np.clip(np.rint((v[:, None] - 43) / 54 - (col[None, :] & 1) / 2).astype(int), 0, d["m"] - 1)
    lut = np.array([t == "险峰" for t in land], float)
    w = lut[row * n + col[None, :]]
    return np.asarray(Image.fromarray((w * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(12)), float) / 255


def blur(x, r):
    return np.asarray(Image.fromarray(np.clip(x, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(r)), float)


def features(rgb, peak):
    lum = rgb.mean(2)
    local = lum - blur(lum, 16)
    tan = np.clip((rgb[..., 0] - rgb[..., 1] + 6) / 22, 0, 1)
    f = [np.clip(lum / 255, 0, 0.999), np.clip(local / 60 + 0.5, 0, 0.999), np.clip(tan, 0, 0.999), np.clip(peak, 0, 0.999)]
    idx = [np.floor(x * b).astype(int) for x, b in zip(f, BINS)]
    return np.ravel_multi_index(idx, BINS)


def learn(src_tile, ai_tile, peak_tile):
    s = np.asarray(src_tile, float)
    t = blur(np.asarray(ai_tile.resize(src_tile.size, Image.LANCZOS), float).mean(2), 0)  # noqa: keep shape
    t = np.asarray(ai_tile.resize(src_tile.size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2)), float)
    k = features(s, peak_tile).ravel()
    n = np.prod(BINS)
    cnt = np.bincount(k, minlength=n)
    lut = np.stack([np.bincount(k, t[..., c].ravel(), minlength=n) for c in range(3)], 1)
    known = cnt > 4
    lut[known] /= cnt[known, None]
    # fill empty bins from the nearest known bin along brightness, then globally
    grid = lut.reshape(*BINS, 3)
    kn = known.reshape(BINS)
    for _ in range(BINS[0]):
        for ax in range(4):
            for sh in (1, -1):
                g2, k2 = np.roll(grid, sh, ax), np.roll(kn, sh, ax)
                fill = ~kn & k2
                grid[fill] = g2[fill]
                kn = kn | fill
    grid[~kn] = t.reshape(-1, 3).mean(0)
    return grid.reshape(-1, 3)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("out")
    ap.add_argument("--teacher", required=True)
    ap.add_argument("--teacher-src", required=True)
    ap.add_argument("--teacher-xy", default="1152,405")
    ap.add_argument("--texture")
    ap.add_argument("--style", help="keyframe whose map colours the result is matched to")
    a = ap.parse_args()
    src = Image.open(a.src).convert("RGB")
    rgb = np.asarray(src, float)
    peak = peak_weight(src.size)
    tx, ty = map(int, a.teacher_xy.split(","))
    st = Image.open(a.teacher_src).convert("RGB")
    lut = learn(st, Image.open(a.teacher).convert("RGB"), peak[ty:ty + st.size[1], tx:tx + st.size[0]])
    col = lut[features(rgb, peak)]
    # keep the source's fine relief: add back its high-frequency light detail
    lum = rgb.mean(2)
    col = col + 0.55 * (lum - blur(lum, 2.5))[..., None]
    col = 0.6 * kuwahara(np.clip(col, 0, 255), 2) + 0.4 * col
    # grade: the lookup table averages colours and loses contrast. Match the per-channel mean
    # and spread in Lab-like opponent space to the L3 keyframe's map area (Reinhard transfer).
    if a.style:
        ref = np.asarray(Image.open(a.style).convert("RGB"), float)
        h, w = ref.shape[:2]
        ref = ref[int(h * .12):int(h * .82), int(w * .06):int(w * .66)]
        def opp(x):
            r, g, b = x[..., 0], x[..., 1], x[..., 2]
            return np.stack([(r + g + b) / 3, r - g, (r + g) / 2 - b], -1)
        def inv(o):
            l, a1, b1 = o[..., 0], o[..., 1], o[..., 2]
            # solve r+g+b=3l, r-g=a1, (r+g)/2-b=b1
            bb = l - 2 * b1 / 3
            rg = 3 * l - bb
            return np.stack([(rg + a1) / 2, (rg - a1) / 2, bb], -1)
        o, ro = opp(col), opp(ref)
        m, sd = o.reshape(-1, 3).mean(0), o.reshape(-1, 3).std(0)
        rm, rs = ro.reshape(-1, 3).mean(0), ro.reshape(-1, 3).std(0)
        o = (o - m) / sd * (rs * np.array([1.0, 0.9, 0.9])) + rm
        col = inv(o)
        # valley floor: the transfer pushes it orange; pull it to the keyframe's ochre-olive fields
        tanw = blur(np.clip((rgb[..., 0] - rgb[..., 1] + 6) / 22, 0, 1) * 255, 1.5)[..., None] / 255
        shade = col.mean(2, keepdims=True) / max(float(col.mean()), 1)
        field = np.array([184, 160, 102], float) * np.clip(shade, .6, 1.4)
        col = col * (1 - 0.6 * tanw) + field * 0.6 * tanw
        col = col * (1 - tanw * 0) + 0  # keep shape
        col[..., 2] += 6 * (1 - tanw[..., 0])  # slate tint on slopes
    if a.texture:
        tex = Image.open(a.texture).convert("L").resize((768, 768))
        t = np.asarray(tex, float) / 255
        t = np.tile(t - t.mean(), (src.size[1] // 768 + 1, src.size[0] // 768 + 1))[: src.size[1], : src.size[0]]
        col = col * (1 + 0.18 * t[..., None])
    Image.fromarray(np.clip(col, 0, 255).astype("uint8")).save(a.out, quality=86, method=6)
    print("wrote", a.out)


if __name__ == "__main__":
    main()
