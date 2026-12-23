#!/usr/bin/env python3
"""Region terrain proposal sheets: how each land class looks in each region of China.

One synthetic layout (six land classes as flat colour zones, a height field and
its hillshade) is shared by every region, so the regions are comparable. Each
region gets two painted variants from gen.py, built from the layout and the
region's class descriptions in tools/art/regions.json. Labelled copies, an
overview and an index page are written to the output folder.

Steps (run from the repo root):
  python3 tools/art/region_sheet.py layout                 # layout, height, hillshade
  python3 tools/art/region_sheet.py generate               # 2 variants per region (gen.py)
  python3 tools/art/region_sheet.py generate --regions guanzhong --variants 1 --retry r1
  python3 tools/art/region_sheet.py sheet                  # labelled copies, overview, index
  python3 tools/art/region_sheet.py all                    # layout, generate, sheet

Outputs go to ~/Documents/Personal/ArtAssets/L3A-dev/region-proposals.
"""
import argparse
import html
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
GEN = os.path.join(HERE, "gen.py")
CONFIG = os.path.join(HERE, "regions.json")
OUT = os.path.expanduser("~/Documents/Personal/ArtAssets/L3A-dev/region-proposals")
KEYFRAME = os.path.expanduser("~/Documents/Personal/ArtAssets/proposal-L3-painterly/keyframe.png")
FONT = "/System/Library/Fonts/STHeiti Medium.ttc"
W, H = 1600, 1200
ORDER = ["water", "plain", "forest", "hills", "mountains", "peaks"]
CLASS_INDEX = {name: i for i, name in enumerate(ORDER)}

# Seed points per class (x, y in layout pixels). Nearest seed after a domain warp
# gives organic borders. Peaks lie north-west and along the top edge, lake south-east.
SEEDS = {
    "peaks": [(170, 170), (520, 95), (985, 80)],
    "mountains": [(110, 600), (470, 470), (1290, 240)],
    "hills": [(790, 330), (1010, 560), (360, 880)],
    "forest": [(640, 700), (1420, 580), (170, 1030)],
    "plain": [(900, 820), (1180, 720), (700, 1090)],
}
# River from the peaks through the valleys into the lake (layout pixels).
RIVER = [(300, 230), (420, 330), (520, 420), (610, 480), (700, 560), (770, 650),
         (860, 730), (960, 830), (1060, 920), (1150, 975)]
LAKE = (1315, 1005, 215, 135)  # centre x, centre y, radius x, radius y


def load_config():
    with open(CONFIG, encoding="utf-8") as f:
        return json.load(f)


def noise(rng, sigma, amp=1.0):
    """Smooth random field in [-amp, amp]."""
    n = ndi.gaussian_filter(rng.standard_normal((H, W)), sigma, mode="wrap")
    return amp * n / (np.abs(n).max() + 1e-12)


def voronoi_labels(rng):
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    xw = xx + noise(rng, 70, 110) + noise(rng, 14, 12)
    yw = yy + noise(rng, 70, 110) + noise(rng, 14, 12)
    best = np.full((H, W), np.inf)
    lab = np.zeros((H, W), np.int32)
    for cls, pts in SEEDS.items():
        for px, py in pts:
            d = (xw - px) ** 2 + (yw - py) ** 2
            m = d < best
            best[m] = d[m]
            lab[m] = CLASS_INDEX[cls]
    return lab


def river_mask(rng):
    pts = []
    for (x0, y0), (x1, y1) in zip(RIVER[:-1], RIVER[1:]):
        n = max(2, int(np.hypot(x1 - x0, y1 - y0) / 3))
        for t in np.linspace(0, 1, n, endpoint=False):
            pts.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t))
    pts.append(RIVER[-1])
    pts = np.array(pts, float)
    # Meander: smooth random offsets along the path.
    wob_x = ndi.gaussian_filter1d(rng.standard_normal(len(pts)), 10)
    wob_y = ndi.gaussian_filter1d(rng.standard_normal(len(pts)), 10)
    wob_x = 14 * wob_x / np.abs(wob_x).max()
    wob_y = 14 * wob_y / np.abs(wob_y).max()
    pts[:, 0] += wob_x
    pts[:, 1] += wob_y
    img = Image.new("L", (W, H), 0)
    ImageDraw.Draw(img).line([tuple(p) for p in pts], fill=255, width=9)
    return np.array(img) > 0


