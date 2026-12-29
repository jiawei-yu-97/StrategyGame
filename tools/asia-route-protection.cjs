'use strict';
// Historical corridors are approximate waypoints, not assertions of exact road alignments.
// Chengdu–Qiongdu: https://www.chnmuseum.cn/yj/xscg/xslw/201812/t20181224_36323.shtml
// https://www.neac.gov.cn/seac/c103391/202211/1159684.shtml
// Anshang's location is disputed. The Pingshan interpretation is used here.
// https://www.guoxuedashi.com/diming/23166pjyk/
// https://www.cuhk.edu.hk/ics/journal/articles/v22p001.pdf#page=15
const historicalCorridors = [
 {name:'成都—邛都旄牛旧道',from:'city:shu',to:'city:yuesui',
  via:[[103.46,30.41],[103.00,29.98],[102.84,29.79],[102.65,29.35],[102.50,28.64],[102.42,28.30]]},
 {name:'安上绕道（位置有争议）',from:'city:shu',to:'city:yuesui',
  via:[[103.77,30.06],[104.30,29.20],[103.93,28.49],[103.57,28.26]]}
];
const {places}=require('../asia-v03-places.js');
class Heap {
 constructor(){this.a=[]}
 push(v){const a=this.a;let i=a.length;a.push(v);while(i){const p=(i-1)>>1;if(a[p].f<=v.f)break;a[i]=a[p];i=p}a[i]=v}
 pop(){const a=this.a,top=a[0],v=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&a[j+1].f<a[j].f)j++;if(a[j].f>=v.f)break;a[i]=a[j];i=j}a[i]=v}return top}
 get length(){return this.a.length}
}
function applyRoutes(state,grid,terrain,originalAccess={}) {
 const size=grid.n*grid.m,n=grid.n;
 state.access??={};
 const original=new Map(Object.entries(originalAccess).map(([k,v])=>[+k,v]));
 const land=k=>state.edits?.[k]?.terrain??terrain.terrain[k];
 const wet=k=>land(k)===5||!!state.waters?.[k];
 const protectedBlocked=k=>original.get(k)===0||wet(k);
 // Only managed shore cells can switch between land and water.
 const links=new Map();
 for(const site of state.sites||[]){
  const footprint=site.type==='city'?[site.k,...grid.neighbors(site.k)]:[site.k];
  for(const shore of footprint)for(const w of site.port?.waterTiles||[])
   if(grid.neighbors(shore).includes(w)){
    if(!links.has(shore))links.set(shore,new Set());
    links.get(shore).add(w);
   }
 }
 const defaultAccess=k=>state.waters?.[k]||land(k)===5||land(k)===3?0:1;
 const access=k=>state.access[k]??defaultAccess(k);
 const cost=k=>{
  if(protectedBlocked(k))return Infinity;
  const t=land(k);
  if(original.get(k)===1)return 1;
  const base=([1,1.65,3.2,5.2,2.1,45,1.3,1.6,1.8][t]??3);
  return base*(state.waters?.[k]?8:1)*(access(k)===0?1.35:1);
 };
 function distance(a,b){
  const ax=a%n,bx=b%n,ay=Math.floor(a/n)+(ax&1)*.5,by=Math.floor(b/n)+(bx&1)*.5;
  return Math.hypot((ax-bx)*Math.sqrt(3)/2,ay-by);
 }
 function path(a,b,allowWater=false){
  const targets=b instanceof Set?b:null;
  const blocked=k=>wet(k)?!allowWater:protectedBlocked(k);
  if(a<0||(!targets&&b<0)||blocked(a)||(!targets&&blocked(b)))return null;
  if(targets?targets.has(a):a===b)return [a];
  const dist=new Float64Array(size).fill(Infinity),prev=new Int32Array(size).fill(-1),q=new Heap();
  dist[a]=0;q.push({k:a,g:0,f:targets?0:distance(a,b)});
  while(q.length){
   const {k,g}=q.pop();if(g!==dist[k])continue;
   if(targets?targets.has(k):k===b){const p=[];for(let j=k;j>=0;j=prev[j])p.push(j);return p.reverse()}
   for(const j of grid.neighbors(k)){
    if(blocked(j))continue;
    if(wet(k)!==wet(j)){
     const shore=wet(k)?j:k,water=wet(k)?k:j;
     if(!allowWater||!links.get(shore)?.has(water))continue;
    }
    const next=g+(wet(j)?2:cost(j));if(next>=dist[j])continue;
    dist[j]=next;prev[j]=k;q.push({k:j,g:next,f:next+(targets?0:distance(j,b))});
   }
  }
  return null;
 }
 function waypoint(lon,lat){
  const k=grid.at(lon,lat);if(k<0)return -1;
  if(!protectedBlocked(k))return k;
  let frontier=[k],seen=new Set(frontier);
  for(let r=0;r<5;r++){
   const next=[];for(const p of frontier)for(const j of grid.neighbors(p)){
    if(seen.has(j))continue;seen.add(j);if(!protectedBlocked(j)&&land(j)!==5&&!state.waters?.[j])return j;next.push(j);
   }frontier=next;
  }
  return -1;
 }
 const report={routes:[],failed:[],opened:0};
 function connect(name,points){
  const segments=[];for(let i=1;i<points.length;i++){
   const p=path(points[i-1],points[i])||path(points[i-1],points[i],true);
   if(!p){report.failed.push({name,segment:i});return false}segments.push(p);
  }
  const tiles=segments.flatMap((p,i)=>i?p.slice(1):p);
  for(const k of tiles)if(!wet(k)&&access(k)===0&&!original.has(k)){
   state.access[k]=1;report.opened++;
  }
  report.routes.push({name,tiles});return true;
 }
 // Include the 190 CE preset as temporary destinations only. Later sites
 // belong to other periods and must not be inserted into the source map.
 const sites=(state.sites??[]).slice(),ids=new Set(sites.map(s=>s.id));
 for(const p of places.filter(p=>p.from<=190&&190<=p.to)){
  if(ids.has(p.id))continue;
  const k=waypoint(p.lon,p.lat);if(k<0)continue;
  sites.push({...p,k});ids.add(p.id);
 }
 const cities=sites.filter(s=>s.type==='city'&&Number.isInteger(s.k)&&s.k>=0);
 // Relative-neighborhood graph gives nearby cities direct links without a fixed distance cutoff.
 const pairs=[];
 for(let a=0;a<cities.length;a++)for(let b=a+1;b<cities.length;b++){
  const d=distance(cities[a].k,cities[b].k);
  if(cities.some((c,i)=>i!==a&&i!==b&&Math.max(distance(c.k,cities[a].k),distance(c.k,cities[b].k))<d))continue;
  pairs.push([a,b]);
 }
 for(const [a,b] of pairs)connect(cities[a].name+'—'+cities[b].name,[cities[a].k,cities[b].k]);
 for(const corridor of historicalCorridors){
  const a=cities.find(c=>c.id===corridor.from),b=cities.find(c=>c.id===corridor.to);
  if(a&&b)connect(corridor.name,[a.k,...corridor.via.map(([x,y])=>waypoint(x,y)),b.k]);
 }
 // Connect minor sites and passes to the existing road network. Dijkstra uses
 // terrain and water costs and keeps explicit impassable marks intact.
 const network=new Set(report.routes.flatMap(r=>r.tiles));
 for(const site of sites.filter(s=>s.type!=='city'&&Number.isInteger(s.k)&&s.k>=0)){
  if(network.has(site.k))continue;
  const tiles=path(site.k,network)||path(site.k,network,true);
  if(!tiles){report.failed.push({name:site.name,segment:1});continue}
  for(const k of tiles){
   if(!wet(k)&&access(k)===0&&!original.has(k)){state.access[k]=1;report.opened++}
   network.add(k);
  }
  report.routes.push({name:site.name+'支线',tiles});
 }
 return report;
}
module.exports={applyRoutes,historicalCorridors};
