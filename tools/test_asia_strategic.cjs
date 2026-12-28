'use strict';
const assert=require('node:assert/strict');
const S=require('../asia-strategic.js');
// Synthetic costs vary by kind to exercise route replay.
const fixtureRules={terrain:{平原:[[2,3,4,2]],山地:[[4,5,6,4]],城池:[[2,3,4,2]],关隘:[[2,3,4,2]],城寨:[[2,3,4,2]]}};
const map={n:9,m:5,land:Array(45).fill('平原'),sites:[
 {id:'B',type:'city',tiles:[25]}, {id:'A',type:'city',tiles:[19]},
 {id:'gate',type:'pass',tiles:[22]}
]};
assert.deepEqual(S.neighbors(9,5,22).sort((a,b)=>a-b),[12,13,14,21,23,31]);
const geo=S.build(map,fixtureRules,{mapId:'fixture'});
assert.deepEqual(S.validate(map,fixtureRules,geo),[]);
assert.equal(geo.regionByTile.length,45);
assert.equal(geo.regionByTile[19],'A');
assert.equal(geo.regionByTile[25],'B');
assert.deepEqual(geo.edges.map(e=>[e.from,e.to]),[['A','B'],['B','A']]);
for(const edge of geo.edges)for(const route of edge.routes){
 assert.equal(route.costByKind[3],route.costByKind[0]);
 assert.equal(route.costByKind[1],route.costByKind[0]*1.5);
}
assert.equal(S.build({...map,sites:map.sites.slice().reverse()},fixtureRules,{mapId:'fixture'}).revision,geo.revision);
const changed={...map,land:map.land.slice()};changed.land[0]='山地';
assert.notEqual(S.build(changed,fixtureRules,{mapId:'fixture'}).revision,geo.revision);
assert.equal(S.build({...map,access:{0:1}},fixtureRules,{mapId:'fixture'}).revision,geo.revision);
// A single corridor makes the gate unavoidable. Adjacent detours must not be counted.
const corridor={n:9,m:3,land:Array(27).fill('险峰'),sites:[
 {id:'A',type:'city',tiles:[10]},{id:'B',type:'city',tiles:[16]},{id:'P',type:'pass',tiles:[13]}
]};
for(let i=10;i<=16;i++)corridor.land[i]='平原';
const narrow=S.build(corridor,fixtureRules,{mapId:'narrow'});
assert.deepEqual(S.validate(corridor,fixtureRules,narrow),[]);
assert.equal(narrow.edges[0].routes.length,1);
assert.deepEqual(narrow.edges[0].routes[0].via,['P']);
const override={from:'A',to:'B',tiles:[11,12,13,14,15]};
const manual=S.build(corridor,fixtureRules,{overrides:[override,{...override,tiles:[10,16]}]});
assert.equal(manual.diagnostics.rejectedOverrides.length,1);
assert.deepEqual(manual.edges[0].routes[0].tiles,override.tiles);
const broken=JSON.parse(JSON.stringify(manual));broken.edges[0].routes[0].costByKind[0]++;
assert.ok(S.validate(corridor,fixtureRules,broken).length);
const disconnected={...corridor,land:corridor.land.slice()};disconnected.land[12]='险峰';
const isolated=S.build(disconnected,fixtureRules);
assert.deepEqual(isolated.diagnostics.isolatedCities,['A','B']);
assert.equal(isolated.edges.length,0);
// Blocked land retains its terrain but cannot carry a route.
const blockedCorridor={...corridor,access:{12:0}};
const blockedGeo=S.build(blockedCorridor,fixtureRules);
assert.deepEqual(blockedGeo.diagnostics.isolatedCities,['A','B']);
assert.equal(blockedGeo.edges.length,0);
assert.notEqual(blockedGeo.revision,S.build(corridor,fixtureRules).revision);
assert.deepEqual(S.validate(blockedCorridor,fixtureRules,blockedGeo),[]);
// Site footprints continue to use the site's own movement rule.
assert.ok(S.build({...corridor,access:{13:0}},fixtureRules).edges.length);
// Seven-cell footprints are terminal areas and never appear in a route.
const wide={n:15,m:7,land:Array(105).fill('平原'),sites:[2+3*15,12+3*15].map((center,i)=>({
 id:i?'east':'west',type:'city',tiles:[center,...S.neighbors(15,7,center)]
}))};
const wideGeo=S.build(wide,fixtureRules);
assert.deepEqual(S.validate(wide,fixtureRules,wideGeo),[]);
for(const site of wide.sites)for(const tile of site.tiles)assert.equal(wideGeo.regionByTile[tile],site.id);
const footprint=new Set(wide.sites.flatMap(s=>s.tiles));
for(const edge of wideGeo.edges)for(const route of edge.routes)assert.ok(route.tiles.every(t=>!footprint.has(t)));
const missing=JSON.parse(JSON.stringify(wideGeo));missing.regionByTile[0]=null;
assert.ok(S.validate(wide,fixtureRules,missing).length);
// Every route must leave the western city through the same exterior pass.
const throat={n:9,m:5,land:Array(45).fill('险峰'),sites:[
 {id:'A',type:'city',tiles:[19]},{id:'B',type:'city',tiles:[25]},{id:'P',type:'pass',tiles:[20]}
]};
for(let r=0;r<5;r++)for(let c=3;c<9;c++)throat.land[r*9+c]='平原';
const throatGeo=S.build(throat,fixtureRules);
assert.equal(throatGeo.edges[0].routes.length,1);
assert.deepEqual(throatGeo.edges[0].routes[0].via,['P']);
console.log('Asia strategic geography fixtures passed');
