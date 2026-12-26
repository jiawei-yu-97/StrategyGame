'use strict';
const assert=require('node:assert/strict');
const g=require('../asia-grid.js');
const close=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<t,a+' ≠ '+b);
for(const [lon,lat] of [[60,10],[145,57],[102.5,33.5],[104.07,30.66],[107.045,33.083]]) {
  const [x,y]=g.project(lon,lat),[l,p]=g.unproject(x,y);
  close(l,lon);close(p,lat);
}
const [x0,y0]=g.project(g.lon0,g.lat0);close(x0,0);close(y0,0);
assert.equal(g.valid(-1),false);assert.equal(g.valid(g.n*g.m),false);
assert.equal(g.inside(-1),false);assert.equal(g.at(59,30),-1);
for(const lon of [g.bounds[0],g.bounds[2]])for(const lat of [g.bounds[1],g.bounds[3]])
  assert.ok(g.inside(g.at(lon,lat)),'地理边角应吸附到范围内格心');
for(const lon of [g.bounds[0],g.bounds[2]])for(const lat of [20,33.5,47])
  assert.ok(g.inside(g.at(lon,lat)),'地理边界应吸附到范围内格心');
let checked=0;
for(let k=0;k<g.n*g.m;k+=31) {
  if(!g.inside(k))continue;
  const [lon,lat]=g.lonLat(k),[x,y]=g.xy(k);
  assert.equal(g.at(lon,lat),k);
  for(const j of g.neighbors(k)) {
    const [u,v]=g.xy(j);
    close(Math.hypot(x-u,y-v),10);
    assert.ok(g.neighbors(j).includes(k));
  }
  checked++;
}
assert.ok(checked>1000);
let total=0;for(let k=0;k<g.n*g.m;k++)if(g.inside(k))total++;
console.log('东亚格网测试通过，矩形 '+g.n+' × '+g.m+'，范围内 '+total+' 格，抽查 '+checked+' 格');
