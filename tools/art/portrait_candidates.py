#!/usr/bin/env python3
"""Three portrait candidates per officer, one from each chosen 94版 still.

Workflow (Charlie, 2026-12-22):
1. still_search.py: Bing "94版三国演义 <name>", top 15 images, contact sheet.
0. plan_ui.py: Charlie marks each officer "stills" or "direct" (with a prompt) -> plan.json.
2. For "stills" officers the agent drops images that are not the actor in the role and picks
   the 3 best stills (picks.json: {"<name>": ["05", "10", "04"]}).
   "direct" officers get 3 text-only candidates from their plan.json prompt.
3. For each still: edit c (repaint, keep the face) then edit "free" (三国志11 look and calm
   expression, natural head angle and gaze kept). Prompts are read from prompts.jsonl
   (assets portrait-S8c-zhuge and portrait-S10-free-combined) so they stay identical.
4. Charlie picks one of the 3 on the review page.

Usage: python3 tools/art/portrait_candidates.py <stills_dir> <picks.json> <out_dir> [plan.json]
"""
import json
import os
import shutil
import subprocess
import sys

TAG = os.environ.get("ART_TAG", "S12")  # asset-id prefix in prompts.jsonl, e.g. S17-haiku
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
ETHNIC = (" He is a Han Chinese man of the late Eastern Han: keep the East Asian face of the actor in the reference and a natural"
          " East Asian skin tone (warm yellow-beige, sunburnt bronze at most); never darken the skin. Painted portrait, not a photo.")
# Framing (Charlie, 2026-12-23): some candidates (曹操) were too zoomed out.
FRAMING = (" Frame a close head-and-shoulders portrait: the head, with its hat or helmet, fills about half of the"
           " image height, the top of the headwear near the top edge, cut at the upper chest; no waist, hands or arms.")
C = logged("portrait-S8c-zhuge") + BEARD + ETHNIC
FREE = logged("portrait-S10-free-combined") + BEARD + ETHNIC + FRAMING


def gen(asset, prompt, ref=None):
    cmd = [sys.executable, os.path.join(HERE, "gen.py"), asset, prompt, "--aspect", "3:4"] + (["--ref", ref] if ref else [])
    r = subprocess.run(cmd, capture_output=True, text=True).stdout.strip()
    return r if r.startswith("/") else None


def job(args):
    stills, out, name, sid = args
    base = os.path.join(out, f"{name}-{sid}")
    if isinstance(sid, tuple):  # direct: ("direct", k, prompt)
        _, k, prompt = sid
        base = os.path.join(out, f"{name}-direct{k}")
        if not os.path.exists(base + "-free.png"):
            f = gen(f"portrait-{TAG}-direct-{name}-{k}", prompt)
            if not f:
                return base + " FAILED direct"
            shutil.copy(f, base + "-free.png")
        return base
    if os.path.exists(base + "-free.png"):
        return base
    c = gen(f"portrait-{TAG}-c-{name}-{sid}", C, os.path.join(stills, name, f"{sid}.png"))
    if not c:
        return base + " FAILED c"
    shutil.copy(c, base + "-c.png")
    f = gen(f"portrait-{TAG}-free-{name}-{sid}", FREE, base + "-c.png")
    if not f:
        return base + " FAILED free"
    shutil.copy(f, base + "-free.png")
    return base


def main():
    stills, picks, out = sys.argv[1:4]
    os.makedirs(out, exist_ok=True)
    p = json.load(open(picks)) if os.path.exists(picks) else {}
    plan = json.load(open(sys.argv[4])) if len(sys.argv) > 4 else {}
    jobs = [(stills, out, n, s) for n, v in p.items() if plan.get(n, {}).get("mode", "stills") == "stills"
            for s in (v["stills"] if isinstance(v, dict) else v)]
    jobs += [(stills, out, n, ("direct", k, v["prompt"])) for n, v in plan.items() if v.get("mode") == "direct" for k in (1, 2, 3)]
    with ThreadPoolExecutor(8) as ex:
        for r in ex.map(job, jobs):
            print(r)


if __name__ == "__main__":
    main()
