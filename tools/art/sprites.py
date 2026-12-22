#!/usr/bin/env python3
"""L3-A sprite and texture set: prompts, generation and post-processing.

Each sprite is generated with two references: the current game sprite (for subject,
camera angle and framing) and the L3 keyframe (for style). Sprites are drawn on a flat
magenta background, keyed to alpha, then fitted into the same canvas size and the same
content box as the current file, so the game's drawing offsets need no change.

Usage:
  python3 tools/art/sprites.py gen [name ...]     # generate (logs to prompts.jsonl)
  python3 tools/art/sprites.py install [name ...] # key, fit and write into assets/
"""
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
RAW = os.path.expanduser("~/Documents/Personal/ArtAssets/L3A-dev/raw")
OLD = os.path.expanduser("~/Documents/Personal/ArtAssets/production-v0.4/assets/field")
STYLE_REF = os.path.expanduser("~/Documents/Personal/ArtAssets/proposal-L3-painterly/keyframe.png")

STYLE = ("Art style L3-A, matching the second reference image: painterly realism, realistic forms repainted with "
         "visible soft brush texture, muted jade greens, warm ochres and earthy browns, soft light from the upper left, "
         "a little warm rim light, no outlines, no cartoon look. ")
SPRITE = ("Single game sprite, centred, fully inside the frame with a margin, isolated on a perfectly flat pure magenta "
          "(#FF00FF) background with no shadow, no ground, no gradient, no scenery. Keep the subject, camera angle and "
          "composition of the first reference image. ")
TEX = "Seamless tileable texture filling the whole frame, top-down, no objects, no horizon, even lighting. "

SHU = "the Shu-Han side: deep vermilion red banner and red cloth trim on bronze-brown lamellar armour"
WEI = "the Wei side: dark indigo blue-black banner and dark blue cloth trim on iron-grey lamellar armour"
UNIT = {
    0: "a compact squad of five Three Kingdoms era spear-and-shield infantrymen, tall rectangular wooden shields, long spears, under one tall swallowtail war banner",
    1: "a compact squad of three Three Kingdoms era armoured cavalrymen on horses with lances, under one tall swallowtail war banner",
    2: "a compact squad of five Three Kingdoms era archers drawing bows, quivers on their backs, under one tall swallowtail war banner",
}

# name: (kind, old file relative to assets/field, prompt, aspect)
ITEMS = {}
for side, desc in (("shu", SHU), ("wei", WEI)):
    for k, u in UNIT.items():
        ITEMS[f"{side}{k}"] = ("sprite", f"{side}{k}.png", f"{u}, {desc}, seen from a high three-quarter top-down view. Plain banner cloth, no characters or symbols on it.", "3:4")
