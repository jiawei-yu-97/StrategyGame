#!/usr/bin/env python3
"""Render the battle map art from the editor map: real altitude, the land type of each cell, and the
regional style of each area (tools/art/regions.json). Chosen by Charlie on 2026-12-23 after the
regional proposals (tools/art/region_terrain.py).

1. Base: the land type per pixel comes from the cells (warped and feathered, so no cell edges show).
   Relief per type: 平原 and 水域 flatten the DEM, 林地 smooths it, 丘陵 adds small mounds, 山地 adds
   branching ridges; 险峰 (山地 that cannot be entered) is painted as 山地. Rivers from rivers.js.
   Colour and texture cues per type (fields, tree crowns, snow) as in region_terrain.py.
2. The base is cut into the 20 tiles of stitch_map.py. Each tile is repainted by one edit call with
   only its base tile as reference; the prompt names the tile's region (largest share, plus the second
   region when it covers at least 25%) with that region's description of each land type.
3. Tiles are checked for drift (stitch_map.py, 3 px), retried up to 2 times, and stitched.
Cache: a raw tile is reused when its base tile and prompt are unchanged (hash), so after an editor
change only the tiles whose cells changed are repainted.

Usage: python3 tools/art/render_regions.py <map> [--out file.webp] [--plan]
"""
import argparse, hashlib, json, os, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import edit_map  # noqa: E402  (art_class, cell_index, build_battle_map runner)
import paint_terrain as pt  # noqa: E402  (load_dem, load_rivers, river_mask)
import region_terrain as rt  # noqa: E402  (COL, WHERE, ORDER, ZH, noise, fbm_ridged)
import stitch_map as sm  # noqa: E402

W, H = 2448, 2160
rt.W, rt.H = W, H  # region_terrain noise helpers use these globals
CACHE = os.path.expanduser("~/Documents/Personal/ArtAssets/L3A-dev/region-tiles")
VERSION = "regions-v3"
# Base colours: hills light ochre, mountains olive-brown, far apart so the model keeps them apart.
WHERE = dict(rt.WHERE, hills="the light ochre bumpy area", mountains="the olive-brown ridged area",
             peaks="the grey rugged area with pale rock crests")
COL = dict(rt.COL, hills=(192, 168, 108), mountains=(92, 88, 60), peaks=(128, 125, 118))
PROMPT = (
    "Image 1 is a rough top-down terrain render, one tile of a larger strategy game map. Repaint it as a finished "
    "painted map tile: painterly realism with soft visible brush texture, muted jade greens and warm ochres, light from "
    "the north-west, seen straight from above like a satellite view, no perspective, no horizon, no sky. Keep every "
    "zone, ridge, valley, river and lake exactly where it is in image 1, with the same framing, so the tile joins its "
    "neighbours. Water appears only where image 1 is blue: add no lake, pond, river or stream anywhere else, and keep "
    "every blue river and lake with its width and shoreline. Every river keeps the width it has in image 1, wide "
    "blue reaches stay wide open water, and no pale gravel beds or sandbars are added beside a river. {region} The zones of image 1, by their colour in the render: {legend}. Keep the five terrain types "
    "clearly different: plains flat with no shadows, forest a continuous canopy of individual tree crowns, hills many "
    "small low rounded mounds in light ochre and tan with short soft shadows and no ridges, mountains dark forested "
    "massifs with long continuous ridges and deep valleys, bare rock and snow only on the highest crests. A viewer must "
    "tell plains, hills and mountains apart at a glance. Borders between zones blend "
    "naturally. No text, labels, numbers, legend, frame, paper edge, buildings, roads, armies or interface."
)


def robust_drift(a, b):
    """Share of textured 128 px patches that moved more than 3 px (flat patches give noisy shifts)."""
    from PIL import ImageFilter
    A = np.asarray(a.convert("L").filter(ImageFilter.GaussianBlur(2)), float)
    B = np.asarray(b.convert("L").filter(ImageFilter.GaussianBlur(2)), float)
    moved = []
    for y in range(0, sm.TH - 128, 96):
        for x in range(0, sm.TW - 128, 96):
            p = A[y:y + 128, x:x + 128]
            if p.std() >= 6:
                moved.append(np.hypot(*sm.shift(p, B[y:y + 128, x:x + 128])) > 3)
    return float(np.mean(moved)) if moved else 0.0


