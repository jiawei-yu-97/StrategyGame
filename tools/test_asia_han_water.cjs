'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const grid=require('../asia-grid.js'),editor=require('../asia-editor.js');
require('../asia-history.js');
const {applyHanWater,applyHanSites}=require('./asia-han-water.cjs');
const places=require('../asia-v03-places.js');
const state=JSON.parse(fs.readFileSync(path.join(__dirname,'../maps/东亚地图V2.asia'),'utf8'));
editor.validateSave(state,grid);
const water=new Set(Object.entries(state.waters).filter(([,v])=>v==='汉水').map(([k])=>+k));
assert(water.size>100);
const queue=[[...water][0]],seen=new Set(queue);
for(let i=0;i<queue.length;i++)for(const k of grid.neighbors(queue[i]))
 if(water.has(k)&&!seen.has(k)){seen.add(k);queue.push(k)}
assert.equal(seen.size,water.size,'汉水须连通');
const fan=state.sites.find(s=>s.id==='fort:fancheng'),xiang=state.sites.find(s=>s.id==='fort:zhong');
assert.equal(fan.k,364199);assert.equal(xiang.k,365305);assert.equal(state.waters[365304],'汉水');
assert(grid.neighbors(fan.k).includes(365304)&&grid.neighbors(xiang.k).includes(365304));
assert(!grid.neighbors(fan.k).includes(xiang.k),'两岸城关不可直接相邻');
// The adjacent land hex represents the local crossing under current rules.
const ford=364200,fordCell=editor.cell(state,state.base,ford);
assert(!fordCell.water&&fordCell.access===1,'襄樊附近应保留可走陆格');
assert(grid.neighbors(fan.k).includes(ford)&&grid.neighbors(ford).includes(xiang.k),'渡口须连通两岸');
for(const site of state.sites)for(const k of editor.footprint(site,grid))
 assert(!water.has(k),'汉水不可覆盖城关 '+site.name);
const access=JSON.stringify(state.access);
applyHanSites(state,grid,places);applyHanWater(state,grid,globalThis.AsiaHistory,editor);
assert.equal(JSON.stringify(state.access),access,'水域编辑须保留底层通行设置');
console.log('汉水连通、襄樊站点和底层通行设置验证通过 · '+water.size+' 格');
