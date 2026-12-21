const assert=require('node:assert/strict'),fs=require('node:fs');
const code=['officers','grain','battle','domestic','policy','siege'].map(f=>f==='battle'?require('./battle_source.cjs')():fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
for(const id of ['guanzhong','shu','','qishan','jieting','caozhen','jiang'])for(const full of ['', '&full'])for(const faction of [0,1]){
 new Function('location','assert','faction',code+'\n('+check.toString()+')()')({search:'?scenario='+id+full},assert,faction)
}
function check(){
 init(faction);
 assert(!result());
 assert(army.every(u=>u.home==null?lines[u.s][u.p]:towns.get(u.home).s===u.s));
 assert(army.every(u=>Number.isFinite(u.org)));
 const people=[...generals,...[...towns.values()].flatMap(c=>[c.gov,...c.free])].filter(n=>n&&n!==actingGovernor);
 assert.equal(people.length,new Set(people).size);
 assert(people.every(n=>officers[n]));
 if(invasion){
  assert.equal(names[towns.get(anchor('南郑')).s],'张鲁军');
  assert.equal(names[towns.get(anchor('长安')).s],'曹军');
  assert(army.filter(u=>u.s>=2).every(u=>u.home!=null));
  assert.equal(siteAt.get(city).type,'fort');assert.equal(cities.get(city).length,1);
  const fort=towns.get(city);assert.equal(fort.cash+fort.grain+fort.pop+fort.res,0);
  assert(transferTurns(city,anchor('成都'),1)>0);
  const blocked=exits.get(city).map(p=>({p,hp:1,s:0,home:null}));
  army.unshift(...blocked);assert.equal(transferTurns(city,anchor('成都'),1),null);army.splice(0,blocked.length);
 }
 if(campaign){
  assert(army.every(u=>u.home==null||exits.get(u.home).length));
  towns.get(sources[1-faction]).s=faction;assert(!result());
  round=scenario?.limit||40;assert(!result(true));
  for(const c of towns.values())if(!isGate(c.p))c.s=faction;
  assert(!result());
  for(const u of army)if(u.s!==faction)u.hp=0;
  assert.equal(result()[0],faction)
 }else if(scenarioId==='guanzhong'){
  towns.get(sources[1-faction]).s=faction;assert(!result());
  for(const u of army)if(u.s===1-faction)u.hp=0;
  assert.equal(result()[0],faction)
 }else if(scenario?.objectiveMode){
  round=scenario.limit-1;assert(!result(true));round++;assert.equal(result(true)[0],1);
  towns.get(city).s=0;assert.equal(result()[0],0)
 }
}
console.log('Seven scenarios, two modes and both sides passed');