def added_water(a, b):
    """Largest blob (px) of water in the painted tile b where the base tile a has none: the model must not invent lakes."""
    def wet(im):
        x = np.asarray(im, float)
        return (x[..., 2] - x[..., 0]) > 25
    extra = wet(b) & ~ndimage.binary_dilation(wet(a), iterations=8)
    extra = ndimage.binary_opening(extra, iterations=2)
    lab, n = ndimage.label(extra)
    return int(np.bincount(lab.ravel())[1:].max()) if n else 0


def tile_ok(a, b):
    return robust_drift(a, b) <= 0.25 and added_water(a, b) <= 1500


def lonlat(x, y):
    return 103 + x / 360, 35 - y / 360


def region_map(cfg):
    """Region id per pixel from the ordered lon/lat boxes in regions.json ("assign"); first match wins."""
    ys, xs = np.mgrid[0:H, 0:W]
    lon, lat = lonlat(xs + 0.5, ys + 0.5)
    ids = [r["id"] for r in cfg["regions"]]
    out = np.full((H, W), ids.index(cfg["assign"]["default"]), np.int16)
    done = np.zeros((H, W), bool)
    for rule in cfg["assign"]["rules"]:
        m = np.zeros((H, W), bool)
        for lo0, la0, lo1, la1 in rule["boxes"]:
            m |= (lon >= lo0) & (lon < lo1) & (lat >= la0) & (lat < la1)
        m &= ~done
        out[m] = ids.index(rule["region"])
        done |= m
    # Soften region borders a little so tiles that straddle two regions are described by both.
    return out, ids


