'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const grid=require('../asia-grid.js');
const terrain=require('../asia-terrain.js');
const {applyRoutes}=require('./asia-route-protection.cjs');
const maps=require('node:path').join(__dirname,'../maps');
const file=fs.readdirSync(maps).find(name=>name.endsWith('V2.asia'));
assert.ok(file,'缺少 V2 地图');
const source=JSON.parse(fs.readFileSync(require('node:path').join(maps,file),'utf8'));
const original={...source.access};
const originalSites=JSON.stringify(source.sites);
const report=applyRoutes(source,grid,terrain,original);
assert.deepEqual(report.failed,[]);
assert.equal(JSON.stringify(source.sites),originalSites,'不得修改主图地点');
for(const [k,v] of Object.entries(original))assert.equal(source.access[k],v,'原标注变更 '+k);
const wet=k=>!!source.waters?.[k]||(source.edits?.[k]?.terrain??terrain.terrain[k])===5;
const links=new Set();
for(const site of source.sites){
 const shore=site.type==='city'?[site.k,...grid.neighbors(site.k)]:[site.k];
 for(const a of shore)for(const b of site.port?.waterTiles||[])
  if(grid.neighbors(a).includes(b))links.add(a+'-'+b);
}
function canStep(a,b){
 if(wet(a)===wet(b))return true;
 return links.has(wet(a)?b+'-'+a:a+'-'+b);
}
for(const route of report.routes)for(let i=0;i<route.tiles.length;i++){
 const k=route.tiles[i],t=source.edits?.[k]?.terrain??terrain.terrain[k];
 if(!wet(k))assert.equal(source.access[k]??(t===3?0:1),1,route.name+' 不可通行 '+k);
 else assert.equal(source.access[k],original[k],route.name+' 不得改写水域底层通行 '+k);
 if(i){
  const prev=route.tiles[i-1];
  assert.ok(grid.neighbors(prev).includes(k),route.name+' 格不相邻 '+k);
  assert.ok(canStep(prev,k),route.name+' 缺少港渡转换 '+k);
 }
}
const network=new Set(report.routes.flatMap(r=>r.tiles));
for(const site of source.sites)assert.ok(network.has(site.k),'地点未接入路网 '+site.name);
const queue=[source.sites.find(s=>s.id==='city:shu').k],seen=new Set(queue);
for(let i=0;i<queue.length;i++)for(const n of grid.neighbors(queue[i]))
 if(network.has(n)&&!seen.has(n)&&canStep(queue[i],n)){seen.add(n);queue.push(n)}
for(const site of source.sites)assert.ok(seen.has(site.k),'水陆路网无法抵达 '+site.name);
for(const name of ['成都—邛都旄牛旧道','安上绕道（位置有争议）'])assert.ok(report.routes.some(r=>r.name===name),name);
console.log(JSON.stringify({routes:report.routes.length,opened:report.opened,failed:report.failed},null,2));
