'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const grid=require('../asia-grid.js'),editor=require('../asia-editor.js');
const state=JSON.parse(fs.readFileSync(path.join(__dirname,'../maps/东亚地图V2.asia'),'utf8'));
editor.validateSave(state,grid);
const rivers=new Set(['汉水','长江','嘉陵江']);
const wet=new Set(Object.entries(state.waters).filter(([,v])=>rivers.has(v)).map(([k])=>+k));
const start=state.sites.find(s=>s.id==='fort:fancheng').port.waterTiles[0];
const queue=[start],seen=new Set(queue);
for(let i=0;i<queue.length;i++)for(const n of grid.neighbors(queue[i]))
 if(wet.has(n)&&!seen.has(n)){seen.add(n);queue.push(n)}
const ports=state.sites.filter(s=>s.port);
for(const site of ports){
 const edge=new Set(editor.footprint(site,grid).flatMap(k=>grid.neighbors(k)));
 assert(site.port.waterTiles.length,'港渡缺少水格 '+site.id);
 for(const k of site.port.waterTiles){
  assert(edge.has(k)&&wet.has(k),'港渡水格未邻接岸点 '+site.id+' '+k);
  assert(seen.has(k),'港渡不在共同航道 '+site.id+' '+k);
 }
}
for(const id of ['fort:fancheng','fort:zhong','city:hanzhong','city:nan','port:xiakou','port:hanjin','place:yufu'])
 assert(ports.some(s=>s.id===id),'缺少港渡 '+id);
for(const site of ports.filter(s=>s.id.startsWith('landing:'))){
 const opposite=ports.find(s=>s.id===site.id.slice('landing:'.length));
 assert(opposite&&site.port.waterTiles.some(k=>opposite.port.waterTiles.includes(k)),'对岸未共享水格 '+site.id);
}
const fan=ports.find(s=>s.id==='fort:fancheng'),xiang=ports.find(s=>s.id==='fort:zhong');
assert(fan.port.waterTiles.includes(364200)&&xiang.port.waterTiles.includes(364200));
assert.equal(state.waters[364200],'汉水');
for(const site of state.sites.filter(s=>s.type==='city')){
 const own=new Set(editor.footprint(site,grid));
 const exits=[...own].flatMap(k=>grid.neighbors(k)).filter(k=>!own.has(k));
 assert(exits.some(k=>{const c=editor.cell(state,state.base,k);return !c.water&&c.access===1}),
   '城市没有陆路出口 '+site.id);
}
console.log('港渡地理验证通过 · '+ports.length+' 岸点 / '+seen.size+' 连通水格');
