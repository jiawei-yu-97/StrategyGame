"""Build the critical-hit cut-in art: assets/field/crit/ and crit-art.js (repo root).

Source: the round 3 crit designs in ArtAssets (make.py, templates.json, raw renders). Three unit types:
  inf = pro-inf-3 (步), cav = pro-cav-3 (骑), arc = arc2-d (弓).

For each type this script:
  1. cuts the centre 21:9 band of the raw render (the same crop as make.py load_band), resizes it to 1600 px wide;
  2. turns the magenta faction cloth to neutral grey. Cloth grey = luma / (97th percentile of cloth luma), so the
     brightest cloth tone is white. Everything outside the cloth keeps its colour, so skin, horses and sky stay natural;
  3. writes the band as assets/field/crit/<type>.webp and the cloth weight as <type>-mask.png (LA: grey + alpha, 800 px).
     battle.js tints the band in CSS: a faction colour layer with mix-blend-mode multiply, masked by the cloth mask.
  4. writes crit.json (banner panel box per type, fractions of band width and height) and crit-art.js, which embeds
     the masks and panel boxes as data URLs. CSS mask-image needs CORS for file URLs, and file:// pages cannot fetch
     JSON, so the page reads these values from crit-art.js.

Run: python3 tools/art/crit_assets.py [--src <round3 folder>]
Default source: ~/Documents/Personal/ArtAssets/crit-designs/round3
"""
import argparse
import base64
import io
import json
import os
import sys

import numpy as np
from PIL import Image

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_SRC = os.path.expanduser("~/Documents/Personal/ArtAssets/crit-designs/round3")
OUT_DIR = os.path.join(REPO, "assets", "field", "crit")
JS_OUT = os.path.join(REPO, "crit-art.js")
TYPES = {"inf": "pro-inf-3", "cav": "pro-cav-3", "arc": "arc2-d"}  # unit kind k: 0 步, 1 骑, 2 弓
# Head repaint chosen by Charlie on 2026-12-24: middle-aged general, backlit at 50% (option B2 on
# ArtAssets/crit-designs/faces/backlit.html). Only the head differs from the raw; the cloth mask still comes from
# the raw render, so warm light on the new helmet is never taken for cloth. Pass --no-face for the original heads.
FACES = os.path.expanduser("~/Documents/Personal/ArtAssets/crit-designs/faces/img/{kind}-B2")
BASE_W = 1600
MASK_W = 800
WEBP_QUALITY = 82


def luma(arr):
    return arr[..., 0] * 0.299 + arr[..., 1] * 0.587 + arr[..., 2] * 0.114


def grey_cloth(band, weight):
    """Band with cloth turned to grey (returns float RGB 0 to 1)."""
    arr = np.asarray(band).astype(np.float64) / 255
    lum = luma(arr)
    cloth = weight > 0.9
    if cloth.sum() < 1000:
        raise SystemExit("too few cloth pixels; check the source render")
    peak = np.percentile(lum[cloth], 97)
    grey = np.clip(lum / peak, 0, 1)[..., None].repeat(3, -1)
    return arr * (1 - weight[..., None]) + grey * weight[..., None]


def encode_png_bytes(img):
    buf = io.BytesIO()
    img.save(buf, "PNG", optimize=True)
    return buf.getvalue()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=DEFAULT_SRC, help="round3 folder with make.py, templates.json and raw/")
    ap.add_argument("--no-face", action="store_true", help="use the raw heads instead of FACES")
    args = ap.parse_args()
    sys.path.insert(0, args.src)
    sys.dont_write_bytecode = True  # keep the ArtAssets folder free of __pycache__
    import make  # the round 3 renderer: SOURCES, load_band, band_weight

    templates = json.load(open(os.path.join(args.src, "templates.json")))
    os.makedirs(OUT_DIR, exist_ok=True)
    meta, js_entries = {}, {}
    for kind, key in TYPES.items():
        band, _, _ = make.load_band(make.SOURCES[key])
        arr = np.asarray(band).astype(np.float64) / 255
        weight = make.band_weight(arr)
        if not args.no_face:
            band, _, _ = make.load_band(FACES.format(kind=kind))  # load_band adds ".png"; an absolute path overrides RAW
        out = grey_cloth(band, weight)
        bw, bh = band.size
        base = Image.fromarray((out * 255 + 0.5).astype(np.uint8)).resize(
            (BASE_W, round(BASE_W * bh / bw)), Image.LANCZOS)
        base.save(os.path.join(OUT_DIR, f"{kind}.webp"), "WEBP", quality=WEBP_QUALITY, method=6)
        mask_h = round(MASK_W * bh / bw)
        mask_img = Image.fromarray((weight * 255 + 0.5).astype(np.uint8)).resize((MASK_W, mask_h), Image.LANCZOS)
        mask = Image.merge("LA", (Image.new("L", mask_img.size, 255), mask_img))
        mask.save(os.path.join(OUT_DIR, f"{kind}-mask.png"), optimize=True)
        panel = templates[key]["banner"]
        box = {k: panel[k] for k in ("cx", "cy", "w", "h")}
        meta[kind] = {"source": make.SOURCES[key], "key": key, "native": [bw, bh], "panel": box}
        js_entries[kind] = {"panel": box, "mask": "data:image/png;base64," + base64.b64encode(
            encode_png_bytes(mask)).decode("ascii")}
        print(kind, key, "band", base.size, "mask", mask.size, "panel", box, flush=True)
    with open(os.path.join(OUT_DIR, "crit.json"), "w", encoding="utf-8") as fh:
        json.dump(meta, fh, indent=1, ensure_ascii=False)
        fh.write("\n")
    with open(JS_OUT, "w", encoding="utf-8") as fh:
        fh.write("// Generated by tools/art/crit_assets.py. Do not edit by hand.\n")
        fh.write("// Cloth masks (alpha = cloth weight) and banner panel boxes as data URLs, so file:// pages work.\n")
        fh.write("window.CRIT_ART=" + json.dumps(js_entries, ensure_ascii=False) + ";\n")
    print("wrote", OUT_DIR, "and", JS_OUT)


if __name__ == "__main__":
    main()
