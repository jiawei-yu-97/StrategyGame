"""Verify natural low-ground connectivity against historical corridors, independently of game roads.
Run at repo root with Playwright and Chrome. Coordinates are approximate control points, not a survey.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright

# https://www.htq.gov.cn/hzshtqzf/zjht/lswh/201004/b3532f0f77b3420a8a772d419a16684c.shtml
# https://www.htq.gov.cn/hzshtqzf/zjht/lswh/202104/ad1c853e723f40e68b72aa961214665e.shtml
if __name__=='__main__':
 with sync_playwright() as pw:
  b=pw.chromium.launch(channel='chrome')
  p=b.new_page()
  p.on('pageerror',lambda e: print(e))
  p.goto((Path(__file__).resolve().parents[1]/'editor.html').as_uri())
  p.wait_for_function('grid && grid.n===64')
  for n,m in [(64,66),(128,133)]:
   for name in p.evaluate("Object.keys(Corridors.roads)"):
    for radius in (15,25):
     print(n,name,radius,p.evaluate('([name,n,m,r])=>Corridors.assess(Corridors.roads[name],make(region,n,m),r)',[name,n,m,radius]),flush=True)
  b.close()
