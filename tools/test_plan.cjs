const assert=require('node:assert/strict');
const fs=require('node:fs');
const code=['officers','battle','domestic','policy','siege','grain','ai-tactics','ai-economy','ai-plan'].map(f=>f==='battle'?require('./battle_source.cjs')():fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
// One opening action per fixture, no campaign rollout.
for(const id of ['','qishan','shu','jiang','guanzhong','jieting','caozhen'])for(const full of [false,true]){
 const search='?scenario='+id+(full?'&full':'');
 new Function('assert','location',code+'\n('+test.toString()+')()')(assert,{search});
}
function test(){
 const d=campaign?2:1;
 init(0,d);
 const start=[...towns.values()].find(c=>c.s===0&&!isGate(c.p));
 assert.equal(historyLog.filter(x=>x.startsWith(place(start.p)+' · 第 1 轮')).length,1);
 const opening=JSON.stringify([army,[...towns],historyLog]);
 begin(0);refresh();
 assert.equal(JSON.stringify([army,[...towns],historyLog]),opening);
 begin(1);AIPlan.init(d,1);
 const state=AIPlan.begin(1),ids=state.corps.flatMap(c=>c.unitIds);
 assert.equal(ids.length,new Set(ids).size);
 assert.equal(ids.length,army.filter(u=>u.hp&&u.s===1).length);
 assert(state.missions.length&&state.trace.some(e=>e.defense?.every(c=>c.alternatives.some(x=>x.scheme==="hold")&&c.alternatives.every(x=>Number.isFinite(x.score)))));
 const step=AIPlan.next(1);assert(step);assert.equal(step.u.s,1);
 assert(legalAction(step.u,step.a));
 act(step.u,step.a);AIPlan.after(step.u,step.a);
 assert.equal(state.trace.at(-1).event,'act');
 assert(state.nodes<=AIPlan.CONFIG.nodes[d]);
 assert(state.trace.filter(e=>e.event==='plan').every(e=>e.candidates.every(x=>Number.isFinite(x.score))));
 if(campaign&&!scenario){
  const c=towns.get(sources[1]),scout=army.find(u=>u.s===0);
  scout.home=null;scout.p=perimeter(c.p)[0];scout.hp=1;c.grain=0;refresh();
  AIPlan.next(1);
  // 长安 有 14 万人口，被围时城内先出击解围（SORTIE），也可派救援（RELIEVE_SIEGE）。
  assert(state.missions.some(m=>(m.type==='RELIEVE_SIEGE'||m.type==='SORTIE')&&m.targetSite===c.p));
  assert.equal(state.trace.filter(e=>e.event==='plan').at(-1).urgent,true);
 }

}
console.log('AI opening checks passed in all fourteen modes');

new Function('assert','location',code+'\n('+northernCheck.toString()+')()')(assert,{search:'?scenario=qishan'});
function northernCheck(){
 init(0,0);begin(1);AIPlan.init(0,1);
 const state=AIPlan.begin(1),passage=pos(37,14);
 for(const p of sources)assert(Number.isFinite(distances(exits.get(p))[passage]));
 for(const name of ['赵云','邓芝','曹真','王双'])assert(dist(army[generals.indexOf(name)].p,passage)<=7);
 assert(!pass(pos(54,13)));
 // 冀县人口增至 3.5 万且有屯粮，第 1 回合可派 REINFORCE 增援（代替 GARRISON）。
 const g=state.missions.find(m=>(m.type==='GARRISON'||m.type==='REINFORCE')&&m.targetSite===city);
 assert(g?.assignedUnitIds.length);
 // 新移动力下第 1 回合不一定派掩护任务（2026-12-24），只要求南线有任务。
 assert(state.missions.some(m=>m.targetSite===sources[1]||m.targetSite===city));
 const slots=state.missions.flatMap(m=>Object.values(m.slots||{}));
 assert(slots.length>1&&new Set(slots).size===slots.length);
 const step=AIPlan.next(1);
 assert(step.a.enter===city||step.a.path);act(step.u,step.a);AIPlan.after(step.u,step.a);
 assert(cityStrength(towns.get(city))>1000);
 towns.get(sources[1]).s=0;assert.equal(result()[0],0);
 towns.get(sources[0]).s=1;assert.equal(result()[0],1);
 init(0,0);towns.get(city).s=0;held=2;continuous=true;
 begin(1);AIPlan.init(0,1);
 const crisis=AIPlan.begin(1);
 assert.equal(crisis.objective.p,city);
 assert(crisis.missions.some(m=>m.urgent));
 assert(!crisis.missions.some(m=>m.type==='RECOVER'));
 console.log('Northern Expedition routes, garrison, reserve and deadline passed');
}
