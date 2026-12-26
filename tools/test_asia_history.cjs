'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const g=require('../asia-grid.js');
const {readNaturalEarth,buildHistory}=require('./build_asia_history.cjs');
require('../asia-history.js');
const h=globalThis.AsiaHistory;
assert.ok(h&&h.sites.length>=30&&h.roads.length>=5&&h.rivers.length>=10);
const names=new Set(),cells=new Set();
for(const s of h.sites){
  assert.ok(!names.has(s.name)&&!cells.has(s.k),s.name);
  names.add(s.name);cells.add(s.k);
  assert.ok(g.inside(s.k)&&g.at(s.lon,s.lat)===s.k,s.name);
  assert.ok(['city','pass'].includes(s.type)&&s.from<=s.to&&/^https:\/\//.test(s.source));
}
for(const r of h.roads){
  assert.equal(r.kind,'schematic');
  assert.ok(r.points.length>=2&&r.points.every(p=>g.inside(g.at(...p))));
  assert.match(r.source,/^https:\/\//);
}
for(const r of h.rivers){
  assert.equal(r.kind,'modern-reference');
  assert.ok(r.points.length>=2&&r.points.every(p=>g.inBounds(...p)));
  assert.equal(r.source,h.sources.ne);
}
for(const name of ['长江','黄河','西江','淮河','黑龙江','湄公河'])
  assert.ok(h.rivers.some(r=>r.name===name),name);
const zip=fs.readFileSync(path.join(__dirname,'../dist/geo/ne.zip'));
assert.deepEqual(buildHistory(readNaturalEarth(zip),g),h);
console.log('东汉末历史图层测试通过，'+h.sites.length+' 城关，'+h.roads.length+' 道路示意，'+h.rivers.length+' 现代河段');
