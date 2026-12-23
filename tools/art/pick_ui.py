#!/usr/bin/env python3
"""Pick page: Charlie chooses one of the 3 portrait candidates per officer.

Reads <run>/manifest.json (written after the batch run: {name: {"faction", "mode", "files": [3 paths],
"sources": [...]}}), shows each officer's 3 candidates side by side, grouped by faction (蜀 魏 吴 群 汉,
then the others). Click a candidate to select it (brass border). 保存 writes <run>/choices.json
{name: 1|2|3} with real picks only. Earlier choices are shown again on reload.
An officer with no real pick shows candidate 1 as the default (dimmer border, 默认 mark); it is not saved.
Each row carries a tag: 剧照 (mode stills) or prompt (mode direct). Each image shows its own source:
剧照 NN for a still, or prompt for a generated candidate (also for prompt top-ups on stills officers).

Usage: python3 tools/art/pick_ui.py [run_dir]    then open http://127.0.0.1:8742/
Default run_dir: ~/Documents/Personal/ArtAssets/portraits-v1
"""
import html
import json
import os
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler, HTTPServer

RUN = os.path.expanduser("~/Documents/Personal/ArtAssets/portraits-v1")
FACTION_ORDER = ["蜀", "魏", "吴", "群", "汉"]


def load(path, default):
    return json.load(open(path)) if os.path.exists(path) else default


def ordered_names(manifest):
    names = list(manifest)
    seen = []
    for f in FACTION_ORDER:
        seen += [n for n in names if manifest[n]["faction"] == f]
    seen += [n for n in names if manifest[n]["faction"] not in FACTION_ORDER]
    return seen


def source_label(s):
    """'still 05' -> '剧照 05'; 'direct' and 'direct top-up' -> 'prompt'."""
    parts = s.split()
    if len(parts) == 2 and parts[0] == "still":
        return "剧照 " + parts[1]
    return "prompt"


def page(run):
    manifest = load(os.path.join(run, "manifest.json"), {})
    choices = load(os.path.join(run, "choices.json"), {})
    h = ['<!doctype html><meta charset=utf-8><title>选择武将头像</title><style>'
         'body{margin:0;background:#1b1512;color:#eadcc0;font:14px/1.6 "PingFang SC",sans-serif}'
         'header{position:sticky;top:0;background:#2b1d14;border-bottom:2px solid #b8913f;padding:10px 24px;display:flex;gap:14px;align-items:center;z-index:2}'
         'h1{font:600 20px "Songti SC",serif;margin:0}button{background:#b8913f;color:#2b1d14;border:0;padding:6px 16px;font-weight:700;cursor:pointer}'
         '.grp{font:600 18px "Songti SC",serif;color:#e2c182;margin:22px 24px 6px}'
         '.row{display:flex;gap:18px;align-items:flex-start;margin:0 24px 16px;padding-bottom:12px;border-bottom:1px solid #4a3a26}'
         '.nm{font:600 17px "Songti SC",serif;width:110px;padding-top:6px}'
         '.cand{width:220px;cursor:pointer;text-align:center}'
         '.cand img{width:220px;display:block;border:3px solid transparent;background:#000}'
         '.cand.on img{border-color:#b8913f;box-shadow:0 0 0 2px #e2c182}'
         '.cand.def img{border-color:#4a3a26;opacity:.7}'
         '.cand small{color:#a8977a;font-size:12px}'
         '.dtag{display:none;color:#8c7a58;font-weight:600}.cand.def .dtag{display:inline}'
         '.tag{display:inline-block;margin-top:4px;padding:0 6px;border:1px solid #b8913f;color:#e2c182;font:12px/1.6 "PingFang SC",sans-serif;font-weight:400}'
         '</style>'
         '<header><h1>每个武将选一张头像</h1><button onclick=save()>保存</button>'
         f'<span id=cnt></span><span id=msg></span></header>']
    last = None
    names = ordered_names(manifest)
    for n in names:
        f = manifest[n]["faction"]
        if f != last:
            last = f
            h.append(f'<div class=grp>{html.escape(f)}</div>')
        sel = choices.get(n)
        mode_tag = "剧照" if manifest[n].get("mode") == "stills" else "prompt"
        h.append(f'<div class=row data-n="{html.escape(n)}"><div class=nm>{html.escape(n)}'
                 f'<br><span class=tag>{mode_tag}</span></div>')
        for k in (1, 2, 3):
            src = manifest[n].get("sources", [])
            label = source_label(src[k - 1]) if k - 1 < len(src) else ""
            url = "/img?n=" + urllib.parse.quote(n) + f"&k={k}"
            if sel == k:
                cls = " on"
            elif sel is None and k == 1:
                cls = " def"
            else:
                cls = ""
            dflt = '<span class=dtag> · 默认</span>' if cls == " def" else ""
            h.append(f'<div class="cand{cls}" data-k="{k}" onclick="pick(this)"><img src="{url}" loading=lazy>'
                     f'<small>{k} · {html.escape(label)}{dflt}</small></div>')
        h.append('</div>')
    h.append('<script>'
             'function refresh(){let p=0,d=0;document.querySelectorAll(".row").forEach(r=>{if(r.querySelector(".on"))p++;else d++});'
             'cnt.textContent="已选 "+p+" · 默认 "+d}'
             'function pick(el){const row=el.parentElement;row.querySelectorAll(".cand").forEach(x=>x.classList.remove("on","def"));el.classList.add("on");refresh()}'
             'function save(){const o={};document.querySelectorAll(".row").forEach(r=>{const on=r.querySelector(".on");'
             'if(on)o[r.dataset.n]=+on.dataset.k});'
             'fetch("/save",{method:"POST",body:JSON.stringify(o)}).then(r=>r.text()).then(x=>msg.textContent=x)}'
             'refresh()</script>')
    return "".join(h)


class H(BaseHTTPRequestHandler):
    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        if url.path == "/":
            body = page(self.server.run).encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(body)
            return
        if url.path == "/img":
            q = urllib.parse.parse_qs(url.query)
            manifest = load(os.path.join(self.server.run, "manifest.json"), {})
            n, k = q.get("n", [""])[0], q.get("k", [""])[0]
            if n not in manifest or k not in ("1", "2", "3"):
                self.send_error(404)
                return
            path = manifest[n]["files"][int(k) - 1]
            if not os.path.exists(path):
                self.send_error(404)
                return
            data = open(path, "rb").read()
            self.send_response(200)
            self.send_header("Content-Type", "image/png" if path.lower().endswith(".png") else "image/jpeg")
            self.end_headers()
            self.wfile.write(data)
            return
        self.send_error(404)

    def do_POST(self):
        if self.path != "/save":
            self.send_error(404)
            return
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        bad = [n for n, v in data.items() if v not in (1, 2, 3)]
        if bad:
            self.send_response(400)
            self.end_headers()
            self.wfile.write(f"不是 1, 2, 3 的选择: {bad[:5]}".encode())
            return
        path = os.path.join(self.server.run, "choices.json")
        choices = load(path, {})
        choices.update(data)
        json.dump(choices, open(path, "w"), ensure_ascii=False, indent=1)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(f"已保存，共 {len(choices)} 个选择".encode())

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    run = sys.argv[1] if len(sys.argv) > 1 else RUN
    s = HTTPServer(("127.0.0.1", 8742), H)
    s.run = run
    print("http://127.0.0.1:8742/")
    s.serve_forever()
