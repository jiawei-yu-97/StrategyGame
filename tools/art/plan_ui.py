#!/usr/bin/env python3
"""First pass: Charlie chooses, per officer, the still method or direct generation.

Shows each officer's top-15 Bing results (from still_search.py) so the choice is quick.
Still method: the agent later picks 3 stills and runs portrait_candidates.py.
Direct: no stills; 3 text-only candidates from the prompt in the box (editable).
"保存" writes ArtAssets/stills/plan.json through this local server.

Usage: python3 tools/art/plan_ui.py <name> [<name> ...]    then open http://127.0.0.1:8741/
"""
import html
import json
import os
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler, HTTPServer

STILLS = os.path.expanduser("~/Documents/Personal/ArtAssets/stills")
PLAN = os.path.join(STILLS, "plan.json")

# Direct prompt = frame + 三国志11 style + calm expression + facial-hair rule + the officer's look.
DIRECT = ("Character portrait for a Three Kingdoms strategy game officer card, 3:4 vertical, head and upper chest, "
          "facing roughly toward the viewer, one person only, no text. Style: Koei's Romance of the Three Kingdoms XI "
          "(三国志11) officer portrait: crisp detailed digital painting with firm brush strokes, strong warm highlight on "
          "the face, deep cool shadows, rich saturated costume colours, soft cloudy painted background in muted "
          "blue-violet and warm brown. Calm, composed expression, mouth closed. Facial hair exactly as described below; "
          "if none is described, clean-shaven. Character: ")
LOOKS = {
    "魏延": "Wei Yan, a Shu-Han general, about 40: tall and powerful, a dark reddish face (面如重枣) with bright fierce eyes "
            "(目若朗星), thick eyebrows, a short full black beard, a bronze helmet with a red plume, red-trimmed lamellar armour. Proud and bold.",
    "张辽": "Zhang Liao, a Wei general, about 45: a strong square face, steady stern eyes, a neat short black beard and moustache, "
            "a dark iron helmet, dark blue cloth over iron lamellar armour. Disciplined and fearless.",
}


def page(names):
    plan = json.load(open(PLAN)) if os.path.exists(PLAN) else {}
    h = ['<!doctype html><meta charset=utf-8><title>第一步：选择生成方式</title><style>'
         'body{margin:0;background:#1b1512;color:#eadcc0;font:14px/1.6 "PingFang SC",sans-serif}'
         'header{position:sticky;top:0;background:#2b1d14;border-bottom:2px solid #b8913f;padding:10px 24px;display:flex;gap:14px;align-items:center;z-index:2}'
         'h1{font:600 20px "Songti SC",serif;margin:0}button{background:#b8913f;color:#2b1d14;border:0;padding:6px 16px;font-weight:700;cursor:pointer}'
         'section{padding:12px 24px;border-bottom:1px solid #4a3a26}h2{font:600 18px "Songti SC",serif;margin:0 0 6px}'
         'label{margin-right:18px;cursor:pointer}textarea{width:100%;height:120px;background:#120d0a;color:#eadcc0;border:1px solid #6b5432;margin-top:6px}'
         '.g{display:grid;grid-template-columns:repeat(15,1fr);gap:4px;margin-top:8px}.g img{width:100%;height:90px;object-fit:cover}'
         '</style><header><h1>每个人物选一种生成方式</h1><button onclick=save()>保存</button><span id=msg></span></header>']
    for n in names:
        mode = plan.get(n, {}).get("mode", "stills")
        prompt = plan.get(n, {}).get("prompt") or DIRECT + LOOKS.get(n, f"{n}: <describe face, beard, headwear, costume>")
        imgs = "".join(f'<img src="/img/{n}/{i:02d}.png" onerror="this.style.visibility=\'hidden\'">' for i in range(1, 16))
        h.append(f'<section data-n="{html.escape(n)}"><h2>{html.escape(n)}</h2>'
                 f'<label><input type=radio name="m-{n}" value=stills {"checked" if mode == "stills" else ""} onchange=t(this)> 剧照流程（94版剧照 → 3 个候选）</label>'
                 f'<label><input type=radio name="m-{n}" value=direct {"checked" if mode == "direct" else ""} onchange=t(this)> 直接生成（只用提示词 → 3 个候选）</label>'
                 f'<textarea {"hidden" if mode == "stills" else ""}>{html.escape(prompt)}</textarea>'
                 f'<div class=g>{imgs}</div></section>')
    h.append('<script>function t(r){r.closest("section").querySelector("textarea").hidden=r.value!=="direct"}'
             'function save(){const o={};document.querySelectorAll("section").forEach(s=>{const m=s.querySelector("input:checked").value;'
             'o[s.dataset.n]=m==="direct"?{mode:m,prompt:s.querySelector("textarea").value}:{mode:m}});'
             'fetch("/save",{method:"POST",body:JSON.stringify(o)}).then(r=>r.text()).then(x=>msg.textContent=x)}</script>')
    return "".join(h)


class H(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith("/img/"):
            p = os.path.join(STILLS, *[urllib.parse.unquote(x) for x in self.path[5:].split("/")])
            if os.path.exists(p):
                self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.end_headers()
                self.wfile.write(open(p, "rb").read())
                return
            self.send_error(404)
            return
        body = page(self.server.names).encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        plan = json.load(open(PLAN)) if os.path.exists(PLAN) else {}
        plan.update(data)
        json.dump(plan, open(PLAN, "w"), ensure_ascii=False, indent=1)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(f"已保存 {len(data)} 个人物到 plan.json".encode())

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    s = HTTPServer(("127.0.0.1", 8741), H)
    s.names = sys.argv[1:]
    print("http://127.0.0.1:8741/")
    s.serve_forever()
