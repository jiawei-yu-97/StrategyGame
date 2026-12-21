const assert=require('node:assert/strict');
const fs=require('node:fs');
const code=['officers','battle','domestic','policy','siege','grain','ai-tactics'].map(f=>f==='battle'?require('./battle_source.cjs')():fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert','location',code+'\n('+test.toString()+')()')(assert,{search:''});
function test(){
 init();refresh();
 const u=army.find(x=>x.s===side&&x.home==null&&options(x).some(a=>a.path));
 assert(u,'requires an active unit with legal movement');
 const mission={type:'CAPTURE',targetSite:city,constraints:{}};
 const before=JSON.stringify({army,towns:[...towns],area,lines,historyLog,held,secured,continuous});
 const move=options(u).find(a=>a.path);
 assert.equal(withPrediction([{id:u.id,a:move}],()=>army.find(x=>x.id===u.id).p,2),move.to);
 assert.equal(withPrediction([{id:u.id,a:{kind:99,to:-1}}],()=>true,2),null);
 assert.throws(()=>withPrediction([{id:u.id,a:move}],()=>{throw Error('probe')},2),/probe/);
 assert.equal(JSON.stringify({army,towns:[...towns],area,lines,historyLog,held,secured,continuous}),before);
 const restrained={...mission,constraints:{forbidLeavingSite:true}};
 const ctx=AITactics.context(side,2,[mission]);
 const ranked=AITactics.rank(u,restrained,ctx,2);
 assert(ranked.every(x=>!x.a.path),'hard constraint forbids moving');
 for(const d of [0,1,2]){
  const choices=AITactics.rank(u,mission,ctx,d);
  assert(choices.some(x=>x.a.path));
  assert(choices.every(x=>Number.isFinite(x.score)&&legalAction(u,x.a)));
  assert(choices.every(x=>Object.keys(x.parts).length===8));
 }
 for(const layer of ['movement','attack','focus','support','traffic'])assert.equal(ctx.map[layer].length,cells.length);
 assert.equal(JSON.stringify({army,towns:[...towns],area,lines,historyLog,held,secured,continuous}),before);
 console.log('corps evaluation, isolation and constraints passed');
}
