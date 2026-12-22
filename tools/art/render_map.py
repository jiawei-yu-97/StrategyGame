#!/usr/bin/env python3
"""Render the L3-A battle map art from an editor .map file.

Steps:
1. build_battle_map.py renders the procedural terrain and the cell data into a temp folder.
   maps/ is not touched.
2. A flat colour tint per terrain class (险峰, 山地, 丘陵, 林地, 平原, 水域) is blended into
   that render. The AI sees the class of each cell, so it can paint each class as its own
   landform. Without the tint, the render shows relief and cover only.
3. The render is cut into the 20 tiles of stitch_map.py (4 columns x 5 rows, 720x540, step
   576x405). Each tile gets a hash of the cells it covers, the edit prompt and the tint.
4. Only tiles whose hash changed or that have no raw tile are repainted with gen.py
   (edit prompt, source tile as the only reference). A tile whose drift is more than 3 px
   is retried once.
5. stitch_map.py stitches the raw tiles, removes colour casts and grades toward the L3
   keyframe, then writes the map.

Cache: ArtAssets/L3A-dev/maptiles/<map stem>/ holds source.png (tinted render), src-RC.png,
map-tile-RC.png (raw AI tiles), and manifest.json (tile hashes, drift, asset ids).

Usage (run with the Python that has playwright, numpy and Pillow):
  /Users/jiaweiyu/Documents/Technical/.venv/bin/python3 tools/art/render_map.py <map.map> [--plan] [--force] [--out <file.webp>]
  --plan   list the tiles that would be repainted and stop (no image calls)
  --force  repaint every tile
  --out    write the map here; default maps/<stem>.webp (also copies <stem>.js there)
"""
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import stitch_map as sm  # noqa: E402  (tile geometry, drift check, stitch)

BUILD = ROOT / "tools" / "build_battle_map.py"
GEN = HERE / "gen.py"
PROMPT = HERE / "map-tile-prompt.txt"
CACHE = Path(os.path.expanduser("~/Documents/Personal/ArtAssets/L3A-dev/maptiles"))
KEYFRAME = Path(os.path.expanduser("~/Documents/Personal/ArtAssets/proposal-L3-painterly/keyframe.png"))
# Only the three relief classes get a tint. Water, plain and forest already show in the
# procedural render, so tinting them only adds cell-shaped patches.
TINT = {"险峰": (120, 128, 140), "山地": (110, 84, 56), "丘陵": (196, 160, 90)}
TINT_ALPHA = 0.18  # opacity at the centre of a class region
FEATHER = 1.0  # blur sigma of each class mask, in cell widths (no hard cell edges)
MARGIN = 2  # cells around a tile whose edits can change its tint (blur reach)
DRIFT_LIMIT = 3  # px, the same threshold stitch_map.py uses
RETRIES = 3  # extra attempts for a tile whose drift is over DRIFT_LIMIT
WORKERS = 4


def sha(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def build(map_path, tmp):
    subprocess.run([sys.executable, str(BUILD), str(map_path), str(tmp)], check=True)
    stem = Path(map_path).stem
    return tmp / f"{stem}.webp", tmp / f"{stem}.cells.json", tmp / f"{stem}.js"


def tint_source(procedural, cells, bounds, n, m, out):
    """Blend a feathered class tint into the procedural render.

    Each class is a 0/1 mask of pixels whose cell has that class. The mask is blurred by
    FEATHER cell widths, so a class boundary becomes a gradient instead of a cell edge.
    """
    from scipy import ndimage
    x0, y0, x1, y1 = bounds
    dx, dy = (x1 - x0) / n, (y1 - y0) / (m + 0.5)  # same cell geometry as editor.js make()
    img = np.asarray(Image.open(procedural).convert("RGB"), float)
    H, W = img.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W]
    I = np.floor((xx + 0.5) / dx).astype(int)
    J = np.floor((yy + 0.5) / dy - (I & 1) / 2).astype(int)
    inside = (I >= 0) & (I < n) & (J >= 0) & (J < m)
    cell = np.clip(J * n + I, 0, n * m - 1)
    weight = np.zeros((H, W))
    colour = np.zeros((H, W, 3))
    sigma = (FEATHER * dy, FEATHER * dx)
    for name, rgb in TINT.items():
        mask = np.array([c[6] == name for c in cells], float)[cell] * inside
        soft = ndimage.gaussian_filter(mask, sigma=sigma, mode="constant")
        weight += soft
        colour += soft[..., None] * np.array(rgb, float)
    tint = colour / np.maximum(weight, 1e-6)[..., None]
    a = (TINT_ALPHA * np.clip(weight, 0, 1))[..., None]
    mixed = img * (1 - a) + tint * a
    Image.fromarray(np.clip(mixed, 0, 255).astype("uint8")).save(out)


def tile_key(cells, n, m, dx, dy, r, c, style):
    """Hash of every cell that can change tile (r, c): its box plus MARGIN cells, and the style."""
    x0, y0 = c * sm.SX - MARGIN * dx, r * sm.SY - MARGIN * dy
    x1, y1 = c * sm.SX + sm.TW + MARGIN * dx, r * sm.SY + sm.TH + MARGIN * dy
    ks = []
    for k in range(n * m):
        i, j = k % n, k // n
        left, top = i * dx, (j + (i & 1) / 2) * dy
        if left < x1 and left + dx > x0 and top < y1 and top + dy > y0:
            ks.append(k)
    body = {"style": style, "tile": f"{r}{c}", "cells": [[k, *cells[k]] for k in ks]}
    return sha(json.dumps(body, ensure_ascii=False, sort_keys=True, separators=(",", ":")))