def lake_mask(rng):
    cx, cy, rx, ry = LAKE
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    r = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2
    return r + noise(rng, 40, 0.25) < 1


def dome_field(rng, cell=62, radius=34, amp=170):
    """Rounded hills: a jittered grid of cone domes, each hill about 70 m tall per radius step."""
    xs = np.arange(-cell, W + cell, cell)
    ys = np.arange(-cell, H + cell, cell)
    gx, gy = np.meshgrid(xs, ys)
    pts = np.column_stack([
        gx.ravel() + rng.uniform(-0.4, 0.4, gx.size) * cell,
        gy.ravel() + rng.uniform(-0.4, 0.4, gx.size) * cell,
    ])
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    dist, _ = cKDTree(pts).query(np.column_stack([xx.ravel(), yy.ravel()]))
    dome = np.clip(1 - dist / radius, 0, 1) ** 1.2
    return amp * dome.reshape(H, W)


def height_field(lab, rng):
    h = np.zeros((H, W))
    # plain: almost flat
    plain = 12 + 5 * noise(rng, 35)
    # forest: gently rolling
    forest = 45 + 30 * (0.5 + 0.5 * noise(rng, 30))
    # hills: small rounded domes
    hills = 25 + dome_field(rng)
    # mountains: long anisotropic ridges on a large massif envelope
    n_ridge = ndi.gaussian_filter(rng.standard_normal((H, W)), sigma=(12, 36), mode="wrap")
    n_ridge /= np.abs(n_ridge).max()
    env = 0.6 + 0.4 * noise(rng, 120)
    mountains = 500 + 2000 * env * (1 - np.abs(n_ridge)) ** 4
    # peaks: sharp knife-edge ridges and spires, highest and steepest
    n_sharp = ndi.gaussian_filter(rng.standard_normal((H, W)), sigma=6, mode="wrap")
    n_sharp /= np.abs(n_sharp).max()
    env2 = 0.7 + 0.3 * noise(rng, 90)
    peaks = 1200 + 3200 * env2 * (1 - np.abs(n_sharp)) ** 8 + 200 * noise(rng, 4)
    for name, field in [("plain", plain), ("forest", forest), ("hills", hills),
                        ("mountains", mountains), ("peaks", peaks)]:
        h[lab == CLASS_INDEX[name]] = field[lab == CLASS_INDEX[name]]
    h = ndi.gaussian_filter(h, 4)
    h[lab == CLASS_INDEX["water"]] = 0
    return h


def hillshade(h, spacing=60.0, zexag=1.0):
    """Light from the north-west at 45 degrees (shadows fall to the south-east)."""
    gy, gx = np.gradient(h * zexag, spacing)
    alt = np.radians(45)
    L = np.array([-1 / np.sqrt(2), -1 / np.sqrt(2)]) * np.cos(alt)
    Lz = np.sin(alt)
    # Normal of z = h(x, y) with x east and y south (image rows).
    nx, ny, nz = -gx, -gy, np.ones_like(gx)
    norm = np.sqrt(nx ** 2 + ny ** 2 + nz ** 2)
    shade = (nx * L[0] + ny * L[1] + nz * Lz) / norm
    shade = np.clip(shade / np.clip(shade.max(), 1e-6, None), 0, 1)
    return (shade * 255).astype(np.uint8)


def class_colour_image(lab, cfg):
    rgb = np.zeros((H, W, 3), np.uint8)
    for name in ORDER:
        rgb[lab == CLASS_INDEX[name]] = cfg["classes"][name]["rgb"]
    return Image.fromarray(rgb)


def layout_stats(lab):
    """Label centres (the widest point of each zone) and class adjacency."""
    meta = {"size": [W, H], "classes": {}, "adjacent": {}}
    for name in ORDER:
        mask = lab == CLASS_INDEX[name]
        # Pad with zeros so zones touching the image edge are measured from the edge, not from the frame.
        dt = ndi.distance_transform_edt(np.pad(mask, 1))[1:-1, 1:-1]
        y, x = np.unravel_index(np.argmax(dt), dt.shape)
        meta["classes"][name] = {"centre": [int(x), int(y)], "share": round(float(mask.mean()), 3)}
    pairs = set()
    for a, b in [(lab[:, :-1], lab[:, 1:]), (lab[:-1, :], lab[1:, :])]:
        diff = a != b
        for p, q in zip(a[diff], b[diff]):
            pairs.add(tuple(sorted((ORDER[p], ORDER[q]))))
    for name in ORDER:
        meta["adjacent"][name] = sorted(
            {o for pr in pairs if name in pr for o in pr if o != name})
    return meta


