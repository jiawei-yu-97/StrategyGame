#!/usr/bin/env python3
"""Three portrait candidates per officer, one from each chosen 94版 still.

Workflow (Charlie, 2026-12-22):
1. still_search.py: Bing "94版三国演义 <name>", top 15 images, contact sheet.
2. Reviewer drops images that are not the actor in the role, then picks the 3 best stills
   (picks.json: {"<name>": {"actor": "...", "stills": ["05", "10", "04"], "note": "..."}}).
   If the role cannot be told apart, the officer gets no stills and falls back to text-only.
3. For each still: edit c (repaint, keep the face) then edit "free" (三国志11 look and calm
   expression, natural head angle and gaze kept). Prompts are read from prompts.jsonl
   (assets portrait-S8c-zhuge and portrait-S10-free-combined) so they stay identical.
4. Charlie picks one of the 3 on the review page.

Usage: python3 tools/art/portrait_candidates.py <stills_dir> <picks.json> <out_dir>
"""
import json
import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
LOG = os.path.join(HERE, "prompts.jsonl")


def logged(asset):
    for line in open(LOG):
        r = json.loads(line)
        if r["asset"] == asset:
            return r["prompt"]
    raise KeyError(asset)


# Facial hair rule (Charlie, 2026-12-22): the model added beards to clean-shaven stills.
BEARD = (" Facial hair must match the reference exactly: if he has no beard or moustache in the reference, keep him "
         "clean-shaven; never add, lengthen or thicken a beard or moustache.")
C = logged("portrait-S8c-zhuge") + BEARD
FREE = logged("portrait-S10-free-combined") + BEARD


def gen(asset, prompt, ref):
    r = subprocess.run([sys.executable, os.path.join(HERE, "gen.py"), asset, prompt, "--ref", ref, "--aspect", "3:4"],
                       capture_output=True, text=True).stdout.strip()
    return r if r.startswith("/") else None


def job(args):
    stills, out, name, sid = args
    base = os.path.join(out, f"{name}-{sid}")
    if os.path.exists(base + "-free.png"):
        return base
    c = gen(f"portrait-S12-c-{name}-{sid}", C, os.path.join(stills, name, f"{sid}.png"))
    if not c:
        return base + " FAILED c"
    shutil.copy(c, base + "-c.png")
    f = gen(f"portrait-S12-free-{name}-{sid}", FREE, base + "-c.png")
    if not f:
        return base + " FAILED free"
    shutil.copy(f, base + "-free.png")
    return base


def main():
    stills, picks, out = sys.argv[1:4]
    os.makedirs(out, exist_ok=True)
    p = json.load(open(picks))
    jobs = [(stills, out, n, s) for n, v in p.items() for s in v["stills"]]
    with ThreadPoolExecutor(8) as ex:
        for r in ex.map(job, jobs):
            print(r)


if __name__ == "__main__":
    main()
