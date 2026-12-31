'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(require.resolve('../'+f),'utf8');
const prep=['asia-grid.js','asia-strategic.js','asia-map-crop.js','maps/asia-hanzhong.js'].map(read).join('\n')+'\n;globalThis.HanzhongMap=globalThis.AsiaV03Map;\n'+['officer-history.js','officer-history-sources.js','hanzhong-roster.js','hanzhong-v2.js','hanzhong-v2-studio.js'].map(read).join('\n');
const code=['officers','grain','battle','domestic','policy','siege'].map(f=>f==='battle'?require('./battle_source.cjs')(prep):read(f+'.js')).join('\n');
new Function('assert','location',code+'\n('+check.toString()+')()')(assert,{search:'?scenario=hanzhong&full'});
function check(){
 // init() also settles the first turn. Inspect the opening state before begin().
 initField();startRealm();Grain.init();refresh();
 const source=cityData.hanzhong,places=hanzhongV2Config.places;
 for(const [name,id] of Object.entries(places)){
  const site=[...siteAt.values()].find(s=>s.id===id);assert(site,'缺少地图城市 '+id);
  const c=towns.get(site.tiles[0]),expected=cityData['hanzhong-donghan'][site.name];assert(c&&expected,'缺少城市数据 '+name);
  assert.equal(c.pop,hanzhongV2Config.mapPopulation[id].pop,name+' 开局人口');
  assert.equal(c.populationTier,expected.populationTier,name+' 人口档位');
  assert(c.pop<=cityPopulationCap(c),name+' 人口超过上限');
  assert.equal(c.grain,expected.grain,name+' 开局官粮');
  assert(c.grain<=Grain.cap(c),name+' 开局官粮超过上限');
  assert(c.civilGrain>=c.pop*Grain.config.civilian,name+' 民粮不足一轮');
  const row=Grain.forecast(c.s).cities.get(c.p);
  assert(row&&!row.besieged&&row.civilShortage===0,name+' 开局民粮或封锁异常');
  assert(row.localSupplied+1e-6>=row.local,name+' 开局驻军缺粮');
 }
 assert.equal(Object.keys(source).length,Object.keys(places).length);
 for(const [id,expected] of Object.entries(hanzhongV2Config.mapPopulation)){
  const site=[...siteAt.values()].find(s=>s.id===id);assert(site,id);
  const c=towns.get(site.tiles[0]);assert.equal(c.pop,expected.pop,id+' 开局人口');
  assert(c.pop<=cityPopulationCap(c),id+' 人口超过上限');
  assert(c.grain<=Grain.cap(c),id+' 开局官粮超过上限');
  assert(c.civilGrain>=c.pop*Grain.config.civilian,id+' 民粮不足一轮');
 }
 const capital=[...siteAt.values()].find(s=>s.id==='city:jingzhao');
 assert.equal(towns.get(capital.tiles[0]).pop,hanzhongV2Config.mapPopulation['city:jingzhao'].pop,'长安仅计京兆尹');
 assert.equal(Object.keys(hanzhongV2Config.mapPopulation).length,14,'覆盖全部 14 个郡级辖区');
 console.log('汉中各城人口、容量与开局粮草测试通过');
}