ITEMS.update({
    "city": ("sprite", "v03/city.png", "a large square walled Han dynasty Chinese city seen from a high three-quarter top-down view: rammed-earth walls with crenellations, corner towers and a main gate tower with dark grey tiled roofs, a dense grid of courtyard houses and one central palace hall inside.", "4:3"),
    "gate": ("sprite", "v03/gate.png", "a fortified mountain pass gate of the Three Kingdoms era seen from a high three-quarter view: a stretch of rammed-earth and stone wall between two rocky outcrops, a two-storey wooden gate tower with a dark tiled roof over a large gate opening.", "16:9"),
    "depot": ("sprite", "v03/depot.png", "a wooden palisade supply camp seen from a high three-quarter top-down view: a square log palisade, a small watchtower, two storehouses with dark tiled roofs, stacked grain sacks, a cart and barrels.", "1:1"),
    "pier": ("sprite", "v03/pier.png", "a small wooden river pier seen from directly above at a slight angle: plank walkway on posts with a T-shaped end and one small wooden boat moored beside it.", "1:1"),
    "camp": ("sprite", "v03/camp.png", "a military barracks compound seen from a high three-quarter view: rows of canvas tents and a wooden drill yard with weapon racks inside a low palisade.", "1:1"),
    "farm": ("sprite", "v03/farm.png", "a small patch of terraced farm fields seen from above: green and golden crop rows, a thatched farmhouse and a water channel.", "1:1"),
    "forge": ("sprite", "v03/forge.png", "a weapons workshop seen from a high three-quarter view: an open-sided timber shed with a glowing forge, anvils, racks of spears and halberds, a smoking chimney.", "1:1"),
    "granary": ("sprite", "v03/granary.png", "a granary seen from a high three-quarter view: two round raised granary buildings with conical thatch-and-tile roofs and a storehouse, stacked grain sacks.", "1:1"),
    "market": ("sprite", "v03/market.png", "a small market street seen from a high three-quarter view: stalls with cloth awnings in red, ochre and indigo, goods, pottery and bolts of silk.", "1:1"),
    "stable": ("sprite", "v03/stable.png", "a horse stable seen from a high three-quarter view: a long timber stable with a dark tiled roof, a fenced paddock with three horses and hay.", "1:1"),
    "water": ("texture", "water.jpg", "calm river water seen from above, pale blue-green with soft painted ripples and faint light reflections.", "1:1"),
    "grass": ("texture", "grass.jpg", "short meadow grass and earth seen from above, muted olive green and ochre patches.", "1:1"),
    "meadow": ("texture", "meadow.jpg", "lush meadow with tiny wildflowers seen from above, soft jade green.", "1:1"),
    "farmtex": ("texture", "farm.jpg", "small farm field strips seen from above, alternating golden and green crop rows with earth paths.", "1:1"),
    "ui-lacquer": ("uitex", "ui/lacquer.jpg", "dark red-brown lacquered wood panel surface seen straight on, deep glossy lacquer with faint wood grain showing through, very subtle fine cracks, almost black at the darkest, no ornaments.", "1:1"),
    "ui-brass": ("uisprite", "ui/brass-corner.png", "one ornate antique brass corner fitting for a lacquer box, an L-shaped right-angle bracket seen straight on with cloud-scroll engraving and two round rivets, warm patinated brass, the corner pointing to the top left.", "1:1"),
    "qinling": ("backdrop", "qinling.jpg", "A wide landscape painting of the Qinling mountains in the Three Kingdoms era: layered misty jade-green ridges, a winding mountain road with a small army column and banners, warm evening light. No UI, no frame.", "3:2"),
    "valley": ("backdrop", "valley.jpg", "A very wide panoramic landscape painting of the Hanzhong valley: a broad river plain with fields and a distant walled city, framed by jade-green mountains under warm light. No UI, no frame.", "16:9"),
})


def prompt(name):
    kind, _, p, _ = ITEMS[name]
    if kind == "sprite":
        return SPRITE + STYLE + "Subject: " + p
    if kind == "uisprite":
        return SPRITE.replace(" Keep the subject, camera angle and composition of the first reference image.", "") + STYLE + "Subject: " + p
    if kind in ("texture", "uitex"):
        return TEX + STYLE + "Subject: " + p
    return STYLE + p


def gen(name):
    kind, old, _, aspect = ITEMS[name]
    refs = [os.path.join(OLD, old), STYLE_REF] if kind in ("sprite", "texture") else [STYLE_REF]
    cmd = [sys.executable, os.path.join(HERE, "gen.py"), "sprite-" + name, prompt(name), "--aspect", aspect, "--ref", *refs]
    return subprocess.run(cmd, capture_output=True, text=True).stdout.strip()


