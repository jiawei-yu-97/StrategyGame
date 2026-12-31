'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({});
for(const f of ['officers.js',...require('./scenario_source.cjs').files,'asia-grid.js','asia-strategic.js','asia-map-crop.js','maps/asia-hanzhong.js'])
 vm.runInContext(fs.readFileSync(require.resolve('../'+f),'utf8'),ctx,{filename:f});
const rules=vm.runInContext('rules',ctx),source=ctx.AsiaV03Map,map=ctx.AsiaMapCrop.hanzhong(source,rules);
assert.equal(source.title,'汉中之战');
assert.equal(map.n,source.n);assert.equal(map.m,source.m);
for(let i=0;i<map.n*map.m;i++){
 for(const field of ['land','height','cover','access','waters','localLookup'])assert.equal(map[field][i],source[field][i],field+' '+i);
 assert.equal(map.globalLookup[map.localLookup[i]],i);
}
for(const site of map.sites){
 const original=source.sites.find(s=>s.id===site.id);assert(original,site.id);
 assert.deepEqual(Array.from(site.tiles),Array.from(original.tiles));
 if(site.port)for(const i of site.port.waterTiles)assert(i>=0&&i<map.n*map.m);
}
assert.equal(JSON.stringify(map.edges),JSON.stringify(source.edges),'道路边应保留');
assert.equal(JSON.stringify(Array.from(ctx.AsiaStrategic.validate(map,rules,map.strategicGeography))),'[]','战略路线验证');
console.log('汉中地图地形、道路、地点与战略路线测试通过');