def base_render(map_path, seed=11):
    rng = np.random.default_rng(seed)
    with tempfile.TemporaryDirectory() as tmp:
        data = json.load(open(map_path))
        p = os.path.join(tmp, "m.map")
        json.dump(data, open(p, "w"), ensure_ascii=False)
        subprocess.run([edit_map.PY, os.path.join(ROOT, "tools/build_battle_map.py"), p, os.path.join(tmp, "o")],
                       check=True, capture_output=True)
        # 险峰 is 山地 that cannot be entered (Charlie, 2026-12-25); the grid outline shows what can be entered, so the
        # art paints both as mountains.
        cells = [{"险峰": "山地"}.get(edit_map.art_class(c), edit_map.art_class(c))
                 for c in json.load(open(os.path.join(tmp, "o", "m.cells.json")))]
    kidx, dx, dy = edit_map.cell_index(data, W, H)
    # Warp the cell lookup so class borders are organic.
    amp = dx * 0.3
    wy = rt.noise(rng, dx * 0.7, (H, W)) * amp
    wx = rt.noise(rng, dx * 0.7, (H, W)) * amp
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    kw = ndimage.map_coordinates(kidx.astype(float), [np.clip(yy + wy, 0, H - 1), np.clip(xx + wx, 0, W - 1)], order=0)
    kw = kw.astype(int)
    cls_of_cell = np.array([rt.ORDER.index({"水域": "water", "平原": "plain", "林地": "forest", "丘陵": "hills",
                                             "山地": "mountains", "险峰": "peaks"}[c]) for c in cells])
    cls = np.where(kw >= 0, cls_of_cell[np.clip(kw, 0, len(cells) - 1)], 1)
    # A water cell crossed by a mapped river is a river reach, not a lake: paint plain land with a wider
    # river stroke there; water cells without river lines stay lakes.
    riv = pt.river_mask(pt.load_rivers())
    lab = np.where(kidx >= 0, kidx, 0)
    has_river = ndimage.maximum(riv > 0.3, lab, index=np.arange(len(cells))) if len(cells) else []
    reach = np.array([c == "水域" and bool(has_river[k]) for k, c in enumerate(cells)])
    in_reach = (kw >= 0) & reach[np.clip(kw, 0, len(cells) - 1)]
    cls = np.where(in_reach & (cls == 0), 1, cls)
    riv = np.maximum(riv, ndimage.gaussian_filter((ndimage.binary_dilation(riv > 0.3, iterations=int(dx * 0.25)) & in_reach).astype(float), 1.5))
    wgt = np.stack([ndimage.gaussian_filter((cls == i).astype(float), dx * 0.18) for i in range(6)])
    dem, _ = pt.load_dem()
    dem = dem.astype(float)
    rel = lambda s: ndimage.gaussian_filter(dem, s)  # noqa: E731
    flat = rel(30)
    # Relief per class is set by the class, not by the local DEM, so the same class reads the same everywhere:
    # real detail (dem minus its 30 px trend) is normalised and only shapes the ridge direction of mountains.
    detail = dem - flat
    detail = detail / (np.percentile(np.abs(detail), 90) + 1e-6)
    hgt = np.stack([
        flat - 15,
        flat + 3 * rt.noise(rng, 20, (H, W)),
        flat + 8 * rt.noise(rng, 2, (H, W)),
        flat + 220 * np.maximum(rt.noise(rng, 4, (H, W)), -0.2) + 15 * np.clip(detail, -1, 1),
        flat + 550 * np.clip(detail, -2, 2) + 800 * rt.fbm_ridged(rng, 22, 5, 2.0),
        flat + 1000 * np.clip(detail, -2.5, 2.5) + 900 * rt.fbm_ridged(rng, 20, 5, 2.5) ** 1.3,
    ])
    h = (wgt * hgt).sum(0) / wgt.sum(0)
    gy, gx = np.gradient(h / 290.0)
    shade = np.clip(0.82 + (-gx - gy) / np.sqrt(2) / np.sqrt(1 + gx ** 2 + gy ** 2) * 0.9, 0.2, 1.3)
    col = sum(wgt[i][..., None] * np.array(COL[c], float) for i, c in enumerate(rt.ORDER)) / wgt.sum(0)[..., None]
    crest = wgt[5] * np.clip((h - flat - 900) / 700, 0, 0.85)
    col = col * (1 - crest[..., None]) + np.array((178, 172, 160), float) * crest[..., None]
    gy2, gx2 = np.mgrid[0:H, 0:W]
    cell = ((gy2 + 6 * rt.noise(rng, 15, (H, W))) // 14).astype(int) * 997 + ((gx2 + 6 * rt.noise(rng, 15, (H, W))) // 19).astype(int)
    fields = (np.random.default_rng(seed + 1).random(cell.max() + 1)[cell] - 0.5) * 30
    col += (wgt[1] * fields)[..., None]
    crowns = ndimage.gaussian_filter(rng.random((H, W)), 1.0)
    col *= (1 - 0.35 * wgt[2] * (crowns > 0.52))[..., None]
    snow = np.clip((h - 3900) / 400, 0, 1) * wgt[5]
    col = col * (1 - snow[..., None]) + 245 * snow[..., None]
    img = np.clip(col * shade[..., None], 0, 255)
    img = img * (1 - riv[..., None]) + np.array(rt.COL["water"], float) * 1.1 * riv[..., None]
    # Lakes: the water cells smoothed and cut with smooth noise, so shores are organic and neighbouring cells merge.
    near = ndimage.gaussian_filter((cls == 0).astype(float), dx * 0.3)
    lake = (near + 0.22 * rt.noise(rng, dx * 0.25, (H, W)) > 0.5) & (near > 0.25)
    lake = ndimage.gaussian_filter(lake.astype(float), 1.2)
    wet = np.clip(np.maximum(riv, lake), 0, 1)
    return Image.fromarray(img.astype(np.uint8)), wet


def paint_water(img, wet, seed=5):
    """Draw every water cell and mapped river on the finished painting, so water always sits exactly where the
    battle data has it (the model drops or invents water). Muted river colour, darker in deep water, a lighter
    shallow rim, a damp darker bank just outside, soft low-frequency ripples; feathered so it sits in the paint."""
    rng = np.random.default_rng(seed)
    x = np.asarray(img.convert("RGB"), float)
    core = wet > 0.5
    # Water the model painted where the data has none (a lake on hill cells) is filled from the land around it.
    blue = (x[..., 2] - x[..., 0]) > 15
    extra = blue & ~ndimage.binary_dilation(core, iterations=4)
    lab, n = ndimage.label(extra)
    big = np.bincount(lab.ravel()) >= 40
    big[0] = False
    extra = ndimage.binary_dilation(big[lab], iterations=4) & ~core
    if extra.any():
        keep = (~(extra | ndimage.binary_dilation(blue, iterations=2))).astype(float)
        fill = np.stack([ndimage.gaussian_filter(x[..., k] * keep, 14) for k in range(3)], -1)
        fill /= (ndimage.gaussian_filter(keep, 14)[..., None] + 1e-6)
        grain = ndimage.gaussian_filter(rng.standard_normal(wet.shape), 1.5)[..., None] * 6
        m = ndimage.gaussian_filter(extra.astype(float), 3)[..., None]
        x = x * (1 - m) + (fill + grain) * m
    depth = np.clip(ndimage.distance_transform_edt(core) / 10.0, 0, 1)
    ripple = ndimage.gaussian_filter(rng.standard_normal(wet.shape), 6)
    ripple = ripple / (ripple.std() + 1e-9)
    shallow, deep = np.array((104, 136, 128), float), np.array((62, 98, 104), float)
    water = shallow * (1 - depth[..., None]) + deep * depth[..., None]
    water = water + (ripple * 4)[..., None]
    # Keep a little of the painted light and shade under the water so it is not a flat cut-out.
    lum = x.mean(2, keepdims=True)
    water = water * (0.85 + 0.15 * lum / (ndimage.gaussian_filter(lum[..., 0], 20)[..., None] + 1e-6))
    a = np.clip(ndimage.gaussian_filter(wet, 0.8), 0, 1)[..., None]
    bank = np.clip(ndimage.gaussian_filter(ndimage.binary_dilation(core, iterations=2).astype(float), 1.2) - a[..., 0], 0, 1)
    x = x * (1 - 0.22 * bank[..., None])
    x = x * (1 - a) + water * a
    return Image.fromarray(np.clip(x, 0, 255).astype(np.uint8))


def tile_prompt(reg, ids, cfg, r, c):
    sub = reg[r * sm.SY:r * sm.SY + sm.TH, c * sm.SX:c * sm.SX + sm.TW]
    cnt = np.bincount(sub.ravel(), minlength=len(ids)) / sub.size
    order = np.argsort(-cnt)
    regions = {x["id"]: x for x in cfg["regions"]}
    main = regions[ids[order[0]]]
    text = f"Region: {main['en']}. {main['summary']}"
    legend_src = dict(main["classes"])
    # Mountains must read as ridges, not as a forest: the regional text names their trees, so say what dominates.
    legend_src["mountains"] = ("steep ridged massifs where sharp ridge lines and deep V-shaped valleys with strong light and "
                               "shadow dominate; trees only as fine texture on the slopes, never a canopy of tree crowns. "
                               + legend_src["mountains"])
    if cnt[order[1]] >= 0.25:
        sec = regions[ids[order[1]]]
        ys, xs = np.nonzero(sub == order[1])
        side = ("north" if ys.mean() < sm.TH / 2 else "south") if abs(ys.mean() - sm.TH / 2) > abs(xs.mean() - sm.TW / 2) else ("west" if xs.mean() < sm.TW / 2 else "east")
        text += f" Toward the {side} the tile passes into {sec['en']}: {sec['summary']}"
    legend = "; ".join(f"{WHERE[k]} is {rt.ZH[k]}: {legend_src[k]}" for k in rt.ORDER if k != "peaks")
    return PROMPT.format(region=text, legend=legend), main["id"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("map")
    ap.add_argument("--out")
    ap.add_argument("--plan", action="store_true")
    ap.add_argument("--tiles", help="comma list of tiles (RC) to paint, for a test; others are skipped")
    ap.add_argument("--water-only", nargs=2, metavar=("IN", "OUT"), help="draw the water on a finished painting and stop")
    ap.add_argument("--base-only", help="write the base render to this file and stop (no image calls)")
    a = ap.parse_args()
    stem = os.path.splitext(os.path.basename(a.map))[0]
    cfg = json.load(open(os.path.join(HERE, "regions.json")))
    cdir = os.path.join(CACHE, stem)
    tiles, raw = os.path.join(cdir, "src"), os.path.join(cdir, "raw")
    os.makedirs(raw, exist_ok=True)
    base, wet = base_render(a.map)
    if a.water_only:
        paint_water(Image.open(a.water_only[0]), wet).save(a.water_only[1], quality=92)
        return
    if a.base_only:
        base.save(a.base_only)
        return
    bp = os.path.join(cdir, "base.png")
    base.save(bp)
    sm.cut(bp, tiles)
    reg, ids = region_map(cfg)
    jobs = []
    for r in range(sm.NR):
        for c in range(sm.NC):
            prompt, rid = tile_prompt(reg, ids, cfg, r, c)
            src = os.path.join(tiles, f"src-{r}{c}.png")
            h = hashlib.sha1((VERSION + prompt).encode() + open(src, "rb").read()).hexdigest()[:10]
            hit = os.path.join(cdir, f"tile-{r}{c}-{h}.png")
            jobs.append((r, c, prompt, rid, src, hit))
            print(f"tile {r}{c} {rid} {'cached' if os.path.exists(hit) else 'new'}")
    if a.plan:
        return

    def run(job):
        r, c, prompt, rid, src, hit = job
        if os.path.exists(hit) and not tile_ok(Image.open(src).convert("RGB"),
                                                Image.open(hit).convert("RGB").resize((sm.TW, sm.TH), Image.LANCZOS)):
            os.replace(hit, hit.replace(".png", "-drift.png"))
        if not os.path.exists(hit):
            best = None
            for k in range(4):
                p = subprocess.run([sys.executable, os.path.join(HERE, "gen.py"), f"map-rtile-{stem}-{r}{c}", prompt,
                                    "--ref", src, "--aspect", "4:3"], capture_output=True, text=True)
                path = p.stdout.strip().splitlines()[-1] if p.stdout.strip() else ""
                if not os.path.exists(path):
                    continue
                ai = Image.open(path).convert("RGB").resize((sm.TW, sm.TH), Image.LANCZOS)
                s0 = Image.open(src).convert("RGB")
                d = robust_drift(s0, ai) + (1.0 if added_water(s0, ai) > 1500 else 0.0)
                if best is None or d < best[0]:
                    best = (d, path)
                if d <= 0.25:
                    break
            if best is None:
                return r, c, None
            shutil.copy(best[1], hit)
        shutil.copy(hit, os.path.join(raw, f"map-tile-{r}{c}.png"))
        return r, c, hit

    if a.tiles:
        jobs = [j for j in jobs if f"{j[0]}{j[1]}" in a.tiles.split(",")]
        with ThreadPoolExecutor(8) as ex:
            for r, c, p in ex.map(run, jobs):
                print("tile", f"{r}{c}", p)
        return
    with ThreadPoolExecutor(8) as ex:
        res = list(ex.map(run, jobs))
    missing = [f"{r}{c}" for r, c, p in res if p is None]
    if missing:
        print("FAILED tiles", missing)
        return
    out = a.out or os.path.join(ROOT, "maps", stem + ".webp")
    # stitch_map's own check takes the worst patch; flat base areas make that noisy, so use the robust one.
    sm.drift = lambda a, b: 0.0 if tile_ok(a, b) else 99.0
    sys.argv = ["stitch_map.py", bp, tiles, raw, out]
    sm.main()
    painted = Image.open(out).convert("RGB")
    assert painted.size == (W, H), painted.size
    paint_water(painted, wet).save(out, quality=92)


if __name__ == "__main__":
    main()
