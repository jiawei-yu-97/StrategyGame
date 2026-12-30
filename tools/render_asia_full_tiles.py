"""Render every cell of an East Asia save as overlapping 42x36 terrain tiles.

Usage: python tools/render_asia_full_tiles.py SAVE OUTPUT_DIRECTORY [WORKERS]
Requires PLAYWRIGHT_PACKAGE and the art dependencies described in tools/art/README.md.
"""
import concurrent.futures
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools' / 'art'))
from PIL import Image
import numpy as np
from scipy import ndimage
import asia_water

source = Path(sys.argv[1]).resolve()
out = Path(sys.argv[2]).resolve()
workers = int(sys.argv[3]) if len(sys.argv) > 3 else 3
save = json.loads(source.read_text(encoding='utf8'))
n, m = save['n'], save['m']
out.mkdir(parents=True, exist_ok=True)
jobs = [(x, y, min(64,n-x), min(64,m-y)) for y in range(0,m,64) for x in range(0,n,64)]

def render(job):
    x,y,w,h = job
    left,top=max(0,x-2),max(0,y-2)
    right,bottom=min(n,x+w+2),min(m,y+h+2)
    temp=out / f'.{y:04d}-{x:04d}.png'
    target=out / f'{y:04d}-{x:04d}.webp'
    subprocess.run(['node',str(ROOT/'tools/render_asia_game.cjs'),'--tile','--master','--art',str(source),str(temp),str(left),str(top),str(right-left),str(bottom-top)],check=True,stdout=subprocess.DEVNULL)
    grid=json.loads(Path(str(temp)+'.json').read_text(encoding='utf8'))
    image=Image.open(temp).convert('RGB')
    mask=asia_water.mask(image.size, **grid)
    alpha=np.clip((ndimage.gaussian_filter(mask,9)-.40)*5,0,1)[:,:,None]
    land=np.asarray(image, dtype=np.float32)
    xx=np.arange(image.width,dtype=np.float32)[None,:]+left*42
    yy=np.arange(image.height,dtype=np.float32)[:,None]+top*36
    variation=(np.sin(xx*.017+yy*.009)+np.sin(xx*.006-yy*.013))*1.8
    water=np.array([25,121,150],dtype=np.float32)+variation[:,:,None]
    image=Image.fromarray(np.uint8(np.clip(land*(1-alpha)+water*alpha,0,255)))
    box=((x-left)*42,(y-top)*36,(x-left+w)*42,(y-top+h)*36+(18 if y+h==m else 0))
    image.crop(box).save(target,'WEBP',quality=92,method=4)
    temp.unlink()
    Path(str(temp)+'.json').unlink()
    return {'file':target.name,'left':x,'top':y,'n':w,'m':h,'width':w*42,'height':h*36+(18 if y+h==m else 0),'water_cells':len(grid['waters'])}

with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
    results=[]
    futures={pool.submit(render,job):job for job in jobs}
    for future in concurrent.futures.as_completed(futures):
        results.append(future.result())
        print(f'{len(results)}/{len(jobs)} {results[-1]["file"]}',flush=True)
manifest={'source_sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'n':n,'m':m,'cell_width':42,'cell_height':36,'tiles':sorted(results,key=lambda a:(a['top'],a['left']))}
(out/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8')
