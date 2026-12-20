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
 const chosen=AITactics.choose(u,restrained,{difficulty:2});
 assert(!chosen?.path,'hard constraint forbids moving');
 const result=AITactics.search([u.id],()=>mission,{difficulty:2,nodes:2,ms:1000});
 assert(result.nodes<=2);assert(result.step);assert(options(u).some(a=>a.kind===result.step.a.kind&&a.to===result.step.a.to));
 assert.equal(JSON.stringify({army,towns:[...towns],area,lines,historyLog,held,secured,continuous}),before);
 const medium=AITactics.search([u.id],()=>mission,{difficulty:1,nodes:2,ms:1000});
 assert(medium.step);assert(medium.nodes<=2);
 assert.equal(JSON.stringify({army,towns:[...towns],area,lines,historyLog,held,secured,continuous}),before);
 console.log('tactical isolation, constraints and node budget passed');
}
