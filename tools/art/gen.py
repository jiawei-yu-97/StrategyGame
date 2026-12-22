#!/usr/bin/env python3
"""Generate one AI art asset and record how it was made.

Every call appends one JSON line to tools/art/prompts.jsonl: asset id, prompt,
reference images, model, aspect, resolution, output file and timestamp, so any
asset can be regenerated later. Raw outputs go to ARTASSETS/L3A-dev/raw/.

Usage:
  python3 tools/art/gen.py <asset_id> "<prompt>" [--ref img ...] [--aspect 1:1] [--res 2K]
"""
import argparse
import datetime
import glob
import json
import os
import shutil
import subprocess
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
LOG = os.path.join(HERE, "prompts.jsonl")
GEN = os.path.expanduser("~/.agents/skills/util-image-gen/scripts/generate_image.py")
RAW = os.path.expanduser("~/Documents/Personal/ArtAssets/L3A-dev/raw")
MODEL = "gemini-3.1-flash-image"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("asset")
    ap.add_argument("prompt")
    ap.add_argument("--ref", nargs="*", default=[])
    ap.add_argument("--aspect", default="1:1")
    ap.add_argument("--res", default="2K")
    a = ap.parse_args()
    os.makedirs(RAW, exist_ok=True)
    tmp = tempfile.mkdtemp()
    cmd = ["gia", "python", GEN, a.prompt, "--aspect", a.aspect, "--resolution", a.res, "--output", tmp]
    for r in a.ref:
        cmd += ["--reference", r]
    run = subprocess.run(cmd, capture_output=True, text=True)
    files = glob.glob(os.path.join(tmp, "*"))
    out = None
    if files:
        out = os.path.join(RAW, a.asset + os.path.splitext(files[0])[1])
        shutil.move(files[0], out)
    with open(LOG, "a") as f:
        f.write(json.dumps({
            "asset": a.asset, "time": datetime.datetime.now().isoformat(timespec="seconds"),
            "model": MODEL, "aspect": a.aspect, "resolution": a.res,
            "references": [os.path.relpath(r, os.path.dirname(os.path.dirname(HERE))) if r.startswith(os.path.dirname(os.path.dirname(HERE))) else r for r in a.ref],
            "prompt": a.prompt, "output": out, "ok": bool(out),
        }, ensure_ascii=False) + "\n")
    print(out or ("FAILED " + run.stdout[-300:] + run.stderr[-300:]))


if __name__ == "__main__":
    main()
