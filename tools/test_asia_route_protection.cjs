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
for(const route of report.routes)for(let i=0;i<route.tiles.length;i++){
 const k=route.tiles[i],t=source.edits?.[k]?.terrain??terrain.terrain[k];
 assert.equal(source.access[k]??(source.waters?.[k]||t===5||t===3?0:1),1,route.name+' 不可通行 '+k);
 if(source.waters?.[k]||t===5)assert.equal(original[k],1,route.name+' 不得新增水域通行 '+k);
 if(i)assert.ok(grid.neighbors(route.tiles[i-1]).includes(k),route.name+' 格不相邻 '+k);
}
const network=new Set(report.routes.flatMap(r=>r.tiles));
for(const site of source.sites)assert.ok(network.has(site.k),'地点未接入路网 '+site.name);
for(const name of ['成都—邛都旄牛旧道','安上绕道（位置有争议）'])assert.ok(report.routes.some(r=>r.name===name),name);
console.log(JSON.stringify({routes:report.routes.length,opened:report.opened,failed:report.failed},null,2));
