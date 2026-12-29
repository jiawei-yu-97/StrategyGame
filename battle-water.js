'use strict';
// Water changes the effective combat type. The stored unit type stays intact.
const BattleWater=(()=>{
 const ports=new WeakMap();
 const isWater=(map,k)=>map.land?.[k]==='水域';
 function portLinks(map){
  if(ports.has(map))return ports.get(map);
  const links=new Map();
  for(const site of map.sites||[])if(site.port&&['port','ferry'].includes(site.port.kind)){
   for(const tile of site.tiles||[])for(const water of site.port.waterTiles||[]){
    if(!links.has(tile))links.set(tile,new Set());
    links.get(tile).add(water);
   }
  }
  ports.set(map,links);return links;
 }
 function canStep(map,from,to){
  const a=isWater(map,from),b=isWater(map,to);
  if(a===b)return true;
  const shore=a?to:from,water=a?from:to;
  return portLinks(map).get(shore)?.has(water)??false;
 }
 const effectiveKind=(map,k,originalKind)=>isWater(map,k)?2:originalKind;
 const aptitudeKind=(map,k,originalKind)=>isWater(map,k)?4:originalKind;
 return {isWater,canStep,effectiveKind,aptitudeKind};
})();
globalThis.BattleWater=BattleWater;
