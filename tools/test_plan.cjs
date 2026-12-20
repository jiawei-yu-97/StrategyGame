const assert=require('node:assert/strict');
const fs=require('node:fs');
const code=['officers','battle','domestic','policy','siege','grain','ai-tactics','ai-economy','ai-plan'].map(f=>f==='battle'?require('./battle_source.cjs')():fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
// One opening action per fixture, no campaign rollout.
for(const id of ['','qishan','shu','jiang'])for(const full of [false,true]){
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
 assert(state.missions.length&&state.trace.some(e=>e.defense?.every(c=>c.alternatives.length===3)));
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
  assert(state.missions.some(m=>m.type==='RELIEVE_SIEGE'&&m.targetSite===c.p));
  assert.equal(state.trace.filter(e=>e.event==='plan').at(-1).urgent,true);
 }

}
console.log('AI opening checks passed in all eight modes');
