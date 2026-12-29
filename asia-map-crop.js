'use strict';
// Crop an already compiled campaign map without changing its source grid.
globalThis.AsiaMapCrop=(()=>{
 function crop(source,box,rules,options={}){
  const {left,top,right,bottom}=box;
  if(![left,top,right,bottom].every(Number.isInteger)||left<0||top<0||right>=source.n||bottom>=source.m||right<left||bottom<top||(left&1))throw Error('裁切范围无效');
  if(!globalThis.AsiaStrategic||!rules)throw Error('裁切需要战略地图模块和规则');
  const n=right-left+1,m=bottom-top+1,oldToNew=new Map(),localLookup=[],globalLookup={};
  const land=[],height=[],cover=[],access={},waters={};
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
   const old=y*source.n+x,i=land.length,k=source.localLookup[old];
   oldToNew.set(old,i);localLookup.push(k);globalLookup[k]=i;
   land.push(source.land[old]);height.push(source.height[old]);cover.push(source.cover[old]);
   if(source.access[old]!==undefined)access[i]=source.access[old];
   if(source.waters[old]!==undefined)waters[i]=source.waters[old];
  }
  const sites=[],siteFragments=[],omitted=[];
  for(const site of source.sites){
   const included=site.tiles.filter(i=>oldToNew.has(i));
   if(!included.length)continue;
   if(included.length!==site.tiles.length){
    omitted.push(site.name);siteFragments.push({id:site.id,name:site.name,type:site.type,
     centerIncluded:oldToNew.has(site.tiles[0]),tiles:included.map(i=>oldToNew.get(i))});continue;
   }
   const i=oldToNew.get(site.tiles[0]),x=i%n,y=Math.floor(i/n);
   const result={...site,x:x+.5,y:y+.5+(x&1)/2,tiles:site.tiles.map(i=>oldToNew.get(i))};
   if(site.port){
    const waterTiles=site.port.waterTiles.filter(i=>oldToNew.has(i)).map(i=>oldToNew.get(i));
    if(waterTiles.length)result.port={...site.port,waterTiles};else delete result.port;
   }
   sites.push(result);
  }
  const labels=source.labels.filter(v=>oldToNew.has(v.i)).map(v=>({...v,i:oldToNew.get(v.i)})),edges={};
  for(const [key,value] of Object.entries(source.edges||{})){
   const [a,b]=key.split('-').map(Number),x=oldToNew.get(a),y=oldToNew.get(b);
   if(x!==undefined&&y!==undefined)edges[Math.min(x,y)+'-'+Math.max(x,y)]=value;
  }
  const map={n,m,sites,labels,land,credits:source.credits,height,cover,access,waters,edges,localLookup,globalLookup,
   profile:source.profile,title:options.title||source.title,omitted,siteFragments};
  map.strategicGeography=globalThis.AsiaStrategic.build(map,rules,{mapId:options.mapId||'crop:'+source.strategicGeography.mapId+':'+[left,top,right,bottom].join(',')});
  return map;
 }
 function hanzhong(source,rules){
  const get=id=>{const site=source.sites.find(s=>s.id===id);if(!site)throw Error('汉中地图缺少城池 · '+id);return site};
  const changan=get('city:jingzhao'),south=[get('city:shu'),get('city:ba')];
  return crop(source,{left:0,top:0,right:Math.max(...changan.tiles.map(i=>i%source.n)),
   bottom:Math.max(...south.flatMap(s=>s.tiles.map(i=>Math.floor(i/source.n))))},rules,
   {title:'汉中之战 · 东亚 V2',mapId:'asia-v2-hanzhong'});
 }
 return {crop,hanzhong};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.AsiaMapCrop;
