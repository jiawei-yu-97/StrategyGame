#!/usr/bin/env python3
"""Install the officer portraits Charlie picked on pick_ui.py.

For every officer in <run>/manifest.json:
- uses the real pick from <run>/choices.json if present, else candidate 1 (a default),
- writes <assets>/<name>.jpg: a 272×272 head crop, which is what the game shows. The face is found with
  YuNet (tools/art/models/yunet.onnx, OpenCV); the square is 2.3 face heights wide, centred on the face
  and shifted up so the headwear and chin both fit. Without a detected face it falls back to the top
  square of the image. Needs OpenCV (the Technical venv python has it).
- copies the full 3:4 image to <final>/<name>.png for the officer card.
It prints how many officers got a real pick and how many got the default.
The old portraits stay in ~/Documents/Personal/ArtAssets/production-v0.4/assets/portraits (checked before
writing). Nothing is deleted.

Usage: python3 tools/art/install_portraits.py [--run DIR] [--assets DIR] [--final DIR]
Defaults: --run ~/Documents/Personal/ArtAssets/portraits-v1, --assets <repo>/assets/portraits, --final <run>/final
"""
import argparse
import json
import os
import shutil
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
RUN = os.path.expanduser("~/Documents/Personal/ArtAssets/portraits-v1")
BACKUP = os.path.expanduser("~/Documents/Personal/ArtAssets/production-v0.4/assets/portraits")
SIZE = 272


MODEL = os.path.join(HERE, "models", "yunet.onnx")


def face_box(im):
    """Largest face (x, y, w, h) in image pixels, or None."""
    import cv2
    import numpy as np
    scale = 640 / max(im.size)
    small = im.resize((round(im.width * scale), round(im.height * scale)))
    det = cv2.FaceDetectorYN.create(MODEL, "", small.size, 0.6)
    _, faces = det.detect(cv2.cvtColor(np.asarray(small), cv2.COLOR_RGB2BGR))
    if faces is None or not len(faces):
        return None
    x, y, fw, fh = max(faces, key=lambda f: f[2] * f[3])[:4]
    return x / scale, y / scale, fw / scale, fh / scale


def crop_head(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    f = face_box(im)
    if f is None:
        side = min(w, h)
        left, top = (w - side) // 2, 0
    else:
        x, y, fw, fh = f
        side = min(w, h, 2.3 * fh)
        left = min(max(x + fw / 2 - side / 2, 0), w - side)
        top = min(max(y + fh * 0.45 - side / 2, 0), h - side)
    return im.crop((round(left), round(top), round(left + side), round(top + side))).resize((SIZE, SIZE), Image.LANCZOS)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", default=RUN)
    ap.add_argument("--assets", default=os.path.join(REPO, "assets", "portraits"))
    ap.add_argument("--final", default=None)
    a = ap.parse_args()
    final = a.final or os.path.join(a.run, "final")
    manifest = json.load(open(os.path.join(a.run, "manifest.json")))
    choices_path = os.path.join(a.run, "choices.json")
    choices = json.load(open(choices_path)) if os.path.exists(choices_path) else {}
    if not os.path.isdir(BACKUP) or len(os.listdir(BACKUP)) < 1:
        sys.exit(f"backup missing: {BACKUP}; refusing to overwrite portraits")
    os.makedirs(a.assets, exist_ok=True)
    os.makedirs(final, exist_ok=True)
    bad = [n for n in choices if n not in manifest]
    if bad:
        sys.exit(f"choices for officers not in manifest: {bad[:5]}")
    picked = defaults = 0
    for name in manifest:
        if name in choices:
            k = choices[name]
            picked += 1
        else:
            k = 1
            defaults += 1
        src = manifest[name]["files"][int(k) - 1]
        if not os.path.exists(src):
            sys.exit(f"missing candidate: {src}")
        crop_head(src).save(os.path.join(a.assets, f"{name}.jpg"), quality=90)
        shutil.copyfile(src, os.path.join(final, f"{name}.png"))
    print(f"installed {len(manifest)} portraits to {a.assets}: {picked} real picks, "
          f"{defaults} default (candidate 1); full images in {final}")


if __name__ == "__main__":
    main()
