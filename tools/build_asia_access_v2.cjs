'use strict';
// Reproducible accessibility annotation. The input map is never written.
const fs=require('node:fs'),path=require('node:path');
const grid=require('../asia-grid.js');
require('../asia-terrain.js');
const terrain=globalThis.AsiaTerrain;
const editor=require('../asia-editor.js');
const {applyRoutes}=require('./asia-route-protection.cjs');
const root=path.resolve(__dirname,'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const state=read('maps/东亚主地图.asia'), original={...state.access};
const size=grid.n*grid.m;
const land=k=>state.edits[k]?.terrain??state.base.terrain[k];
const water=k=>!!state.waters[k]||land(k)===5;
const height=k=>state.edits[k]?.height??state.base.height[k];
const count=(list)=>list.reduce((a,v)=>(a[v]=(a[v]||0)+1,a),{});
// Local relief distinguishes valleys and plateaus with similar absolute elevations.
function features(k){
 const h=height(k), near=grid.neighbors(k).filter(j=>grid.inside(j));
 let lo=h,hi=h,sum=0,high=0;
 for(const j of near){const v=height(j);lo=Math.min(lo,v);hi=Math.max(hi,v);sum+=v;high+=Number(v>h)}
 const second=new Set(near);second.add(k);
 for(const j of near)for(const v of grid.neighbors(j))if(grid.inside(v))second.add(v);
 let wider=0;for(const j of second)wider+=height(j);
 // Relative elevation avoids treating the entire Tibetan Plateau as an obstacle.
 return [land(k),h-wider/second.size,state.base.slope[k],state.base.flat[k],hi-lo,h-lo,hi-h,
  h-(near.length?sum/near.length:h),high,state.base.cover[k]];
}
let seed=271828;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const samples=[];
for(const [key,v] of Object.entries(original)){
 const k=+key;
 if(grid.inside(k)&&!water(k))samples.push({k,y:1-v,w:1,x:features(k)});
}
// Inspect connected components of the original access graph before making changes.
// A mountain pocket must be surrounded mostly by blocked land, contain no site,
// and be separate from the main network. Water alone cannot isolate a pocket.
const q=require('../asia-qinchuan.js');
const qin=new Set(globalThis.AsiaQinchuan.lookup.filter(k=>k>=0));
const originalCell=k=>editor.cell(state,state.base,k);
const passable=new Uint8Array(size);
for(let k=0;k<size;k++)if(grid.inside(k)&&!water(k)&&originalCell(k).access===1)passable[k]=1;
const sites=new Set(state.sites.flatMap(s=>editor.footprint(s,grid)));
const isolated=new Set();
function components(inScope){
 const seen=new Uint8Array(size),out=[];
 for(let k=0;k<size;k++){
  if(!passable[k]||seen[k]||!inScope(k))continue;
  const queue=[k],exits=[];seen[k]=1;
  let mountain=0,site=false,handRoad=false,blockedBorder=0;
  for(let i=0;i<queue.length;i++){
   const p=queue[i];mountain+=Number([2,3].includes(land(p)));
   site ||= sites.has(p);handRoad ||= original[p]===1;
   for(const j of grid.neighbors(p)){
    if(!grid.inside(j)||water(j))continue;
    if(!inScope(j)){if(passable[j])exits.push(j);continue}
    if(passable[j]){if(!seen[j]){seen[j]=1;queue.push(j)}}else blockedBorder++;
   }
  }
  out.push({queue,exits,mountain,site,handRoad,blockedBorder});
 }
 return out;
}
// Check valley exits beyond the Qin boundary against the original graph.
// A mountain-only exit is insufficient evidence of a route.
function valleyExit(exits,main){
 const queue=exits.filter(k=>![2,3].includes(land(k))||original[k]===1||sites.has(k)),seen=new Set(queue);
 for(let i=0;i<queue.length;i++){
  const p=queue[i];if(sites.has(p)||original[p]===1||main.has(p))return true;
  for(const j of grid.neighbors(p)){
   if(seen.has(j)||!passable[j])continue;
   if(main.has(j))return true;
   if(qin.has(j)||[2,3].includes(land(j))&&original[j]!==1&&!sites.has(j))continue;
   seen.add(j);queue.push(j);
  }
 }
 return false;
}
const qinComponents=components(k=>qin.has(k));
const main=new Set(qinComponents.filter(c=>c.site||c.handRoad).flatMap(c=>c.queue));
for(const c of qinComponents){
 if(c.site||c.handRoad||c.mountain/c.queue.length<.7||c.blockedBorder<3||valleyExit(c.exits,main))continue;
 for(const k of c.queue)if(original[k]===undefined&&[2,3].includes(land(k)))isolated.add(k);
}
const allComponents=components(()=>true);
const largest=allComponents.reduce((a,b)=>a.queue.length>=b.queue.length?a:b);
for(const c of allComponents){
 if(c===largest||c.site||c.handRoad||c.mountain/c.queue.length<.7||c.blockedBorder<3)continue;
 for(const k of c.queue)if(original[k]===undefined&&[2,3].includes(land(k)))isolated.add(k);
}
// Only isolated mountain pockets provide additional negative examples. Blank
// Qin cells are preserved at their original effective value in the output.
for(const k of isolated)if(qin.has(k))samples.push({k,y:1,w:.35,x:features(k)});
for(const k of qin){
 if(original[k]!==undefined||isolated.has(k)||water(k)||[2,3].includes(land(k)))continue;
 samples.push({k,y:1-originalCell(k).access,w:.35,x:features(k)});
}
// Distance into a continuous mountain mass. Authored roads are anchors.
const depth=new Uint8Array(size),frontier=[];
for(let k=0;k<size;k++)if(grid.inside(k)&&!water(k)&&[2,3].includes(land(k))){
 depth[k]=4;
 if(original[k]===1){depth[k]=0;frontier.push(k)}
}else if(grid.inside(k))frontier.push(k);
for(let i=0;i<frontier.length;i++){
 const k=frontier[i];if(depth[k]>=3)continue;
 for(const j of grid.neighbors(k))if(depth[j]===4&&depth[k]+1<depth[j]){
  depth[j]=depth[k]+1;frontier.push(j);
 }
}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function tree(rows,depth=0){
 let total=0,positive=0;
 for(const r of rows){total+=r.w;positive+=r.w*r.y}
 const p=positive/total;
 if(depth>=7||rows.length<24||p<.015||p>.985)return {p};
 let best=null,bestGain=0;
 const dims=shuffle(Array.from({length:10},(_,i)=>i)).slice(0,6);
 for(const d of dims){
  const values=rows.map(r=>r.x[d]).sort((a,b)=>a-b);
  for(let q=1;q<10;q++){
   const threshold=values[Math.floor(q*(values.length-1)/10)];
   let lw=0,lp=0,rw=0,rp=0,ln=0,rn=0;
   for(const r of rows)if(r.x[d]<=threshold){lw+=r.w;lp+=r.w*r.y;ln++}else{rw+=r.w;rp+=r.w*r.y;rn++}
   if(ln<10||rn<10)continue;
   const gain=lp*lp/lw+rp*rp/rw-positive*positive/total;
   if(gain>bestGain){bestGain=gain;best={d,threshold}}
  }
 }
 if(!best)return {p};
 const left=[],right=[];
 for(const r of rows)(r.x[best.d]<=best.threshold?left:right).push(r);
 return {...best,l:tree(left,depth+1),r:tree(right,depth+1)};
}
function forest(rows){
 return Array.from({length:25},()=>{
  const selected=rows.filter(()=>random()<.78);
  return tree(selected);
 });
}
function predict(model,x){
 let p=0;
 for(let t of model){while(t.d!==undefined)t=x[t.d]<=t.threshold?t.l:t.r;p+=t.p}
 return p/model.length;
}
// Geographic blocks are held out together to reduce neighboring-cell leakage.
const fold=k=>((Math.floor((k%grid.n)/24)*31+Math.floor(Math.floor(k/grid.n)/24)*17)%5);
let confusion=[0,0,0,0];
function decision(k,p){
 const l=land(k);
 return isolated.has(k)||l===3||([2,3].includes(l)&&depth[k]>=3)||p>=.65?0:1;
}
for(let f=0;f<5;f++){
 const train=samples.filter(s=>fold(s.k)!==f),test=samples.filter(s=>fold(s.k)===f),model=forest(train);
 for(const s of test)if(s.w===1){
  const near=grid.neighbors(s.k).filter(k=>grid.inside(k)&&!water(k));
  const p=predict(model,s.x),avg=near.length?near.reduce((a,k)=>a+predict(model,features(k)),0)/near.length:p;
  const blocked=1-decision(s.k,.68*p+.32*avg);confusion[s.y*2+blocked]++;
 }
}
const model=forest(samples),prob=new Float32Array(size);
prob.fill(NaN);
for(let k=0;k<size;k++)if(grid.inside(k)&&!water(k))prob[k]=predict(model,features(k));
// Smooth one ring without changing any authored marks.
let added=0,unblocked=0,blocked=0;
for(let k=0;k<size;k++){
 if(!grid.inside(k)||water(k)||original[k]!==undefined)continue;
 if(qin.has(k)){
  if(isolated.has(k)){state.access[k]=0;added++;blocked++}
  continue;
 }
 let sum=0,n=0;
 for(const j of grid.neighbors(k))if(Number.isFinite(prob[j])){sum+=prob[j];n++}
 const score=n ? .68*prob[k]+.32*sum/n : prob[k];
 const pass=decision(k,score);
 const defaultPass=land(k)===3?0:1;
 // Opening a legacy blocked peak requires an explicit protected route.
 if(defaultPass===0&&pass===1)continue;
 if(pass!==defaultPass){state.access[k]=pass;added++;if(pass)unblocked++;else blocked++}
}
const protectedAccess={...original};
for(const k of qin)protectedAccess[k]=state.access[k]??originalCell(k).access;
for(const k of isolated)protectedAccess[k]=0;
const routes=applyRoutes(state,grid,terrain,protectedAccess);
// Recheck after the generated barriers and protected routes are in place.
// Only pure mountain components without a road, site or authored access are filled.
const road=new Set(routes.routes.flatMap(r=>r.tiles));
const finalPass=new Uint8Array(size),finalSeen=new Uint8Array(size);
for(let k=0;k<size;k++)if(grid.inside(k)&&!water(k)&&editor.cell(state,state.base,k).access===1)finalPass[k]=1;
let filled=0,filledComponents=0;
for(let k=0;k<size;k++){
 if(!finalPass[k]||finalSeen[k])continue;
 const queue=[k];finalSeen[k]=1;
 let pure=true,protectedComponent=false,border=0;
 for(let i=0;i<queue.length;i++){
  const p=queue[i];pure &&= [2,3].includes(land(p));
  protectedComponent ||= sites.has(p)||road.has(p)||original[p]===1;
  for(const j of grid.neighbors(p)){
   if(!grid.inside(j)||water(j))continue;
   if(!finalPass[j]){border++;continue}
   if(!finalSeen[j]){finalSeen[j]=1;queue.push(j)}
  }
 }
 if(!pure||protectedComponent||border<3)continue;
 for(const p of queue)if(original[p]===undefined){state.access[p]=0;filled++}
 filledComponents++;
}
for(const [k,v] of Object.entries(original))if(state.access[k]!==v)throw Error('手标被覆盖 '+k);
// Apply the reviewed Han River layer and bank-side site placements last.
// Water is intentionally impassable in the existing land movement rules.
require('../asia-history.js');
const {applyHanWater,applyHanSites,applyYangtzeWater}=require('./asia-han-water.cjs');
applyHanSites(state,grid,require('../asia-v03-places.js'));
const hanWater=applyHanWater(state,grid,globalThis.AsiaHistory,editor);
const yangtzeWater=applyYangtzeWater(state,grid,globalThis.AsiaHistory,editor);
require('./asia-water-sites.cjs').applyWaterSites(state,grid,editor);
const output=path.join(root,'maps/东亚地图V2.asia');
if(output===path.join(root,'maps/东亚主地图.asia'))throw Error('拒绝覆盖来源');
fs.writeFileSync(output,JSON.stringify(state));
console.log(JSON.stringify({output,samples:samples.length,manual:Object.keys(original).length,
 weak:samples.filter(s=>s.w<1).length,spatialConfusion:confusion,added,unblocked,blocked,
 routes:routes.routes?.length,failed:routes.failed,opened:routes.opened,filled,filledComponents,hanWater:hanWater.length,yangtzeWater:yangtzeWater.length,
 access:count(Object.values(state.access))},null,2));
