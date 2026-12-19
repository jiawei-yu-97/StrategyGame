"""Rebuild the offline Qin-Chuan preset using the editor's real samplers (Playwright, Chrome)."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]


def build():
    places = json.loads((root/'tools/qinchuan_places.json').read_text(encoding='utf8'))
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome')
        page = browser.new_page()
        page.on('pageerror', lambda e: print(e))
        page.goto((root/'editor.html').as_uri())
        page.wait_for_function('grid && grid.n===64')
        preset = page.evaluate("""places=>{
          const g=grid;
          Routes.seed(g);
          const taken=new Set(), sites=[];
          for(const s of places){
            const x=(s.lon-103)*360/g.dx,y=(35-s.lat)*360/g.dy;
            const options=[];
            for(let i=Math.floor(x)-2;i<=Math.ceil(x)+2;i++)
              for(let j=Math.floor(y)-2;j<=Math.ceil(y)+2;j++){
                const city=s.type==='city';
                for(const offset of city?[0,.5]:[.5+(i&1)/2]){
                  const opt={...s,x:city?i:i+.5,y:j+offset};
                  let parts;
                  try{parts=Atlas.footprint(opt,g)}catch{continue}
                  if(parts.some(([k])=>taken.has(k)))continue;
                  const d=Math.hypot(x-opt.x,y-opt.y);
                  if(d>(city ? .85 : .8))continue;
                  const wet=parts.reduce((sum,[k,v])=>sum+(g.waters[k]?v:0),0);
                  options.push({opt,parts,cost:d+wet*.26});
                }
              }
            options.sort((a,b)=>a.cost-b.cost);
            const {opt,parts}=options[0];
            for(const [k] of parts)taken.add(k);
            sites.push(opt);
          }
          for(const name of new Set(Object.values(g.waters))){
            const left=new Set(Object.keys(g.waters).filter(k=>g.waters[k]===name).map(Number));
            const queue=[left.values().next().value];
            for(const k of queue)if(left.delete(k))for(const [j] of neighbors(k))queue.push(j);
            if(left.size)throw Error(name+'有独立水域段');
          }
          // Scenario only. Keep the historical reference coordinates and DEM intact.
          const pass=sites.find(s=>s.name==='大散关');
          pass.x-=2;pass.y-=1;
          Atlas.sites(g,sites);
          pass.note+=' 秦川剧本向西移两格、北移一格，扼守冀县通往长安的陆路。';
          const id=(x,y)=>y*g.n+x,gate=Atlas.footprint(pass,g)[0][0],access={};
          const valley=new Set(),west=new Set();
          for(const [key,name] of Object.entries(g.waters)){
            const k=+key,x=k%g.n,y=Math.floor(k/g.n);
            if(name==='嘉陵江'&&y<=30)valley.add(k);
            else if(name==='渭河'&&x<=35)west.add(k);
            else continue;
            delete g.waters[k];
          }
          Routes.maskSites(g,[]);
          function link(start,end,allowed){
            const queue=[start],prev=new Map([[start,null]]);
            for(const k of queue){
              if(k===end)break;
              for(const [j] of neighbors(k)){
                if(prev.has(j)||g.waters[j]||!allowed(j))continue;
                prev.set(j,k);queue.push(j);
              }
            }
            if(!prev.has(end))throw Error('古道断开 '+start+'-'+end);
            for(let k=end;k!==start;k=prev.get(k)){
              const j=prev.get(k);
              access[k]=access[j]=1;
            }
          }
          const jian=id(24,30),jia=id(25,29);
          link(jian,jia,()=>true);
          link(jia,gate,k=>valley.has(k)||k===id(35,7)||k===gate);
          link(id(22,3),gate,k=>west.has(k)||k===gate);
          link(gate,id(55,8),k=>k%g.n>=35&&Math.floor(k/g.n)<=10&&Math.floor(k/g.n)>=7);
          return {version:3,title:'秦川·六城五关',base:base.id,bounds:g.bounds,n:g.n,m:g.m,edits:{},
                  access,edges:{},streams:{},waters:g.waters,coveredWaters:g.coveredWaters,sites,credits:credits+' River geometry © OpenStreetMap contributors, ODbL 1.0 https://www.openstreetmap.org/copyright'};
        }""",places)
        browser.close()
    preset['mapNames']=json.loads((root/'tools/qinchuan_labels.json').read_text(encoding='utf8'))
    payload=json.dumps(preset,ensure_ascii=False,separators=(',',':'))
    (root/'qinchuan-10km.map').write_text(payload+'\n',encoding='utf8')
    (root/'qinchuan-map.js').write_text('window.QINCHUAN='+payload+';\n',encoding='utf8')
    print(len(preset['sites']),len(preset['waters']),len(payload.encode()))


if __name__=='__main__':
    build()