def paint(asset, prompt, src_png):
    cmd = [sys.executable, str(GEN), asset, prompt, "--ref", str(src_png), "--aspect", "4:3", "--res", "2K"]
    run = subprocess.run(cmd, capture_output=True, text=True)
    lines = run.stdout.strip().splitlines()
    out = Path(lines[-1]) if lines else None
    return out if out and out.exists() else None


def paint_tile(stem, rc, h, prompt, cache):
    """Paint one tile: up to RETRIES retries while its drift exceeds the limit.

    Keeps the attempt with the smallest drift as map-tile-RC.png. Returns the manifest entry.
    """
    src = cache / f"src-{rc}.png"
    src_img = Image.open(src).convert("RGB")
    best, calls = None, 0
    for attempt in range(RETRIES + 1):
        suffix = "" if attempt == 0 else f"-retry{attempt}"
        out = paint(f"map-{stem}-{rc}-{h[:8]}{suffix}", prompt, src)
        calls += 1
        if out is None:
            continue
        ai = Image.open(out).convert("RGB").resize((sm.TW, sm.TH), Image.LANCZOS)
        drift = sm.drift(src_img, ai)
        if best is None or drift < best["drift"]:
            best = {"hash": h, "asset": f"map-{stem}-{rc}-{h[:8]}{suffix}",
                    "drift": round(drift, 1), "shift_ok": drift <= DRIFT_LIMIT, "source_file": str(out)}
            shutil.copyfile(out, cache / f"map-tile-{rc}.png")
        if drift <= DRIFT_LIMIT:
            break
    if best is None:
        raise RuntimeError(f"tile {rc}: gen.py returned no image")
    best["image_calls"] = calls
    return best


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("map")
    ap.add_argument("--plan", action="store_true")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--out")
    ap.add_argument("--tiles", default="", help="comma list such as 12,03: repaint only these tiles (test use)")
    a = ap.parse_args()
    only = set(a.tiles.split(",")) - {""}

    map_path = Path(a.map).resolve()
    stem = map_path.stem
    if not all(c.isalnum() or c in "-_." for c in stem):
        raise ValueError("地图文件名请使用汉字、字母、数字、点、短横线或下划线")
    data = json.loads(map_path.read_text(encoding="utf-8"))
    bounds, n, m = data["bounds"], data["n"], data["m"]
    cache = CACHE / stem
    cache.mkdir(parents=True, exist_ok=True)
    prompt = PROMPT.read_text(encoding="utf-8").strip()
    style = sha(prompt + json.dumps(TINT, sort_keys=True) + f"{TINT_ALPHA}|{FEATHER}|{MARGIN}")

    with tempfile.TemporaryDirectory(dir=os.environ.get("TMPDIR")) as tmp:
        tmp = Path(tmp)
        procedural, cells_path, js_path = build(map_path, tmp)
        cells = json.load(open(cells_path, encoding="utf-8"))
        source = cache / "source.png"
        tint_source(procedural, cells, bounds, n, m, source)
        sm.cut(str(source), str(cache))

        W, H = Image.open(source).size
        dx, dy = (bounds[2] - bounds[0]) / n, (bounds[3] - bounds[1]) / (m + 0.5)
        manifest_path = cache / "manifest.json"
        manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {"tiles": {}}
        manifest.update({"map": stem, "prompt_sha": sha(prompt), "style": style, "tint_alpha": TINT_ALPHA})

        todo, keys = [], {}
        for r in range(sm.NR):
            for c in range(sm.NC):
                rc = f"{r}{c}"
                h = tile_key(cells, n, m, dx, dy, r, c, style)
                keys[rc] = h
                old = manifest["tiles"].get(rc)
                reason = None
                if a.force:
                    reason = "forced"
                elif not (cache / f"map-tile-{rc}.png").exists():
                    reason = "no raw tile"
                elif not old or old["hash"] != h:
                    reason = "hash changed" if old else "no manifest entry"
                if reason and (not only or rc in only):
                    todo.append((rc, reason))
        print(f"{stem}: {n}x{m} cells, {W}x{H} px, {len(todo)} of {sm.NR * sm.NC} tiles to repaint")
        for rc, reason in todo:
            print(f"  tile {rc}: {reason}")
        if only:
            print("  --tiles set: other tiles keep their old raw tiles, so the output mixes styles")
        if a.plan:
            return

        failed = []
        if todo:
            with ThreadPoolExecutor(max_workers=WORKERS) as pool:
                jobs = {pool.submit(paint_tile, stem, rc, keys[rc], prompt, cache): rc for rc, _ in todo}
                for fut in as_completed(jobs):
                    rc = jobs[fut]
                    try:
                        manifest["tiles"][rc] = fut.result()
                        print(f"  tile {rc}: drift {manifest['tiles'][rc]['drift']} px")
                    except RuntimeError as err:
                        failed.append(str(err))
                    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
        if failed:
            raise SystemExit("repaint failed: " + "; ".join(failed))
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")

        if a.out:
            out = Path(a.out).resolve()
        else:
            out = ROOT / "maps" / f"{stem}.webp"
            shutil.copyfile(js_path, ROOT / "maps" / f"{stem}.js")
        out.parent.mkdir(parents=True, exist_ok=True)
        sys.argv = ["stitch_map.py", str(source), str(cache), str(cache), str(out), str(KEYFRAME)]
        sm.main()


if __name__ == "__main__":
    main()
