'use strict';
// 将东汉汉中运行时开局作为工作台的基础快照。
(()=>{
 const source=globalThis.HanzhongScenarioSource;
 if(!source)throw Error('请先加载汉中剧本');
 const copy=StudioScenarioRuntime.copy;
 StudioScenarioRuntime.registerBase(source.id,()=>{
  const cities=copy(source.cities);
  for(const site of source.map.sites){
   if(site.type!=='city'&&!hanzhongV2Config.mapPopulation[site.id])continue;
   const population=source.id==='hanzhong-donghan'?hanzhongV2Config.mapPopulation[site.id]:null;
   if(!cities[site.name]){
    const city=defaultCityData();
    city.pop=population?.pop??city.pop;
    city.grain=Grain.initialStock(city);
    cities[site.name]=city;
   }
   if(population)Object.assign(cities[site.name],population);
  }
  return {scenario:copy(source.scenario),districts:copy(source.districts),guards:copy(source.guards),cities,
   roster:copy(source.roster),deployment:{},stationed:{},unaffiliated:{}};
 });
})();
