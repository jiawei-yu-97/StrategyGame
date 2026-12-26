'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {migrate}=require('./migrate_asia.cjs');
// A small staggered grid with the same geometry as the source.
const n=4,m=4;
const grid={
  at(lon,lat){
    const c=Math.floor((lon-103)*360/(4/n));
    const r=Math.floor((35-lat)*360/(4/(m+.5))-(c&1)/2);
    return c>=0&&c<n&&r>=0&&r<m?r*n+c:-1;
  },
  inside:k=>Number.isInteger(k)&&k>=0&&k<n*m,
  neighbors(k){
    const c=k%n,r=Math.floor(k/n),s=(c&1)-1;
    return [[0,-1],[1,s],[1,s+1],[0,1],[-1,s+1],[-1,s]]
      .filter(([x,y])=>c+x>=0&&c+x<n&&r+y>=0&&r+y<m)
      .map(([x,y])=>k+x+y*n);
  }
};
const source={n,m,bounds:[0,0,4,4],access:{1:1},waters:{0:'河',1:'河'},
  coveredWaters:{2:'河'},edits:{3:{z:120,land:2,cover:1}},edges:{'0-1':2},
  streams:{'0-1':'河'},sites:[{name:'旧名',key:'关',type:'pass',x:1.5,y:1}],
  mapNames:[{text:'山',lon:103.01,lat:34.99}]};
const terrain={terrain:new Uint8Array(n*m)};
const out=migrate(source,grid,terrain);
assert.deepEqual(out.lookup,Array.from({length:n*m},(_,i)=>i));
assert.equal(out.access[1],1);
assert.equal(out.waters[0],'河');
assert.equal(out.waters[2],'河');
assert.equal(out.coveredWaters[1],'河');
assert.deepEqual(out.edits[3],source.edits[3]);
assert.equal(out.edges['0-1'],2);
assert.equal(out.streams['0-1'],'河');
assert.equal(out.sites[0].name,'关');
assert.equal(out.sites[0].k,1);
assert.deepEqual(out.mapNames,source.mapNames);
assert.ok(out.review.some(r=>r.k===3&&r.reason.includes('地形')));
assert.ok(out.review.some(r=>r.k===1&&r.reason.includes('水域')));
const collapsed={...grid,at:()=>0};
const conflict=migrate({...source,access:{0:0,1:1}},collapsed,terrain);
assert.ok(conflict.review.some(r=>r.reason.includes('合并冲突')));
const same=migrate({...source,access:{0:1,1:1}},collapsed,terrain);
assert.ok(same.review.some(r=>r.reason.includes('同值合并')));
const broken=migrate({...source,access:{0:1,1:1}},{...grid,neighbors:()=>[]},terrain);
assert.ok(broken.review.some(r=>r.reason.includes('道路')&&r.reason.includes('不相邻')));
assert.ok(broken.review.some(r=>r.reason.includes('水域')&&r.reason.includes('不相邻')));
assert.ok(broken.review.some(r=>r.reason.includes('水域与可进入陆路')));
const overlap=migrate({...source,sites:[
  {name:'城',type:'city',x:1.5,y:2},
  {name:'关',type:'pass',x:2.5,y:1.5}
]},grid,terrain);
assert.ok(overlap.review.some(r=>r.reason.includes('占地重叠')));
const outside=migrate(source,{...grid,at:()=>-1},terrain);
assert.ok(outside.lookup.every(k=>k===-1));
assert.ok(outside.review.some(r=>r.reason.includes('超出主图')));

require('../asia-grid.js');
require('../asia-terrain.js');
require('../asia-qinchuan.js');
const raw=JSON.parse(fs.readFileSync(path.join(__dirname,'../qinchuan-10km-v2.map'),'utf8'));
const actual=globalThis.AsiaQinchuan;
assert.deepEqual(actual,migrate(raw,globalThis.AsiaGrid,globalThis.AsiaTerrain));
assert.equal(actual.lookup.length,raw.n*raw.m);
assert.equal(actual.sites.length,raw.sites.length);
assert.ok(actual.sites.every(s=>globalThis.AsiaGrid.inside(s.k)));
assert.deepEqual(actual.mapNames,raw.mapNames);
assert.ok(actual.review.every(r=>Number.isInteger(r.k)&&typeof r.reason==='string'));
console.log('秦川迁移测试通过，待检查 '+actual.review.length+' 项');