def cmd_layout(args):
    cfg = load_config()
    rng = np.random.default_rng(7)
    lab = voronoi_labels(rng)
    lab[river_mask(rng)] = CLASS_INDEX["water"]
    lab[lake_mask(rng)] = CLASS_INDEX["water"]
    h = height_field(lab, rng)
    shade = hillshade(h)
    meta = layout_stats(lab)
    for name in ORDER:
        if len(meta["adjacent"][name]) < 2:
            raise SystemExit(f"layout error: {name} touches fewer than two classes")
    d = os.path.join(OUT, "layout")
    os.makedirs(d, exist_ok=True)
    class_colour_image(lab, cfg).save(os.path.join(d, "layout_classes.png"))
    Image.fromarray(shade).save(os.path.join(d, "layout_hillshade.png"))
    Image.fromarray(np.clip(h, 0, 65535).astype(np.uint16)).save(os.path.join(d, "layout_height16.png"))
    with open(os.path.join(d, "layout_meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
    print(json.dumps(meta, ensure_ascii=False, indent=2))
    print("height min/max m:", round(float(h.min()), 1), round(float(h.max()), 1))
    print("written:", d)


def build_prompt(cfg, region):
    key_parts = []
    for name in cfg["layout_key_order"]:
        c = cfg["classes"][name]
        key_parts.append(
            f"{c['colour_name']} zone = {c['en']} as {c['zh']}: {region['classes'][name]}")
    key = " ".join(key_parts)
    return (
        f"Top-down painted game map, {region['en']}. {region['summary']} "
        "Style: painterly realism matching reference image 3 (the keyframe): visible soft brush "
        "texture, muted jade greens and warm ochres, hand-painted, light from the north-west so "
        "shadows fall to the south-east. Reference image 1 is the layout, a flat colour zone map: "
        "keep each zone's position, size and shape exactly. Reference image 2 is the hillshade of "
        "the same layout: use it for relief, ridges and slopes. "
        f"{cfg['layout_positions']} "
        f"{cfg['no_ui_rule']} "
        f"Colour key for this region, paint each zone as its terrain class: {key} "
        "The classes must read clearly different by scale, shape, colour and shadow: hills are "
        "small, rounded and softly shadowed; mountains are large massifs with long ridges, deep "
        "valleys and dark forest; peaks are bare sharp spires and cliffs with the strongest shadows. "
        "Repaint the whole layout as one continuous painted map; zones follow the layout and borders "
        "blend naturally. Straight top-down view. Do not draw the colour zones themselves. Zone edges "
        "have no outline, line, glow or colour: transitions are soft and natural. Paint terrain only: "
        "no buildings, roads, units, icons, animals, tree sprites or rock objects. No text, labels, "
        "legend, numbers, compass, grid, borders or frame."
    )


def gen_one(cfg, region, variant, suffix, prompt):
    asset = f"map-region-{region['id']}-v{variant}" + (f"-{suffix}" if suffix else "")
    layout = os.path.join(OUT, "layout")
    refs = [os.path.join(layout, "layout_classes.png"), os.path.join(layout, "layout_hillshade.png"), KEYFRAME]
    cmd = [sys.executable, GEN, asset, prompt, "--ref", *refs, "--aspect", "4:3"]
    run = subprocess.run(cmd, capture_output=True, text=True)
    lines = [ln for ln in run.stdout.strip().splitlines() if ln.strip()]
    path = lines[-1].strip() if lines else ""
    ok = bool(path) and os.path.exists(path)
    return {"region": region["id"], "variant": variant, "suffix": suffix, "asset": asset,
            "output": path if ok else None, "ok": ok, "stdout_tail": "" if ok else run.stdout[-300:] + run.stderr[-300:]}


def cmd_generate(args):
    cfg = load_config()
    regions = [r for r in cfg["regions"] if not args.regions or r["id"] in args.regions]
    os.makedirs(OUT, exist_ok=True)
    gen_path = os.path.join(OUT, "generation.json")
    prompts_path = os.path.join(OUT, "prompts.json")
    state = json.load(open(gen_path, encoding="utf-8")) if os.path.exists(gen_path) else {}
    prompts = json.load(open(prompts_path, encoding="utf-8")) if os.path.exists(prompts_path) else {}
    wanted = set(args.jobs) if args.jobs else None  # explicit "region/vN" pairs, e.g. xibei/v1
    jobs = []
    for region in regions:
        prompt = build_prompt(cfg, region)
        prompts[region["id"]] = prompt
        for v in args.variants:
            if wanted is not None and f"{region['id']}/v{v}" not in wanted:
                continue
            done = state.get(f"{region['id']}/v{v}", {})
            if done.get("suffix", "") == args.retry and done.get("output") and os.path.exists(done["output"]):
                print("skip (already generated with this suffix)", region["id"], f"v{v}")
                continue
            jobs.append((region, v))
    with open(prompts_path, "w", encoding="utf-8") as f:
        json.dump(prompts, f, ensure_ascii=False, indent=2)
    with ThreadPoolExecutor(max_workers=6) as ex:
        futures = [ex.submit(gen_one, cfg, region, v, args.retry, prompts[region["id"]]) for region, v in jobs]
        results = [fu.result() for fu in futures]
    for res in results:
        key = f"{res['region']}/v{res['variant']}"
        if res["ok"]:
            state[key] = {"output": res["output"], "asset": res["asset"], "suffix": res["suffix"]}
        print(("ok  " if res["ok"] else "FAIL"), res["asset"], res["output"] or res["stdout_tail"])
    with open(gen_path, "w", encoding="utf-8") as f:
        json.dump(state, f, ensure_ascii=False, indent=2)
    print("gen.py calls:", len(results), "ok:", sum(r["ok"] for r in results))


def font(size):
    return ImageFont.truetype(FONT, size)


def draw_plate(d, xy, text, fnt, fill=(22, 19, 15, 205), ink=(243, 233, 205, 255), pad=None):
    x, y = xy
    pad = pad or max(6, fnt.size // 4)
    l, t, r, b = d.textbbox((x, y), text, font=fnt)
    box = (l - pad, t - pad, r + pad, b + pad)
    d.rounded_rectangle(box, radius=pad, fill=fill)
    d.text((x, y), text, font=fnt, fill=ink)


def labelled(img, cfg, region, meta):
    img = img.convert("RGBA")
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    sx, sy = img.width / meta["size"][0], img.height / meta["size"][1]
    cls_font = font(max(20, round(img.height * 0.036)))
    for name in ORDER:
        x, y = meta["classes"][name]["centre"]
        text = cfg["classes"][name]["zh"]
        l, t, r, b = d.textbbox((0, 0), text, font=cls_font)
        draw_plate(d, (int(x * sx - (r - l) / 2), int(y * sy - (b - t) / 2)), text, cls_font)
    draw_plate(d, (18, 16), region["zh"], font(max(24, round(img.height * 0.05))))
    out = Image.alpha_composite(img, layer).convert("RGB")
    return out


def save_jpg(img, path):
    img.save(path, "JPEG", quality=90)


def cmd_sheet(args):
    cfg = load_config()
    state = json.load(open(os.path.join(OUT, "generation.json"), encoding="utf-8"))
    meta = json.load(open(os.path.join(OUT, "layout", "layout_meta.json"), encoding="utf-8"))
    variants = {}
    for region in cfg["regions"]:
        rid = region["id"]
        rdir = os.path.join(OUT, rid)
        os.makedirs(rdir, exist_ok=True)
        for v in (1, 2):
            entry = state.get(f"{rid}/v{v}")
            if not entry:
                print("missing", rid, v)
                continue
            img = Image.open(entry["output"]).convert("RGB").resize((1600, 1200), Image.LANCZOS)
            plain_path = os.path.join(rdir, f"v{v}.jpg")
            lab_path = os.path.join(rdir, f"v{v}_labelled.jpg")
            save_jpg(img, plain_path)
            save_jpg(labelled(img, cfg, region, meta), lab_path)
            variants.setdefault(rid, {})[v] = {"plain": os.path.relpath(plain_path, OUT),
                                               "labelled": os.path.relpath(lab_path, OUT)}
    # Overview: first labelled variant of every region, 3 columns.
    cols = 3
    tile_w, tile_h, gap = 800, 600, 12
    rows = (len(cfg["regions"]) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tile_w + (cols - 1) * gap, rows * tile_h + (rows - 1) * gap), (28, 26, 22))
    for i, region in enumerate(cfg["regions"]):
        if 1 not in variants.get(region["id"], {}):
            continue
        tile = Image.open(os.path.join(OUT, variants[region["id"]][1]["labelled"])).resize((tile_w, tile_h), Image.LANCZOS)
        sheet.paste(tile, ((i % cols) * (tile_w + gap), (i // cols) * (tile_h + gap)))
    save_jpg(sheet, os.path.join(OUT, "overview.jpg"))
    write_index(cfg, variants)
    print("overview:", os.path.join(OUT, "overview.jpg"))
    print("index:", os.path.join(OUT, "index.html"))


def write_index(cfg, variants):
    rows = []
    key_rows = "".join(
        f"<tr><td><span class='sw' style='background:rgb({','.join(map(str, cfg['classes'][n]['rgb']))})'></span></td>"
        f"<td>{html.escape(cfg['classes'][n]['zh'])}</td><td>{html.escape(cfg['classes'][n]['en'])}</td>"
        f"<td>{html.escape(cfg['classes'][n]['description'])}</td></tr>" for n in cfg["layout_key_order"])
    for region in cfg["regions"]:
        v = variants.get(region["id"], {})
        cells = []
        for n in (1, 2):
            if n in v:
                cells.append(f"<figure><figcaption>{region['zh']} variant {n}, labelled</figcaption>"
                             f"<img src='{html.escape(v[n]['labelled'])}' alt='{html.escape(region['zh'])} variant {n} labelled'></figure>")
                cells.append(f"<figure><figcaption>{region['zh']} variant {n}, unlabelled</figcaption>"
                             f"<img src='{html.escape(v[n]['plain'])}' alt='{html.escape(region['zh'])} variant {n}'></figure>")
        rows.append(f"<section><h2>{html.escape(region['zh'])} <small>{html.escape(region['en'])}</small></h2>"
                    f"<p>{html.escape(region['summary'])}</p><div class='grid'>{''.join(cells)}</div></section>")
    doc = f"""<!doctype html>
<html lang="zh"><head><meta charset="utf-8"><title>Region terrain proposals (L3-A)</title>
<style>
body {{ background:#1d1b17; color:#eae3d0; font-family:-apple-system,'Helvetica Neue',sans-serif; margin:24px; }}
h1 {{ font-weight:600; }} h2 {{ margin-top:40px; border-bottom:1px solid #4a4438; padding-bottom:6px; }}
h2 small {{ color:#a79d86; font-weight:400; font-size:.6em; }}
.grid {{ display:grid; grid-template-columns:1fr 1fr; gap:16px; }}
figure {{ margin:0; }} figcaption {{ font-size:13px; color:#a79d86; margin-bottom:4px; }}
img {{ width:100%; height:auto; display:block; border:1px solid #3a342a; }}
table {{ border-collapse:collapse; font-size:14px; }} td {{ padding:4px 10px; vertical-align:top; border-bottom:1px solid #322d24; }}
.sw {{ display:inline-block; width:18px; height:18px; border:1px solid #000; }}
</style></head><body>
<h1>Region terrain proposals (L3-A painterly)</h1>
<p>Each region has two painted variants, shown labelled and unlabelled. Every region uses the same synthetic layout.</p>
<table>{key_rows}</table>
{''.join(rows)}
</body></html>
"""
    with open(os.path.join(OUT, "index.html"), "w", encoding="utf-8") as f:
        f.write(doc)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("layout").set_defaults(fn=cmd_layout)
    g = sub.add_parser("generate")
    g.add_argument("--regions", nargs="*", default=[])
    g.add_argument("--variants", type=int, nargs="+", default=[1, 2])
    g.add_argument("--retry", default="", help="suffix for new asset ids, e.g. r1")
    g.add_argument("--jobs", nargs="*", default=[], help="explicit region/vN pairs, e.g. zhongyuan/v1")
    g.set_defaults(fn=cmd_generate)
    sub.add_parser("sheet").set_defaults(fn=cmd_sheet)
    sub.add_parser("all").set_defaults(fn=lambda a: (cmd_layout(a), cmd_generate(argparse.Namespace(regions=[], variants=[1, 2], retry="")), cmd_sheet(a)))
    args = ap.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
