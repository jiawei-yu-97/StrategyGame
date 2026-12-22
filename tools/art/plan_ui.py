#!/usr/bin/env python3
"""First pass: a sheet of officer names; Charlie marks each one 查图生成 or 自动生成.

No image search happens here. 查图生成 (stills): the agent later searches 94版 stills, picks 3
and runs portrait_candidates.py. 自动生成 (direct): the agent writes 3 different Chinese
prompts and generates 3 text-only candidates. "保存" writes ArtAssets/stills/plan.json.

Usage: python3 tools/art/plan_ui.py <name> [<name> ...]    then open http://127.0.0.1:8741/
"""
import html
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer

STILLS = os.path.expanduser("~/Documents/Personal/ArtAssets/stills")
PLAN = os.path.join(STILLS, "plan.json")

def page(names):
    plan = json.load(open(PLAN)) if os.path.exists(PLAN) else {}
    h = ['<!doctype html><meta charset=utf-8><title>第一步：选择生成方式</title><style>'
         'body{margin:0;background:#1b1512;color:#eadcc0;font:14px/1.6 "PingFang SC",sans-serif}'
         'header{position:sticky;top:0;background:#2b1d14;border-bottom:2px solid #b8913f;padding:10px 24px;display:flex;gap:14px;align-items:center;z-index:2}'
         'h1{font:600 20px "Songti SC",serif;margin:0}button{background:#b8913f;color:#2b1d14;border:0;padding:6px 16px;font-weight:700;cursor:pointer}'
         'table{margin:16px 24px;border-collapse:collapse}td{padding:6px 18px;border-bottom:1px solid #4a3a26}td.n{font:600 17px "Songti SC",serif}'
         'label{cursor:pointer}'
         '</style><header><h1>每个人物选一种生成方式</h1><button onclick=save()>保存</button><span id=msg></span></header>']
    h.append('<table>')
    for n in names:
        mode = plan.get(n, {}).get("mode", "stills")
        h.append(f'<tr data-n="{html.escape(n)}"><td class=n>{html.escape(n)}</td>'
                 f'<td><label><input type=radio name="m-{n}" value=stills {"checked" if mode == "stills" else ""}> 查图生成</label></td>'
                 f'<td><label><input type=radio name="m-{n}" value=direct {"checked" if mode == "direct" else ""}> 自动生成</label></td></tr>')
    h.append('</table>')
    h.append('<script>function save(){const o={};document.querySelectorAll("tr[data-n]").forEach(s=>{o[s.dataset.n]={mode:s.querySelector("input:checked").value}});'
             'fetch("/save",{method:"POST",body:JSON.stringify(o)}).then(r=>r.text()).then(x=>msg.textContent=x)}</script>')
    return "".join(h)


class H(BaseHTTPRequestHandler):
    def do_GET(self):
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
