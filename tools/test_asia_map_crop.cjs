'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={};for(const f of ['officers.js',...require('./scenario_source.cjs').files,'maps/asia-v2.js','asia-strategic.js','asia-map-crop.js'])vm.runInNewContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const rules=vm.runInNewContext('rules',ctx),source=ctx.AsiaV03Map,map=ctx.AsiaMapCrop.hanzhong(source,rules);
assert.equal(map.n,90);assert.equal(map.m,102);
for(const id of ['city:jingzhao','city:shu','city:ba'])assert.ok(map.sites.some(s=>s.id===id),id);
for(let i=0;i<map.land.length;i++){
 const old=Math.floor(i/map.n)*source.n+i%map.n;
 for(const field of ['land','height','cover','access','waters','localLookup'])assert.equal(map[field][i],source[field][old],field+' '+i);
 assert.equal(map.globalLookup[map.localLookup[i]],i);
}
for(const s of map.sites){
 const old=source.sites.find(v=>v.id===s.id);
 assert.deepEqual(Array.from(s.tiles,i=>map.localLookup[i]),Array.from(old.tiles,i=>source.localLookup[i]));
 if(s.port)for(const i of s.port.waterTiles)assert.ok(i>=0&&i<map.n*map.m);
}
assert.deepEqual(Array.from(ctx.AsiaStrategic.validate(map,rules,map.strategicGeography)),[]);
assert.throws(()=>ctx.AsiaMapCrop.crop(source,{left:1,top:0,right:2,bottom:2},rules));
console.log(JSON.stringify({size:[map.n,map.m],sites:map.sites.length,fragments:map.siteFragments.length,routes:map.strategicGeography.diagnostics.routeCount,isolated:map.strategicGeography.diagnostics.isolatedCities}));
