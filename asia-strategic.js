'use strict';
// Static geography shared by the map editor, exported maps and AI consumers.
globalThis.AsiaStrategic=(()=>{
 const version=1;
 function neighbors(n,m,k){
  if(!Number.isInteger(k)||k<0||k>=n*m)return [];
  const c=k%n,r=Math.floor(k/n),d=(c&1)?1:-1;
  return [[c,r-1],[c,r+1],[c-1,r],[c+1,r],[c-1,r+d],[c+1,r+d]]
   .filter(([x,y])=>x>=0&&x<n&&y>=0&&y<m).map(([x,y])=>y*n+x);
 }
 function siteId(site,map){
  const center=site.tiles?.[0]??site.k;
  return String(site.id??('site:'+ (map?.localLookup?.[center]??center)));
 }
 function hash(value){
  let h=2166136261;
  for(let i=0;i<value.length;i++){h^=value.charCodeAt(i);h=Math.imul(h,16777619)}
  return (h>>>0).toString(36);
 }
 class Heap{
  constructor(){this.items=[]}
  less(a,b){return a.cost<b.cost||a.cost===b.cost&&(a.rank<b.rank||a.rank===b.rank&&a.tile<b.tile)}
  push(item){
   const a=this.items;let i=a.length;a.push(item);
   while(i){const p=(i-1)>>1;if(!this.less(item,a[p]))break;a[i]=a[p];i=p}a[i]=item;
  }
  pop(){
   const a=this.items,first=a[0],last=a.pop();
   if(a.length){let i=0;while(i*2+1<a.length){let child=i*2+1;
    if(child+1<a.length&&this.less(a[child+1],a[child]))child++;
    if(!this.less(a[child],last))break;a[i]=a[child];i=child;
   }a[i]=last}return first;
  }
  get length(){return this.items.length}
 }
 function prepare(map,rules){
  const {n,m}=map,size=n*m;
  if(!Number.isInteger(n)||!Number.isInteger(m)||n<=0||m<=0||map.land?.length!==size||!Array.isArray(map.sites)||!rules?.terrain)throw Error('地图或地形规则无效');
  const land=map.land.slice(),owner=new Int32Array(size).fill(-1),sites=map.sites.map(s=>({...s,id:siteId(s,map)})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  const ids=new Map();
  sites.forEach((s,index)=>{
   if(ids.has(s.id)||!['city','fort','pass'].includes(s.type)||!Array.isArray(s.tiles)||!s.tiles.length)throw Error('城关 ID 或占地无效 · '+s.id);
   ids.set(s.id,index);
   for(const tile of s.tiles){
    if(!Number.isInteger(tile)||tile<0||tile>=size||owner[tile]!==-1)throw Error('城关占地重叠或越界 · '+s.id);
    owner[tile]=index;land[tile]=s.type==='city'?'城池':s.type==='fort'?'城寨':'关隘';
   }
  });
  const validCost=x=>Number.isFinite(x)&&x>0;
  // Site footprints replace underlying terrain, as in older exported maps.
  const blocked=land.map((t,i)=>owner[i]===-1&&t!=='水域'&&map.access?.[i]===0&&validCost(rules.terrain[t]?.[0]?.[0]));
  const costs=land.map((t,i)=>blocked[i]?null:rules.terrain[t]?.[0]??null);
  const pass=costs.map(c=>validCost(c?.[0]));
  // Water transitions use the same designated shore links as the battle map.
  const shoreLinks=new Map();
  for(const s of sites)if(s.port&&['port','ferry'].includes(s.port.kind))for(const a of s.tiles)for(const b of s.port.waterTiles||[]){
   if(!shoreLinks.has(a))shoreLinks.set(a,new Set());shoreLinks.get(a).add(b);
  }
  const shoreStep=(a,b)=>{
   const aw=land[a]==='水域',bw=land[b]==='水域';
   return aw===bw||!!shoreLinks.get(aw?b:a)?.has(aw?a:b);
  };
  const adj=Array.from({length:size},(_,k)=>neighbors(n,m,k).filter(j=>pass[j]&&shoreStep(k,j)));
  return {n,m,size,land,owner,sites,ids,costs,pass,adj,validCost,blocked};
 }
 function replay(ctx,tiles,from,to){
  const {sites,ids,owner,adj,pass,costs,validCost}=ctx;
  const a=ids.get(from),b=ids.get(to);
  if(a===undefined||b===undefined||a===b||sites[a].type!=='city'||sites[b].type!=='city'||!Array.isArray(tiles)||!tiles.length)return null;
  const touches=(tile,site)=>sites[site].tiles.some(p=>adj[p].includes(tile));
  if(!touches(tiles[0],a)||!touches(tiles.at(-1),b))return null;
  const seen=new Set(),via=[],costByKind=Array.from({length:4},()=>0);
  for(let i=0;i<tiles.length;i++){
   const tile=tiles[i],site=sites[owner[tile]];
   if(!Number.isInteger(tile)||!pass[tile]||seen.has(tile)||i&&!adj[tiles[i-1]].includes(tile))return null;
   seen.add(tile);
   if(site?.type==='city')return null;
   if(site&&!via.includes(site.id))via.push(site.id);
   if(i>0)for(let k=0;k<costByKind.length;k++){
    const cost=costs[tile]?.[k];
    costByKind[k]=costByKind[k]===null||!validCost(cost)?null:costByKind[k]+cost;
   }
  }
  return {id:'route:'+hash(JSON.stringify([from,to,tiles])),tiles:tiles.slice(),via,costByKind};
 }
 function regions(ctx){
  const {size,sites,owner,pass,adj,costs}=ctx;
  const region=new Int32Array(size).fill(-1),distance=new Float64Array(size).fill(Infinity),heap=new Heap();
  sites.forEach((s,rank)=>{
   if(s.type!=='city')return;
   for(const tile of s.tiles){distance[tile]=0;region[tile]=rank;heap.push({tile,rank,cost:0})}
  });
  while(heap.length){
   const {tile,rank,cost}=heap.pop();
   if(distance[tile]!==cost||region[tile]!==rank)continue;
   for(const next of adj[tile]){
    if(!pass[next]||owner[next]>=0&&sites[owner[next]].type==='city'&&owner[next]!==rank)continue;
    const value=cost+costs[next][0];
    if(value>distance[next]||value===distance[next]&&rank>=region[next])continue;
    distance[next]=value;region[next]=rank;heap.push({tile:next,rank,cost:value});
   }
  }
  return region;
 }
 // Find a route within the two transport regions. City footprints are terminals.
 function pathBetween(ctx,region,a,b,avoid=new Set()){
  const {size,sites,owner,adj,costs}=ctx;
  const distance=new Float64Array(size).fill(Infinity),previous=new Int32Array(size).fill(-1),heap=new Heap();
  const target=new Set(sites[b].tiles.flatMap(tile=>adj[tile]));
  for(const tile of new Set(sites[a].tiles.flatMap(tile=>adj[tile]))){
   if(owner[tile]>=0&&sites[owner[tile]].type==='city'||avoid.has(tile)||region[tile]!==a&&region[tile]!==b)continue;
   distance[tile]=0;heap.push({tile,rank:0,cost:0});
  }
  while(heap.length){
   const {tile,cost}=heap.pop();if(distance[tile]!==cost)continue;
   if(target.has(tile)){
    const path=[];for(let k=tile;k>=0;k=previous[k])path.push(k);
    return path.reverse();
   }
   for(const next of adj[tile]){
    if(region[next]!==a&&region[next]!==b||avoid.has(next))continue;
    if(owner[next]>=0&&ctx.sites[owner[next]].type==='city')continue;
    const value=cost+costs[next][0];
    if(value>=distance[next])continue;
    distance[next]=value;previous[next]=tile;heap.push({tile:next,rank:0,cost:value});
   }
  }
  return null;
 }
 function build(map,rules,options={}){
  const ctx=prepare(map,rules),{size,sites,owner,adj,pass}=ctx;
  const region=regions(ctx),pairs=new Set();
  for(let tile=0;tile<size;tile++)if(region[tile]>=0)for(const next of adj[tile]){
   const a=region[tile],b=region[next];
   if(b>=0&&a!==b)pairs.add(Math.min(a,b)+'-'+Math.max(a,b));
  }
  const routesByPair=new Map(),rejectedOverrides=[];
  const maxRoutes=Math.max(1,Math.min(3,options.maxRoutes??2));
  for(const key of [...pairs].sort()){
   const [a,b]=key.split('-').map(Number),first=pathBetween(ctx,region,a,b);
   if(!first)continue;
   const paths=[first];
   // Exclude the interior of existing routes, including a one-cell buffer.
   // This avoids counting tiny detours around the same pass as independent roads.
   const avoid=new Set();
   while(paths.length<maxRoutes){
    for(const path of paths){
     for(const tile of path)if(owner[tile]>=0&&sites[owner[tile]].type!=='city')avoid.add(tile);
     for(const tile of path.slice(2,-2)){
      avoid.add(tile);for(const neighbor of adj[tile])avoid.add(neighbor);
     }
    }
    const alternative=pathBetween(ctx,region,a,b,avoid);
    if(!alternative||alternative.length>first.length*1.8||alternative.length===first.length&&alternative.every((v,i)=>v===first[i]))break;
    paths.push(alternative);
   }
   routesByPair.set(sites[a].id+'\0'+sites[b].id,paths);
   routesByPair.set(sites[b].id+'\0'+sites[a].id,paths.map(p=>p.slice().reverse()));
  }
  for(const override of options.overrides??[]){
   const {from,to,tiles}=override;
   const route=replay(ctx,tiles,from,to),a=ctx.ids.get(from),b=ctx.ids.get(to);
   if(route&&tiles.some(tile=>region[tile]!==a&&region[tile]!==b)){
    rejectedOverrides.push({from,to,reason:'路线经过第三方辖区'});continue;
   }
   if(!route){rejectedOverrides.push({from,to,reason:'路线端点、占地或通行无效'});continue}
   const key=from+'\0'+to,paths=routesByPair.get(key)??[];
   routesByPair.set(key,[tiles.slice(),...paths.filter(p=>p.join(',')!==tiles.join(','))].slice(0,maxRoutes));
   const reverse=to+'\0'+from,back=tiles.slice().reverse(),reversePaths=routesByPair.get(reverse)??[];
   routesByPair.set(reverse,[back,...reversePaths.filter(p=>p.join(',')!==back.join(','))].slice(0,maxRoutes));
  }
  const edges=[];
  for(const [key,paths] of [...routesByPair].sort(([a],[b])=>a<b?-1:a>b?1:0)){
   const [from,to]=key.split('\0'),routes=paths.map(p=>replay(ctx,p,from,to)).filter(Boolean);
   if(routes.length)edges.push({from,to,routes});
  }
  const regionByTile=Array.from(region,i=>i<0?null:sites[i].id);
  const connected=new Set(edges.flatMap(e=>[e.from,e.to]));
  const cities=sites.filter(s=>s.type==='city');
  const mapId=String(options.mapId??('asia:'+map.n+'x'+map.m+':'+(map.localLookup?.[0]??0)));
  const revision=hash(JSON.stringify([version,mapId,ctx.land,ctx.blocked,sites.map(s=>[s.id,s.type,s.tiles]),rules.terrain,edges]));
  return {version,mapId,revision,regionByTile,edges,diagnostics:{
   isolatedCities:cities.filter(s=>!connected.has(s.id)).map(s=>s.id),
   unassignedLand:regionByTile.reduce((sum,v,i)=>sum+(v===null&&pass[i]?1:0),0),
   routeCount:edges.reduce((sum,e)=>sum+e.routes.length,0),rejectedOverrides
  }};
 }
 function validate(map,rules,geography){
  const errors=[];
  if(!geography||geography.version!==version||typeof geography.mapId!=='string'||typeof geography.revision!=='string')return ['地图契约版本或标识无效'];
  const ctx=prepare(map,rules),{regionByTile,edges}=geography,expectedRegions=regions(ctx);
  if(!Array.isArray(regionByTile)||regionByTile.length!==ctx.size)errors.push('辖区数组长度无效');
  else for(let i=0;i<regionByTile.length;i++){
   const id=regionByTile[i],index=ctx.ids.get(id);
   if(id!==null&&(index===undefined||ctx.sites[index].type!=='city'||!ctx.pass[i]))errors.push('辖区引用无效 · '+i);
   const expected=expectedRegions[i]<0?null:ctx.sites[expectedRegions[i]].id;
   if(id!==expected)errors.push('辖区归属不符 · '+i);
  }
  if(!Array.isArray(edges))return [...errors,'路线边数组无效'];
  const ids=new Set(),pairs=new Set();
  for(const edge of edges){
   const key=edge.from+'\0'+edge.to;
   if(pairs.has(key)||!Array.isArray(edge.routes)||!edge.routes.length){errors.push('重复或空路线边 · '+key);continue}
   pairs.add(key);
   const reverse=edges.find(e=>e.from===edge.to&&e.to===edge.from);
   if(!reverse)errors.push('缺少反向路线边 · '+key);
   for(const route of edge.routes){
    const expected=replay(ctx,route.tiles,edge.from,edge.to);
    if(!expected||JSON.stringify(expected)!==JSON.stringify(route)||ids.has(route.id))errors.push('路线重放失败 · '+route.id);
    if(route.tiles?.some(tile=>regionByTile[tile]!==edge.from&&regionByTile[tile]!==edge.to))errors.push('路线经过第三方辖区 · '+route.id);
    ids.add(route.id);
   }
  }
  return errors;
 }
 return {version,neighbors,siteId,build,validate};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.AsiaStrategic;
