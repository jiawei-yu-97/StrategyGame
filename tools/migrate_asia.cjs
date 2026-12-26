'use strict';
// Rebuild the derived migration from the editor's saved map.
const {fromEditor}=require('../asia-editor.js');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const edgeKey = (a,b) => Math.min(a,b)+'-'+Math.max(a,b);
function migrate(source, grid, terrain) {
  const {n,m,bounds} = source;
  const [left,top,right,bottom] = bounds;
  const dx=(right-left)/n, dy=(bottom-top)/(m+.5);
  const lookup=Array.from({length:n*m},(_,k)=>{
    const col=k%n, row=Math.floor(k/n);
    const lon=103+(left+(col+.5)*dx)/360;
    const lat=35-(top+(row+.5+(col&1)*.5)*dy)/360;
    const dest=grid.at(lon,lat);
    return Number.isInteger(dest)&&grid.inside(dest)?dest:-1;
  });
  const out={lookup,access:{},waters:{},coveredWaters:{},edits:{},edges:{},streams:{},
    sites:[],mapNames:source.mapNames||[],review:[]};
  const review=(k,reason)=>out.review.push({k,reason});
  const groups=['access','waters','coveredWaters','edits'];
  for(const group of groups) {
    const origin=new Map();
    for(const [key,value] of Object.entries(source[group]||{})) {
      const old=Number(key), k=lookup[old];
      if(k===undefined||k<0) { review(-1,group+' 原格 '+key+' 超出主图'); continue; }
      if(origin.has(k)) {
        const prev=origin.get(k);
        const same=JSON.stringify(out[group][k])===JSON.stringify(value);
        review(k,group+' 原格 '+prev+' 与 '+old+(same?' 同值合并':' 合并冲突，保留第一项'));
        continue;
      }
      origin.set(k,old); out[group][k]=value;
      if(group==='edits') {
        const expected=fromEditor(value);
        const actual=terrain.terrain[k];
        if(actual!==expected) review(k,'地形修改与主图不同，原修改 '+expected+'，主图 '+actual);
      }
      if(group==='access'&&value===1&&[3,5].includes(terrain.terrain[k]))
        review(k,'可进入设置与主图险峰或水域冲突');
    }
  }
  // Source neighbors are the editor's vertically staggered columns.
  function oldNeighbors(k) {
    const c=k%n,r=Math.floor(k/n),s=(c&1)-1;
    return [[0,-1],[1,s],[1,s+1],[0,1],[-1,s+1],[-1,s]]
      .filter(([x,y])=>c+x>=0&&c+x<n&&r+y>=0&&r+y<m)
      .map(([x,y])=>k+x+y*n);
  }
  for(const group of ['waters','access']) {
    for(const [old,value] of Object.entries(source[group]||{})) {
      if(group==='access'&&value!==1)continue;
      const a=Number(old),ka=lookup[a];
      if(ka<0||ka===undefined)continue;
      for(const b of oldNeighbors(a)) {
        if(b<=a||source[group][b]!==value)continue;
        const kb=lookup[b];
        if(kb>=0&&ka!==kb&&!grid.neighbors(ka).includes(kb))
          review(ka,(group==='waters'?'水域 '+value:'道路')+' 与原格 '+b+' 的迁移格不相邻');
      }
    }
  }
  for(const k of Object.keys(out.waters)) {
    if(out.access[k]===1)review(+k,'水域与可进入陆路重叠');
    if(out.edits[k])review(+k,'水域与地形修改重叠');
  }
  for(const group of ['edges','streams']) {
    for(const [key,value] of Object.entries(source[group]||{})) {
      const [a,b]=key.split('-').map(Number),ka=lookup[a],kb=lookup[b];
      if(ka===undefined||kb===undefined||ka<0||kb<0||ka===kb||!grid.neighbors(ka).includes(kb)) {
        review(ka??-1,group+' 原格边 '+key+' 无法对应主图格边'); continue;
      }
      const target=edgeKey(ka,kb);
      if(target in out[group]&&out[group][target]!==value) review(ka,group+' 格边合并冲突');
      else out[group][target]=value;
    }
  }
  const occupied=new Map();
  for(const site of source.sites||[]) {
    // The saved x/y is the edited grid center; lon/lat remains the historical reference.
    const c=site.x-.5,r=site.y-.5-(c&1)*.5;
    const old=Number.isInteger(c)&&Number.isInteger(r)&&c>=0&&c<n&&r>=0&&r<m?r*n+c:-1;
    const k=lookup[old]??-1;
    const name=site.key||site.name;
    out.sites.push({...site,displayName:site.displayName||site.name,name,k});
    if(k<0){review(k,'城关 '+name+' 超出主图');continue;}
    const footprint=site.type==='city'?[k,...grid.neighbors(k)]:[k];
    if(site.type==='city'&&footprint.length!==7) review(k,'城池 '+name+' 占地超出主图');
    for(const tile of footprint) {
      if(occupied.has(tile))review(tile,'城关 '+name+' 与 '+occupied.get(tile)+' 占地重叠');
      occupied.set(tile,name);
      if(out.waters[tile])review(tile,'城关 '+name+' 与水域占地重叠');
    }
    const oldFoot=site.type==='city'?[old,...oldNeighbors(old)]:[old];
    const mapped=new Set(oldFoot.map(v=>lookup[v]).filter(v=>v>=0));
    if(footprint.some(v=>!mapped.has(v))||[...mapped].some(v=>!footprint.includes(v)))
      review(k,'城关 '+name+' 的占地范围发生变化');
  }
  // Keep water under the new footprint recoverable when a site is moved.
  for(const [key,name] of Object.entries(out.coveredWaters)) {
    if(occupied.has(+key))continue;
    if(out.waters[key]&&out.waters[key]!==name)review(+key,'城下水域恢复时河名冲突');
    else out.waters[key]=name;
    delete out.coveredWaters[key];
    review(+key,'原城下水域已移出新占地，恢复为水域');
  }
  for(const [key,name] of Object.entries(out.waters)) {
    if(!occupied.has(+key))continue;
    if(out.coveredWaters[key]&&out.coveredWaters[key]!==name)review(+key,'城下水域河名冲突');
    else out.coveredWaters[key]=name;
    delete out.waters[key];
    review(+key,'水域移入城关占地，保留城下水域');
  }
  return out;
}
function run() {
  require('../asia-grid.js'); require('../asia-terrain.js');
  const source=JSON.parse(fs.readFileSync(path.join(root,'qinchuan-10km-v2.map'),'utf8'));
  const out=migrate(source,globalThis.AsiaGrid,globalThis.AsiaTerrain);
  fs.writeFileSync(path.join(root,'asia-qinchuan.js'),
    '// Generated by tools/migrate_asia.cjs from qinchuan-10km-v2.map.\n'+
    'globalThis.AsiaQinchuan='+JSON.stringify(out)+';\n');
  console.log('迁移完成，待检查 '+out.review.length+' 项');
}
if(require.main===module)run();
module.exports={migrate};
