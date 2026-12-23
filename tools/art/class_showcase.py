#!/usr/bin/env python3
"""Showcase of every terrain class painted by edit_map.py in four real settings of the map.

For each target class it writes a copy of the map with the same four 3x3-cell blocks set to that
class, runs edit_map.py on the copies in parallel, and builds a labelled sheet: one row per
setting, columns = the original painting and the six classes.
Usage: python3 tools/art/class_showcase.py <outdir>
"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
MAP = os.path.join(ROOT, "qinchuan-10km-v2.map")
# Setting name -> top-left cell (column, row) of a 3x3 block that is uniform in the unedited map.
BLOCKS = {"渭河平原（原为平原）": (50, 4), "四川盆地林地（原为林地）": (23, 52), "汉中丘陵（原为丘陵）": (34, 40), "秦岭山地（原为山地）": (13, 17)}
TARGET = {"平原": (0, 3, False), "林地": (0, 0, False), "丘陵": (1, 3, False), "山地": (2, 3, False), "险峰": (3, 3, False), "水域": (0, 3, True)}
CROP = 400

def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    base = json.load(open(MAP))
    n = base["n"]
    cells = None
    jobs = {}
    for cls, (land, cover, water) in TARGET.items():
        d = json.loads(json.dumps(base))
        for c0, r0 in BLOCKS.values():
            for r in range(r0, r0 + 3):
                for c in range(c0, c0 + 3):
                    k = str(r * n + c)
                    d["edits"][k] = {"z": 600, "land": land, "cover": cover}
                    if water:
                        d["waters"][k] = "手绘"
        p = os.path.join(out, f"{cls}.map")
        json.dump(d, open(p, "w"), ensure_ascii=False)
        jobs[cls] = p
    def run(item):
        cls, p = item
        r = subprocess.run([sys.executable, os.path.join(HERE, "edit_map.py"), p, "--stem", "qinchuan-10km-v2",
                            "--out", os.path.join(out, f"{cls}.webp")], capture_output=True, text=True)
        return cls, r.stdout[-400:] + r.stderr[-400:]
    with ThreadPoolExecutor(6) as ex:
        for cls, log in ex.map(run, jobs.items()):
            print(cls, log.strip().splitlines()[-1] if log.strip() else "")
    # sheet
    x0, y0, x1, y1 = base["bounds"]
    dx, dy = (x1 - x0) / n, (y1 - y0) / (base["m"] + 0.5)
    font = ImageFont.truetype("/System/Library/Fonts/STHeiti Medium.ttc", 26)
    cols = ["原画"] + list(TARGET)
    S = 300
    sheet = Image.new("RGB", (260 + len(cols) * (S + 8), 50 + len(BLOCKS) * (S + 8)), "#1b1512")
    dr = ImageDraw.Draw(sheet)
    pristine = os.path.expanduser("~/Documents/Personal/ArtAssets/L3A-dev/mapedits/qinchuan-10km-v2/pristine.webp")
    ims = {"原画": Image.open(pristine).convert("RGB")}
    ims.update({c: Image.open(os.path.join(out, f"{c}.webp")).convert("RGB") for c in TARGET})
    for j, c in enumerate(cols):
        dr.text((260 + j * (S + 8) + S // 2 - 26, 10), c, fill="#e2c182", font=font)
    for i, (name, (c0, r0)) in enumerate(BLOCKS.items()):
        dr.text((8, 50 + i * (S + 8) + S // 2 - 30), name.replace("（", "\n（"), fill="#eadcc0", font=font)
        cx, cy = x0 + (c0 + 1.5) * dx, y0 + (r0 + 1.5 + (c0 & 1) / 2) * dy
        box = (int(cx - CROP / 2), int(cy - CROP / 2), int(cx + CROP / 2), int(cy + CROP / 2))
        for j, c in enumerate(cols):
            sheet.paste(ims[c].crop(box).resize((S, S)), (260 + j * (S + 8), 50 + i * (S + 8)))
    sheet.save(os.path.join(out, "class-showcase.jpg"), quality=88)
    print("wrote", os.path.join(out, "class-showcase.jpg"))

if __name__ == "__main__":
    main()
