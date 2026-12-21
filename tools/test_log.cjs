const assert=require('node:assert/strict');
const fs=require('node:fs');
const files=['officers','battle','domestic','policy','siege','grain','ai-tactics','ai-economy','ai-plan','battle-log'];
const code=files.map(f=>f==='battle'?require('./battle_source.cjs')():fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert','location','globalThis',code+'\n('+test.toString()+')()')(assert,{search:''},{ });
function test(){
 const snapshot=()=>({version:2,scenarioId,campaign,player:0,round,side,held,secured,continuous,towns:[...towns],army,generals,caps,policies,transfers,historyLog,ai:AIPlan.state,settled:Grain.settle.last});
 globalThis.BattleLog.configure(snapshot);AIPlan.init(1,1);init(0,1);
 let log=globalThis.BattleLog.export();
 assert.equal(log.snapshots[0].phase,'initial');
 assert(log.events.some(e=>e.type==='turn'));
 const rations=log.events.filter(e=>e.type==='ration');assert(rations.length);
 for(const ration of rations)for(const source of ration.sources){assert(source.path.length);assert.equal(source.path[0],source.city);const u=army[ration.unit];assert.equal(source.path.at(-1),u.home??u.p);for(let i=1;i<source.path.length;i++)assert(roadLinks(source.path[i-1],ration.side).includes(source.path[i]),'ration path must be connected')}
 begin(1);AIPlan.begin(1);
 const before=globalThis.BattleLog.export().events.length;
 const step=AIPlan.next(1);assert(step);assert(legalAction(step.u,step.a));
 const afterSearch=globalThis.BattleLog.export();
 assert.equal(afterSearch.events.filter(e=>e.type==='action').length,0,'search must not record simulated actions');
 const search=afterSearch.events.findLast(e=>e.type==='search');assert(search?.decisionId&&search.planId);
 act(step.u,step.a);AIPlan.after(step.u,step.a);
 log=globalThis.BattleLog.export();const action=log.events.findLast(e=>e.type==='action');
 assert(action?.before&&action.after);assert.equal(action.unit,step.u.id);assert.equal(action.decisionId,search.decisionId);assert.equal(action.planId,search.planId);
 assert(log.events.length>before);
 const serialized=JSON.stringify(log);const restored=JSON.parse(serialized);globalThis.BattleLog.restore(restored);
 for(let i=0;i<200;i++)globalThis.BattleLog.trace({event:'test',round,side,unit:step.u.id,index:i});
 const continued=globalThis.BattleLog.export();assert.equal(continued.events.length,restored.events.length+200);
 assert.equal(continued.events.at(-1).index,199);assert.equal(new Set(continued.events.map(e=>e.eventId)).size,continued.events.length);
 assert(continued.snapshots.every(s=>!s.battleLog));assert.doesNotThrow(()=>JSON.stringify(continued));
}
const {run,parse}=require('./ai_compare.cjs');
const snapshots=new Function('location','globalThis',code+`\n
globalThis.BattleLog.configure(()=>({version:2,scenarioId,campaign,player:0,round,side,held,secured,continuous,towns:[...towns],army,generals,caps,policies,transfers,historyLog,ai:AIPlan.state,settled:Grain.settle.last}));
AIPlan.init(0,1);init(0,1);return JSON.parse(JSON.stringify(globalThis.BattleLog.export())).snapshots`)({search:'?scenario=qishan'},{});
const results=snapshots.map(snapshot=>{
 const game=run(parse(['--scenario','qishan','--difficulty','0','--maxRounds','1']),['current','v0.2'],1,snapshot);
 delete game.seconds;return game
});
assert.deepEqual(results[0],results[1]);
console.log('Battle log regression passed');
