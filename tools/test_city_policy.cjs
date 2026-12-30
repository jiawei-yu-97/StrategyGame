// Per-city tax, draft and 外调上限 (grain sharing), Charlie 2026-12-23.
const HUNGER=new Function(require('node:fs').readFileSync(require.resolve('../officers.js'),'utf8')+'\n'+require('node:fs').readFileSync(require.resolve('../game-data.js'),'utf8')+'\nreturn rules.hunger;')();
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const code=['officers','grain','battle','domestic','policy','siege'].map(f=>f==='battle'?require('./battle_source.cjs')():fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert','location',code+'\n('+test.toString()+')()')(assert,{search:'?full'});
function test(){
 // Two cities of one side with different tax: each keeps its own tax and income in one settle.
 init();
 const mine=[...towns.values()].filter(c=>c.s===campaignSide&&!isGate(c.p));
 assert(mine.length>=2,'player needs two non-gate cities');
 const [a,b]=mine;
 // 本测试比较税收，清除开局驻军和关隘预备役的军饷干扰。
 army=[];for(const c of towns.values()){c.res=0;c.salaryDebt=0}
 for(const c of [a,b]){c.gov=actingGovernor;c.budget=[0,0,0];c.pop=100000;c.pros=50;c.cash=0;c.res=0;c.build=[0,0,0,0,0,0]}
 a.tax=10;b.tax=30;
 settle(campaignSide);
 assert.equal(a.tax,10);assert.equal(b.tax,30);
 assert(a.cash>0&&b.cash>0,`income a=${a.cash} b=${b.cash}`);
 assert(Math.abs(b.cash/a.cash-3)<0.02,`income ratio ${b.cash/a.cash}`);
 // A city with no tax set gets the current defaults at startRealm.
 init();
 assert([...towns.values()].filter(c=>c.s===campaignSide&&!isGate(c.p)).every(c=>c.tax===domesticRules.taxNeutral&&c.draft===domesticRules.draftDefault&&c.grainShare===Grain.config.shareDefault));
}
// Grain sharing: a city with 外调上限 0 sends nothing; 25 sends at most a quarter of its surplus.
const src=fs.readFileSync('grain.js','utf8');
function forecastWith(share){
 const context={console,Map,Set,Math,Number,round:1,side:0,army:[],towns:new Map(),area:Array.from({length:3},()=>({owner:-1})),rules:{hunger:HUNGER.slice(0,2)},historyLog:[],isGate:()=>false,perimeter:p=>[p],roadLinks:p=>({0:[1],1:[0,2],2:[1]})[p]||[],place:p=>String(p)};
 context.stationed=c=>context.army.filter(u=>u.hp&&u.home===c.p);
 vm.createContext(context);vm.runInContext(src+'\nthis.G=Grain',context);
 const giver={p:0,s:0,pop:1000,res:0,reserveOrg:100,grain:1000,cash:0,build:[0,0,0,0,0,0],grainShare:share};
 const needy={p:2,s:0,pop:1000,res:3000,reserveOrg:100,grain:0,cash:0,build:[0,0,0,0,0,0]};
 context.towns.set(0,giver);context.towns.set(2,needy);
 return {giver,needy,f:context.G.forecast(0)};
}
{
 const none=forecastWith(0);
 assert.equal(none.f.cities.get(0).exports.length,0);
 assert.equal(none.f.cities.get(2).imports.length,0);
 assert.equal(none.f.cities.get(2).localSupplied,none.f.cities.get(2).production);
 const quarter=forecastWith(25).f.cities.get(0).exports[0];
 const available=none.giver.grain+none.f.cities.get(0).production;
 assert(quarter.sent<=available*.25+1e-9&&quarter.sent>0,`sent ${quarter.sent}`);
 const def=forecastWith(undefined).f.cities.get(0).exports[0],half=forecastWith(50).f.cities.get(0).exports[0];
 assert(Math.abs(def.sent-available*.5)<1e-9&&Math.abs(half.sent-available*.5)<1e-9,`default ${def.sent} 50% ${half.sent}`);
}
console.log('Per-city tax, draft and grain sharing passed');
