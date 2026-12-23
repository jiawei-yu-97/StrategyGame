#!/usr/bin/env python3
"""Zoom in on portrait candidates whose head is too small in the frame (Charlie, 2026-12-23: 曹操 too zoomed out).

One-time, reviewed fix for existing candidates; new candidates get the framing line in the prompts instead.
1. Measure the face height of every candidate with YuNet (OpenCV; model in ArtAssets/models/yunet.onnx).
   On the 843 portraits-v1 candidates the median face height is 0.36 of the image height.
2. A candidate whose face height is below --min (default 0.31) gets a 3:4 crop window sized so the face
   reaches --target (0.36), centred on the face horizontally, with the face centre at 0.44 of the window
   height (well-framed candidates: 0.40; a little lower so tall hats fit), clamped to the image, then resized back to full size.
3. Writes a before/after sheet first (--plan); with --apply it moves the original to
   <run>/replaced/zoom/<name>/<k>.png, writes the zoomed candidate in place and records the crop box
   in <run>/zoom.json. The detector only measures; the crop is fixed arithmetic and is recorded.

Usage: python3 tools/art/zoom_portraits.py [--run DIR] [--mode stills|direct|all] [--plan | --apply]
Needs OpenCV: /Users/jiaweiyu/Documents/Technical/.venv/bin/python3
"""
import argparse
import json
import os
import shutil

import cv2
import numpy as np
from PIL import Image

RUN = os.path.expanduser("~/Documents/Personal/ArtAssets/portraits-v1")
MODEL = os.path.expanduser("~/Documents/Personal/ArtAssets/models/yunet.onnx")


def face(im):
    small = im.resize((480, 640))
    det = cv2.FaceDetectorYN.create(MODEL, "", small.size, 0.6)
    _, fs = det.detect(cv2.cvtColor(np.asarray(small), cv2.COLOR_RGB2BGR))
    if fs is None or not len(fs):
        return None
    x, y, w, h = max(fs, key=lambda f: f[2] * f[3])[:4]
    return (x + w / 2) / 480, (y + h / 2) / 640, h / 640


def box(im, f, target):
    W, H = im.size
    cx, cy, fh = f
    wh = min(H, H * fh / target)
    ww = wh * 3 / 4
    left = min(max(cx * W - ww / 2, 0), W - ww)
    top = min(max(cy * H - 0.44 * wh, 0), H - wh)
    return [round(left), round(top), round(left + ww), round(top + wh)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", default=RUN)
    ap.add_argument("--mode", default="stills")
    ap.add_argument("--min", type=float, default=0.31)
    ap.add_argument("--target", type=float, default=0.36)
    ap.add_argument("--apply", action="store_true")
    a = ap.parse_args()
    manifest = json.load(open(os.path.join(a.run, "manifest.json")))
    zpath = os.path.join(a.run, "zoom.json")
    done = json.load(open(zpath)) if os.path.exists(zpath) else {}
    todo = []
    for name, v in manifest.items():
        if a.mode != "all" and v["mode"] != a.mode:
            continue
        for k, path in enumerate(v["files"], 1):
            if f"{name}/{k}" in done:
                continue
            im = Image.open(path).convert("RGB")
            f = face(im)
            if f and f[2] < a.min:
                todo.append((name, k, path, im, f, box(im, f, a.target)))
    print(f"{len(todo)} candidates below face height {a.min}")
    if not todo:
        return
    sheet = Image.new("RGB", (8 * 150, ((len(todo) + 3) // 4) * 200), "black")
    for i, (name, k, path, im, f, b) in enumerate(todo):
        x, y = (i % 4) * 300, (i // 4) * 200
        sheet.paste(im.resize((150, 200)), (x, y))
        sheet.paste(im.crop(b).resize((150, 200)), (x + 150, y))
    sp = os.path.join(a.run, "zoom-sheet.jpg")
    sheet.save(sp, quality=85)
    print("sheet", sp, " ".join(f"{n}/{k}" for n, k, *_ in todo))
    if not a.apply:
        return
    for name, k, path, im, f, b in todo:
        keep = os.path.join(a.run, "replaced", "zoom", name)
        os.makedirs(keep, exist_ok=True)
        shutil.copy(path, os.path.join(keep, f"{k}.png"))
        im.crop(b).resize(im.size, Image.LANCZOS).save(path)
        done[f"{name}/{k}"] = {"box": b, "face_height": round(float(f[2]), 3), "original": os.path.join(keep, f"{k}.png")}
    json.dump(done, open(zpath, "w"), ensure_ascii=False, indent=1)
    print(f"zoomed {len(todo)}; boxes in {zpath}")


if __name__ == "__main__":
    main()
