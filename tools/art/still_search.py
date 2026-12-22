#!/usr/bin/env python3
"""Find 1994 CCTV 《三国演义》 stills for officers: Bing image search in Charlie's Chrome.

For each name: search "94版三国演义 <name>", take the top 15 results, download them, and
write a numbered contact sheet. A reviewer (person or agent) then removes images that do
not show the actor in the role and picks up to 3 stills (see tools/art/README.md).

curl and DuckDuckGo are blocked by bot checks, so the search runs through cli-chrome in one
background tab that this script opens and closes. Only the Bing page step uses the tab (about 3 s
per name, serial: parallel tabs in one Chrome returned empty results). Downloads and contact sheets
run in a thread pool, so names overlap.

Usage: python3 tools/art/still_search.py <outdir> <name> [<name> ...]
Writes <outdir>/<name>/NN.png, <outdir>/<name>/results.json (url, title) and <outdir>/<name>/sheet.jpg.
"""
import json
import os
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from PIL import Image, ImageDraw, ImageFont

CC = os.path.expanduser("~/.agents/skills/cli-chrome/bin/cli-chrome-macos-arm64")
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/131 Safari/537.36"
TOP = 15
JS = ("JSON.stringify([...document.querySelectorAll('a.iusc')].slice(0,%d).map(a=>{try{const m=JSON.parse(a.getAttribute('m'));"
      "return {url:m.murl,title:m.t||''}}catch(e){return null}}).filter(Boolean))" % TOP)


def cc(*args):
    out = subprocess.run([CC, *args, "--no-foreground", "--log-level", "off"], capture_output=True, text=True).stdout
    d = json.loads(out) if out.strip() else {}
    return d.get("result", d)


def sheet(d, items):
    font = ImageFont.truetype("/System/Library/Fonts/STHeiti Medium.ttc", 20)
    W, H = 240, 240
    s = Image.new("RGB", (5 * W, 3 * (H + 26)), "black")
    dr = ImageDraw.Draw(s)
    for i, it in enumerate(items):
        x, y = (i % 5) * W, (i // 5) * (H + 26)
        p = os.path.join(d, f"{i + 1:02d}.png")
        if os.path.exists(p):
            im = Image.open(p).convert("RGB")
            w, h = im.size
            im.thumbnail((W, H))
            s.paste(im, (x, y))
            dr.text((x + 3, y + H + 2), f"{i + 1:02d}  {w}x{h}", fill="yellow", font=font)
        else:
            dr.text((x + 3, y + H // 2), f"{i + 1:02d} failed", fill="red", font=font)
    s.save(os.path.join(d, "sheet.jpg"), quality=82)


def fetch(d, i, it):
    try:
        req = urllib.request.Request(it["url"], headers={"User-Agent": UA})
        data = urllib.request.urlopen(req, timeout=15).read()
        tmp = os.path.join(d, f"{i + 1:02d}.bin")
        open(tmp, "wb").write(data)
        Image.open(tmp).convert("RGB").save(os.path.join(d, f"{i + 1:02d}.png"))
        os.remove(tmp)
    except Exception as e:  # noqa: BLE001 - a failed download is shown on the sheet
        it["error"] = str(e)[:80]


def finish(pool, n, d, items):
    list(pool.map(lambda a: fetch(d, *a), enumerate(items)))
    json.dump(items, open(os.path.join(d, "results.json"), "w"), ensure_ascii=False, indent=1)
    sheet(d, items)
    print(n, len(items), "results", flush=True)


def search(tid, n):
    q = urllib.parse.quote(f"94版三国演义 {n}")
    for wait in (3, 6):  # one retry with a longer wait when the page returns nothing
        cc("tab", "open", "--tab-id", tid, "--url", f"https://www.bing.com/images/search?q={q}")
        time.sleep(wait)
        v = cc("tab", "eval", "--tab-id", tid, "--expression", JS)
        v = v.get("value", v) if isinstance(v, dict) else v
        try:
            items = json.loads(v) if isinstance(v, str) else v
        except ValueError:
            items = []
        items = [it for it in (items or []) if isinstance(it, dict) and it.get("url")]
        if items:
            return items
    return []


def main():
    out, names = sys.argv[1], sys.argv[2:]
    tab = cc("tab", "open", "--url", "about:blank")
    tid = str(tab.get("tabId") or tab.get("id") or tab.get("tab", {}).get("id"))
    jobs = []
    with ThreadPoolExecutor(16) as pool, ThreadPoolExecutor(4) as names_pool:
        try:
            for n in names:
                d = os.path.join(out, n)
                os.makedirs(d, exist_ok=True)
                jobs.append(names_pool.submit(finish, pool, n, d, search(tid, n)))
        finally:
            cc("tab", "close", "--tab-id", tid)
        for j in jobs:
            j.result()


if __name__ == "__main__":
    main()
