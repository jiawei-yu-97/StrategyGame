const assert=require('node:assert/strict');
const fs=require('node:fs');
const code=['officers','battle','domestic','policy','siege','grain','ai-tactics','ai-economy','ai-plan'].map(f=>f==='battle'?require('./battle_source.cjs')():fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert','location',code+'\n('+test.toString()+')()')(assert,{search:'?full'});
function test(){
 init(0,2);AIPlan.init(2,1);
 const snapshot=()=>JSON.stringify({army,towns:[...towns],historyLog,state:AIPlan.state,round,side});
 const before=snapshot(),plan=AIPlan.preview(1);
 assert(plan.missions.length);
 assert.equal(snapshot(),before,'preview must not mutate the game or planner state');
 console.log('strategy preview isolation passed');

 const city0=towns.get(sources[0]),u=stationed(city0)[0];
 assert(u);u.org=40;u.train=4;city0.grain=1e7;
 const gain=20*(1+u.t/250+city0.build[5]*.15);
 round++;begin(0);assert.equal(u.org,40+Math.round(gain));
 for(const c of towns.values())if(c.s===0&&!isGate(c.p)){c.pop=0;c.grain=0}
 // Half of the local ration: civilians are 0 here, cavalry eat double in garrison.
 const ration=(stationed(city0).reduce((n,v)=>n+v.hp*(v.k===1?2:1),0)+city0.res)*Grain.config.garrison;
 city0.grain=ration*.5;u.org=40;
 round++;begin(0);assert.equal(u.grainInfo.shortage,.5);
 assert.equal(u.org,35+Math.round(gain*.5));
 const org=u.org;begin(0);assert.equal(u.org,org);
 console.log('full rest with full and partial rations passed');
 const c=city0;
 c.grain=100000;c.res=5000;c.gear=[5000,0,0];c.free.push('test');
 const source={p:c.p,s:0,enemyETA:9,minimum:1e7},target={p:sources[1],s:0,enemyETA:2,imminent:5000,garrison:100};
 const recruitNow=()=>AIEconomy.mobilize(0,[source,target],()=>1);
 assert.equal(recruitNow().length,0);source.minimum=0;
 const event=recruitNow()[0];assert(event);assert.equal(event.amount,4900);
 assert.equal(c.res,100);assert.equal(c.gear[0],100);
 assert.equal(army[event.unitId].home,c.p);assert(generals[event.unitId]);
 console.log('mobilization costs and source defense passed');
}
