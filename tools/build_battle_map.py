"""Compile an editor map into battle data and its rendered terrain image.

Usage: build_battle_map.py [map] [outdir]
Default outdir is maps/ (writes <stem>.webp and <stem>.js). When outdir is given, the
script also writes <stem>.cells.json: one [z, land, cover, water, access, edited, class]
entry per cell, which tools/art/render_map.py hashes to find the changed map tiles.
"""
from pathlib import Path
import sys, json, base64
root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'dist/lib'))
from playwright.sync_api import sync_playwright

source = Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'qinchuan-10km-v2.map'
source = source.resolve()
if not all(c.isalnum() or c in '-_.' for c in source.stem):
    raise ValueError('地图文件名请使用汉字、字母、数字、点、短横线或下划线')
data = json.loads(source.read_text(encoding='utf-8'))
out = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else root / 'maps'
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome')
    page = browser.new_page()
    page.goto((root / 'editor.html').as_uri())
    page.wait_for_function('grid && grid.n')
    result = page.evaluate('''async f => {
      await importMap(f, 'battle map');
      $('layer').selectedIndex=7; render();
      const land=grid.cells.map((raw,k)=>{
        const c=grid.edits[k]||raw;
        return grid.waters[k]?'水域':!canEnter(k,c)?'险峰':c.land===4?'草地':c.land===5?'戈壁':c.land>=2?'山地':c.land===1?'丘陵':c.cover===0?'林地':'平原';
      });
      const sites=grid.sites.map(s=>({name:s.key||s.name,displayName:s.name,type:s.type,x:s.x,y:s.y,tiles:Atlas.footprint(s,grid).map(p=>p[0])}));
      const labels=grid.mapNames.map(p=>({name:p.text,i:hit((p.lon-103)*360,(35-p.lat)*360)})).filter(p=>p.i>=0);
      const [x,y,r,b]=grid.bounds, image=document.createElement('canvas');
      image.width=r-x;image.height=b-y;
      image.getContext('2d').drawImage(sc.canvas,-x,-y);
      for(const [key,c] of Object.entries(grid.edits)){
        const k=+key, col=k%grid.n, row=Math.floor(k/grid.n);
        paintCell(col*grid.dx,(row+(col&1)/2)*grid.dy,grid.dx,grid.dy,c,true,image.getContext('2d'));
      }
      const cells=grid.cells.map((raw,k)=>{const c=grid.edits[k]||raw;return [c.z,c.land,c.cover,grid.waters[k]?1:0,grid.access[k]??-1,grid.edits[k]?1:0]});
      return {n:grid.n,m:grid.m,sites,labels,land,cells,credits:f.credits,image:image.toDataURL('image/webp',.92)};
    }''', data)
    browser.close()
image = result.pop('image').split(',',1)[1]
cells = result.pop('cells')
(out / (source.stem + '.webp')).write_bytes(base64.b64decode(image))
result['background'] = 'maps/' + source.stem + '.webp'
(out / (source.stem + '.js')).write_text('const battleMap='+json.dumps(result,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf-8')
if len(sys.argv) > 2:
    cells = [c + [result['land'][i]] for i, c in enumerate(cells)]
    (out / (source.stem + '.cells.json')).write_text(json.dumps(cells, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(f"{source.name}: {result['n']}x{result['m']}, {len(result['sites'])} sites, {len(result['labels'])} labels")