def key_magenta(im):
    """Key out the magenta background, including the darker magenta shadows the model paints."""
    from scipy import ndimage
    a = np.asarray(im.convert("RGB"), float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # magenta-ness: red and blue both well above green, and red close to blue
    mag = np.minimum(r, b) - g - 0.5 * np.abs(r - b)
    alpha = 1 - np.clip((mag - 18) / 40, 0, 1)
    alpha = np.asarray(Image.fromarray((alpha * 255).astype("uint8")).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7)), float) / 255
    # faint pink shadows: weakly magenta pixels connected to the background become transparent
    weak, nw = ndimage.label((mag > 4) | (alpha < 0.5))
    border = np.unique(np.concatenate([weak[0], weak[-1], weak[:, 0], weak[:, -1]]))
    alpha = np.where(np.isin(weak, border[border > 0]) & (mag > 4), 0, alpha)
    # keep only the largest opaque object (drops stray insets the model sometimes adds)
    lab, n = ndimage.label(alpha > 0.5)
    if n > 1:
        sizes = ndimage.sum(np.ones_like(alpha), lab, range(1, n + 1))
        keep = np.isin(lab, [i + 1 for i, sz in enumerate(sizes) if sz >= 0.08 * sizes.max()])
        keep = ndimage.binary_dilation(keep, iterations=3)
        alpha = alpha * keep
    spill = np.clip(np.minimum(r, b) - g, 0, None) * np.clip(1.2 - alpha, 0, 1) * 0.9
    a[..., 0] -= spill
    a[..., 2] -= spill
    out = np.dstack([np.clip(a, 0, 255), alpha * 255]).astype("uint8")
    return Image.fromarray(out)


def bbox(im, thr=24):
    al = np.asarray(im.getchannel("A")) > thr
    ys, xs = np.where(al)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def install(name):
    kind, old, _, _ = ITEMS[name]
    raw = os.path.join(RAW, f"sprite-{name}.png")
    dst = os.path.join(ROOT, "assets/field", old)
    src = Image.open(raw)
    if kind.startswith("ui"):
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if kind == "uitex":
            src.convert("RGB").resize((512, 512), Image.LANCZOS).save(dst, quality=86)
        else:
            s = key_magenta(src)
            s = s.crop(bbox(s))
            s.thumbnail((96, 96), Image.LANCZOS)
            s.save(dst)
        return dst
    ref = Image.open(os.path.join(OLD, old))
    if kind == "sprite":
        s = key_magenta(src)
        s = s.crop(bbox(s))
        o = ref.convert("RGBA")
        x0, y0, x1, y1 = bbox(o)
        bw, bh = x1 - x0, y1 - y0
        k = min(bw / s.size[0], bh / s.size[1])
        s = s.resize((max(1, round(s.size[0] * k)), max(1, round(s.size[1] * k))), Image.LANCZOS)
        canvas = Image.new("RGBA", o.size, (0, 0, 0, 0))
        # bottom-centre align inside the old content box: feet and walls stay where the code expects
        canvas.alpha_composite(s, (x0 + (bw - s.size[0]) // 2, y1 - s.size[1]))
        canvas.save(dst)
    elif kind == "texture":
        t = src.convert("RGB").resize(ref.size, Image.LANCZOS)
        if name == "water":
            # the game lays water over each 水域 cell at 80% opacity, so it must stay as deep as
            # the old texture: match mean and spread to the old file, keep the painted ripples
            n, o = np.asarray(t, float), np.asarray(ref.convert("RGB"), float)
            n = (n - n.reshape(-1, 3).mean(0)) / n.reshape(-1, 3).std(0) * o.reshape(-1, 3).std(0) * 1.1 + o.reshape(-1, 3).mean(0) * np.array([.95, 1, 1])
            t = Image.fromarray(np.clip(n, 0, 255).astype("uint8"))
        t.save(dst, quality=88)
    else:
        w, h = ref.size
        t = src.convert("RGB")
        k = max(w / t.size[0], h / t.size[1])
        t = t.resize((round(t.size[0] * k), round(t.size[1] * k)), Image.LANCZOS)
        l, tp = (t.size[0] - w) // 2, (t.size[1] - h) // 2
        t.crop((l, tp, l + w, tp + h)).save(dst, quality=86)
    return dst


if __name__ == "__main__":
    cmd, names = sys.argv[1], sys.argv[2:] or list(ITEMS)
    if cmd == "gen":
        names = [n for n in names if not os.path.exists(os.path.join(RAW, f"sprite-{n}.png"))]
        with ThreadPoolExecutor(10) as ex:
            for n, out in zip(names, ex.map(gen, names)):
                print(n, out)
    else:
        for n in names:
            print(install(n))
