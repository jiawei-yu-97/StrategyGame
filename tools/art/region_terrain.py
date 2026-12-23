#!/usr/bin/env python3
"""Regional terrain proposals generated from geographic features, not from an existing painting.

1. A synthetic layout puts the six land types next to each other (water, plain, forest, hills,
   mountains, sheer peaks), with a river from the peaks to the lake.
2. Each type gets its own synthetic relief, so the base already differs by type: plain and water
   flat, forest flat with tree crowns, hills small rounded bumps, mountains long ridges, sheer peaks
   high sharp ridges with cliffs and snow.
3. The base (relief shading times type colour) is drawn top-down. The image model then repaints it
   as an edit, with the base as the only reference, so every zone stays where the layout put it.
4. The class labels are drawn at the zone centres of the layout, so they match the painting.

Usage: python3 tools/art/region_terrain.py <outdir> [region_id ...]   (regions in regions.json)
"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
W, H = 1600, 1200
ORDER = ["water", "plain", "forest", "hills", "mountains", "peaks"]
ZH = {"water": "水域", "plain": "平原", "forest": "林地", "hills": "丘陵", "mountains": "山地", "peaks": "险峰"}
COL = {"water": (70, 120, 125), "plain": (205, 180, 120), "forest": (55, 85, 50), "hills": (165, 155, 95),
       "mountains": (85, 95, 70), "peaks": (150, 148, 140)}
PROMPT = (
    "Image 1 is a rough top-down terrain render for a strategy game map. Repaint it as a finished painted map tile: "
    "painterly realism with soft visible brush texture, muted jade greens and warm ochres, light from the north-west, "
    "seen straight from above like a satellite view, with no perspective, no horizon and no sky. Keep every zone, ridge, "
    "river and lake exactly where it is in image 1, with the same framing. Region: {region}. "
    "The zones of image 1, by their colour in the render: {legend}. Make the six terrain types clearly different from "
    "each other at a glance: plains flat with no shadows, forest a continuous canopy of individual tree crowns, hills "
    "many small low rounded mounds with short soft shadows, mountains large dark massifs with long ridges and deep "
    "valleys, sheer peaks bare pale rock with cliffs, spires and snow and the deepest shadows. Borders between zones "
    "blend naturally. No text, labels, numbers, legend, frame, paper edge, buildings, roads, armies or interface."
)
WHERE = {"water": "the blue-grey lake and river", "plain": "the flat tan area", "forest": "the dark green stippled area",
         "hills": "the olive bumpy area", "mountains": "the dark ridged area", "peaks": "the grey high area with white tops"}


def noise(rng, sigma, shape=None):
    n = ndimage.gaussian_filter(rng.standard_normal(shape or (H, W)), sigma)
    return (n - n.mean()) / (n.std() + 1e-9)


def ridged(rng, sigma):
    return np.clip(1 - np.abs(noise(rng, sigma)), 0, 1)


def fbm_ridged(rng, base, octaves=5, sharp=2.0):
    """Multi-octave ridged noise: branching ridge networks like real mountain relief."""
    out, amp, tot = np.zeros((H, W)), 1.0, 0.0
    for o in range(octaves):
        out += amp * ridged(rng, base / 2 ** o) ** sharp
        tot += amp
        amp *= 0.5
    return out / tot


def ridged_long(rng, along, across, angle=-35):
    """Ridges stretched along one direction (long mountain chains)."""
    big = int(max(W, H) * 1.5)
    n = ndimage.gaussian_filter(rng.standard_normal((big, big)), (across, along))
    n = ndimage.rotate(n, angle, reshape=False, order=1)
    o = (big - H) // 2, (big - W) // 2
    n = n[o[0]:o[0] + H, o[1]:o[1] + W]
    n = (n - n.mean()) / (n.std() + 1e-9)
    return 1 - np.abs(n)


def layout(rng):
    yy, xx = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]
    s = 0.55 * xx + 0.45 * (1 - yy) + 0.06 * noise(rng, 60) + 0.025 * noise(rng, 18)
    cuts = np.quantile(s, [0.12, 0.30, 0.44, 0.60, 0.80])
    cls = np.digitize(s, cuts)  # 0 water .. 5 peaks
    return cls, s


def river(rng, s, cls):
    """A meandering river from the peaks (top right) to the lake (bottom left)."""
    ly, lx = ndimage.center_of_mass(cls == 0)
    a, b = np.array([W * 0.9, H * 0.08]), np.array([lx, ly])
    t = np.linspace(0, 1, 400)
    line = a[None] + (b - a)[None] * t[:, None]
    nrm = np.array([-(b - a)[1], (b - a)[0]]) / np.hypot(*(b - a))
    wig = (np.sin(t * 9 + 1.3) * 70 + np.sin(t * 23) * 18) * np.sin(np.pi * t) ** 0.5
    pts = line + nrm[None] * wig[:, None]
    return [tuple(map(float, q)) for q in pts]


def base_render(seed):
    rng = np.random.default_rng(seed)
    cls, s = layout(rng)
    pts = river(rng, s, cls)
    onehot = np.stack([(cls == i).astype(float) for i in range(6)])
    wgt = np.stack([ndimage.gaussian_filter(o, 10) for o in onehot])
    hgt = np.stack([
        np.zeros((H, W)),
        0.01 * noise(rng, 30),
        0.03 + 0.012 * noise(rng, 2.5),
        0.06 + 0.035 * np.maximum(noise(rng, 11), -0.3),
        0.22 + 0.30 * fbm_ridged(rng, 70, 5, 2.0),
        0.55 + 0.80 * fbm_ridged(rng, 40, 5, 3.0) ** 1.5,
    ])
    h = (wgt * hgt).sum(0) / wgt.sum(0)
    rm = np.zeros((H, W), np.uint8)
    im = Image.fromarray(rm)
    ImageDraw.Draw(im).line(pts, fill=255, width=7)
    rm = np.asarray(im) > 0
    h = h - 0.04 * ndimage.gaussian_filter(rm.astype(float), 6)
    gy, gx = np.gradient(h * 900)
    shade = np.clip(0.8 + (-gx - gy) / np.sqrt(2) / np.sqrt(1 + (gx ** 2 + gy ** 2)) * 0.45, 0.2, 1.3)
    col = sum(wgt[i][..., None] * np.array(COL[c], float) for i, c in enumerate(ORDER)) / wgt.sum(0)[..., None]
    # Texture cues: field patchwork on plain, tree crowns in forest, snow on the highest peaks.
    gy2, gx2 = np.mgrid[0:H, 0:W]
    cell = ((gy2 + 8 * noise(rng, 20)) // 34).astype(int) * 997 + ((gx2 + 8 * noise(rng, 20)) // 46).astype(int)
    fields = (np.random.default_rng(seed + 1).random(cell.max() + 1)[cell] - 0.5) * 34
    col += (wgt[1] * fields)[..., None]
    crowns = ndimage.gaussian_filter(rng.random((H, W)), 1.5)
    col *= (1 - 0.35 * wgt[2] * (crowns > 0.52))[..., None]
    snow = (h > np.quantile(h, 0.985)).astype(float) * wgt[5]
    col = col * (1 - snow[..., None]) + 245 * snow[..., None]
    img = np.clip(col * shade[..., None], 0, 255)
    img[rm] = np.array(COL["water"]) * 1.1
    return Image.fromarray(img.astype(np.uint8)), cls


def label(img, cls, title, font):
    im = img.copy().convert("RGB")
    d = ImageDraw.Draw(im)
    sx, sy = im.width / W, im.height / H
    for i, c in enumerate(ORDER):
        lab, n = ndimage.label(cls == i)
        if not n:
            continue
        big = np.argmax(ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))) + 1
        dist = ndimage.distance_transform_edt(np.pad(lab == big, 1))[1:-1, 1:-1]
        y, x = np.unravel_index(dist.argmax(), dist.shape)
        x, y = x * sx, y * sy
        d.rounded_rectangle((x - 40, y - 20, x + 40, y + 20), 6, fill=(30, 22, 16))
        d.text((x - 28, y - 16), ZH[c], fill=(240, 220, 170), font=font)
    d.rounded_rectangle((10, 10, 40 + 30 * len(title), 58), 6, fill=(30, 22, 16))
    d.text((22, 14), title, fill=(240, 220, 170), font=font)
    return im


def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    cfg = json.load(open(os.path.join(HERE, "regions.json")))
    keymap = {"water": "water", "plain": "plain", "forest": "forest", "hills": "hills", "mountains": "mountains", "peaks": "peaks"}
    regions = [r for r in cfg["regions"] if len(sys.argv) < 3 or r["id"] in sys.argv[2:]]
    base, cls = base_render(7)
    bp = os.path.join(out, "base.png")
    base.save(bp)
    font = ImageFont.truetype("/System/Library/Fonts/STHeiti Medium.ttc", 30)
    label(base, cls, "底图", font).save(os.path.join(out, "base-labelled.jpg"), quality=88)

    def run(r):
        legend = "; ".join(f"{WHERE[c]} is {ZH[c]} ({cfg['classes'][keymap[c]]['en']}): {r['classes'][c]}" for c in ORDER)
        prompt = PROMPT.format(region=f"{r['en']}. {r['summary']}", legend=legend)
        p = subprocess.run([sys.executable, os.path.join(HERE, "gen.py"), f"map-region2-{r['id']}", prompt,
                            "--ref", bp, "--aspect", "4:3"], capture_output=True, text=True)
        path = p.stdout.strip().splitlines()[-1] if p.stdout.strip() else ""
        if not os.path.exists(path):
            return r["id"], None
        img = Image.open(path).convert("RGB")
        img.save(os.path.join(out, f"{r['id']}.png"))
        label(img, cls, r["zh"], font).save(os.path.join(out, f"{r['id']}-labelled.jpg"), quality=88)
        return r["id"], path

    with ThreadPoolExecutor(6) as ex:
        done = list(ex.map(run, regions))
    print(done)
    tiles = [Image.open(os.path.join(out, f"{i}-labelled.jpg")) for i, p in done if p]
    if tiles:
        tw, th = 800, 600
        cols = 3
        sheet = Image.new("RGB", (cols * tw, ((len(tiles) + cols - 1) // cols) * th), "black")
        for k, t in enumerate(tiles):
            sheet.paste(t.resize((tw, th)), ((k % cols) * tw, (k // cols) * th))
        sheet.save(os.path.join(out, "overview.jpg"), quality=85)


if __name__ == "__main__":
    main()
