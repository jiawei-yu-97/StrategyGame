#!/usr/bin/env python3
"""Map render review page: regional terrain proposals and the class showcase, on 127.0.0.1:8743.

Writes ArtAssets/L3A-dev/map-review.html and serves ArtAssets/L3A-dev. Click a region image to switch
between the labelled and the unlabelled version.
Usage: python3 tools/art/map_review.py
"""
import functools
import json
import os
from http.server import HTTPServer, SimpleHTTPRequestHandler

HERE = os.path.dirname(os.path.abspath(__file__))
DEV = os.path.expanduser("~/Documents/Personal/ArtAssets/L3A-dev")


def page():
    regions = json.load(open(os.path.join(HERE, "regions.json")))["regions"]
    h = ['<!doctype html><meta charset=utf-8><title>地图渲染</title><style>'
         'body{margin:0;background:#1b1512;color:#eadcc0;font:15px/1.6 "PingFang SC",sans-serif}'
         'header{position:sticky;top:0;background:#2b1d14;border-bottom:2px solid #b8913f;padding:10px 24px;z-index:2}'
         'h1{font:600 22px "Songti SC",serif;margin:0}h2{font:600 19px "Songti SC",serif;color:#e2c182;margin:28px 24px 6px}'
         'nav a{color:#e2c182;margin-right:14px;text-decoration:none}p{margin:4px 24px;max-width:1100px;color:#cdbb9a}'
         'img.r{display:block;margin:6px 24px;max-width:calc(100% - 48px);border:1px solid #4a3a26;cursor:zoom-in}'
         '</style><header><h1>地图渲染 · 各地理区域的六种地形</h1><nav>']
    h += [f'<a href="#{r["id"]}">{r["zh"]}</a>' for r in regions]
    h.append('<a href="#base">底图</a><a href="#showcase">原画上的修改</a></nav></header>')
    h.append('<p>每张图由同一张合成底图生成：水域、平原、林地、丘陵、山地、险峰相邻排列，河流从险峰流入湖泊。'
             '点击图片切换有标注和无标注。</p>')
    for r in regions:
        i = r["id"]
        if not os.path.exists(os.path.join(DEV, "region-v2", f"{i}.png")):
            continue
        h.append(f'<h2 id="{i}">{r["zh"]}</h2><p>{r["summary"]}</p>'
                 f'<img class=r src="region-v2/{i}-labelled.jpg" data-a="region-v2/{i}-labelled.jpg" data-b="region-v2/{i}.png">')
    h.append('<h2 id="base">合成底图（生成前）</h2><img class=r src="region-v2/base-labelled.jpg" '
             'data-a="region-v2/base-labelled.jpg" data-b="region-v2/base.png">')
    h.append('<h2 id="showcase">在现有原画上修改格子（edit_map.py）</h2>'
             '<p>行：四个真实地点；列：原画和改成六种地形后的结果。</p><img class=r src="class-showcase/class-showcase.jpg">')
    h.append('<script>document.querySelectorAll("img[data-a]").forEach(i=>i.onclick=()=>{i.src=i.src.endsWith(i.dataset.a)?i.dataset.b:i.dataset.a})</script>')
    return "".join(h)


if __name__ == "__main__":
    open(os.path.join(DEV, "map-review.html"), "w").write(page())
    handler = functools.partial(SimpleHTTPRequestHandler, directory=DEV)
    print("http://127.0.0.1:8743/map-review.html")
    HTTPServer(("127.0.0.1", 8743), handler).serve_forever()
