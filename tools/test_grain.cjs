const assert=require('assert'),vm=require('vm'),fs=require('fs');
const HUNGER=new Function(require('node:fs').readFileSync(require.resolve('../officers.js'),'utf8')+'\n'+require('node:fs').readFileSync(require.resolve('../game-data.js'),'utf8')+'\nreturn rules.hunger;')();
const src=fs.readFileSync('grain.js','utf8');
const context={console,Map,Set,Math,Number,round:1,side:0,army:[],towns:new Map(),area:Array.from({length:6},()=>({owner:-1})),rules:{hunger:HUNGER},historyLog:[],isGate:p=>p===4,perimeter:p=>p===0?[1]:[2],roadLinks:(p,s)=>({0:[1],1:[0,2,4],2:[1,3],3:[2],4:[1]})[p]||[],place:p=>String(p)};
context.stationed=c=>context.army.filter(u=>u.hp&&u.home===c.p);
vm.createContext(context);vm.runInContext(src+'\nthis.G=Grain',context);const G=context.G;
const city={p:0,s:0,pop:100,res:0,reserveOrg:100,grain:0,cash:100,build:[0,0,0,0,0,0]};context.towns.set(0,city);G.init();assert.equal(city.grain,250);assert.equal(G.cap(city),1000);
const a={id:0,s:0,p:2,home:null,hp:100,org:100},b={id:1,s:0,p:3,home:null,hp:100,org:100};context.army.push(a,b);
let f=G.forecast(0);assert.equal(f.cities.get(0).production,50);assert.equal(f.units.get(0).supplied,100);assert.equal(f.units.get(1).supplied,100);G.settle(0);assert.equal(city.grain,0);G.settle(0);assert.equal(city.grain,0);
context.round++;city.grain=0;f=G.forecast(0);assert.equal(f.units.get(0).supplied,87.5);assert.equal(f.units.get(1).supplied,12.5);G.settle(0);assert.equal(a.hungry,1);assert.equal(a.org,98.75);
const enemy={id:2,s:1,p:1,home:null,hp:1,org:100};context.army.push(enemy);assert(G.besieged(city));assert.equal(G.buy(city,20),false);assert.equal(G.forecast(0).cities.get(0).production,0);context.army.pop();assert(!G.besieged(city));assert.equal(G.buy(city,100),50);assert.equal(G.buy(city,1),false);
// The closer city exhausts its stock. Use a second source and reset hunger only at settlement.
context.round++;context.army=[a];a.p=1;
const second={...city,p:3,grain:300,pop:200};context.towns.set(3,second);
city.grain=0;
f=G.forecast(0);
assert.deepEqual(Array.from(f.units.get(0).sources,x=>[x.city,x.amount]),[[0,25],[3,75]]);
assert.equal(a.hungry,1);
G.settle(0);assert.equal(a.hungry,0);
context.round++;context.area[2].owner=1;city.grain=0;a.carriedGrain=0;
assert.equal(G.forecast(0).units.get(0).shortage,.75);
context.area[2].owner=-1;
const gate={...city,p:4,pop:0,res:20,grain:0};context.towns.set(4,gate);
a.home=a.p=4;
f=G.forecast(0);assert.equal(f.units.get(0).demand,50);assert(Math.abs(f.cities.get(0).fieldSupplied-25)<1e-9);
second.s=1;a.home=a.p=0;city.res=10;city.grain=0;enemy.p=1;context.army.push(enemy);
G.settle(0);assert.equal(city.grainHunger,1);assert.equal(city.pop,100);
context.round++;G.settle(0);assert.equal(city.pop,99);assert.equal(a.hp,99);assert.equal(city.res,9);
second.s=0;second.grain=G.cap(second);assert.equal(G.buy(second,50),false);
second.grain-=100;assert.equal(G.buy(second,50),50);context.side=1;assert.equal(G.buy(second,50),false);
// Forecast reflects changes immediately without overwriting the last settlement.
context.round++;context.army=[a];a.carriedGrain=0;a.home=null;a.p=2;a.hp=100;city.pop=100;city.res=0;city.grain=0;second.s=1;context.area[2].owner=-1;
const settled=a.grainInfo, before=city.grain;
let live=G.preview(a);assert(live.reachable);assert(live.shortage>0);assert.strictEqual(a.grainInfo,settled);assert.equal(city.grain,before);
context.side=0;city.cash=100;city.grainBuyRound=-1;assert(G.buy(city,50));assert(G.preview(a).shortage<live.shortage);assert.strictEqual(a.grainInfo,settled);
context.area[2].owner=1;live=G.preview(a);assert.equal(live.reachable,false);assert.equal(live.shortage,1);
context.area[2].owner=-1;a.home=a.p=0;assert.equal(G.preview(a).demand,100);
console.log('Grain allocation, forecast, fallback, siege, purchase and starvation passed');

// Conservation includes production, local and field consumption, transport loss and carried stock.
context.round++;context.area.forEach(x=>x.owner=-1);city.s=second.s=0;city.pop=second.pop=100;city.res=second.res=0;city.grain=0;second.grain=100;
const field={id:30,s:0,k:0,p:2,home:null,hp:10,org:100,carriedGrain:5},blocker={id:31,s:1,p:1,home:null,hp:1,org:100};context.army=[field,blocker];
const totalBefore=city.grain+second.grain+field.carriedGrain,check=G.forecast(0),rows=[...check.cities.values()],production=rows.reduce((n,r)=>n+r.production,0),local=rows.reduce((n,r)=>n+r.localSupplied,0),transportLoss=rows.flatMap(r=>r.exports).reduce((n,t)=>n+t.loss,0),consumption=check.units.get(field.id).supplied+check.demands.filter(d=>d.gate).reduce((n,d)=>n+d.gateInfo.supplied,0);
assert(rows.some(r=>r.exports.length),'fixture must transport grain');assert.equal(check.units.get(field.id).shortage,0);
G.settle(0);const totalAfter=city.grain+second.grain+field.carriedGrain;
assert(Math.abs(totalBefore+production-local-consumption-transportLoss-totalAfter)<1e-7,'grain must be conserved');
const once=totalAfter;assert.equal(G.settle(0),null);assert.equal(city.grain+second.grain+field.carriedGrain,once);
console.log('Transport and carried-grain conservation passed');

// 非城市库存优先供给驻军和预备役，按需求比例分配；预测不改变库存。
context.round++;context.towns=new Map();gate.s=0;gate.res=20;gate.grain=30;context.towns.set(4,gate);
const localUnit={id:40,s:0,k:0,p:4,home:4,hp:100,org:100,carriedGrain:0};context.army=[localUnit];
const localForecast=G.forecast(0),localDemand=localForecast.demands.find(d=>d.gate===gate);
assert.equal(gate.grain,30);assert.equal(localForecast.units.get(40).supplied,25);assert.equal(localDemand.gateInfo.supplied,5);
G.settle(0);assert.equal(gate.grain,0);
context.round++;gate.grain=100;const surplus=G.forecast(0);assert.equal(surplus.units.get(40).shortage,0);assert.equal(surplus.siteRemaining.get(4),100-localUnit.hp*.5-gate.res*.5);
G.settle(0);assert.equal(gate.grain,surplus.siteRemaining.get(4));
console.log('Non-city local grain allocation and conservation passed');

// 可达城市有粮时先用据点库存，再向城市请求余缺。
context.round++;city.s=0;city.pop=0;city.res=0;city.grain=100;city.grainShare=100;context.towns.set(0,city);
gate.grain=30;gate.res=20;localUnit.hp=100;localUnit.carriedGrain=0;
const fallback=G.forecast(0),unitDemand=fallback.demands.find(d=>d.unit===localUnit),reserveDemand=fallback.demands.find(d=>d.gate===gate);
assert.equal(unitDemand.localUsed,25);assert.equal(reserveDemand.localUsed,5);
assert.equal(fallback.cities.get(0).fieldSupplied,30);assert.equal(fallback.units.get(40).shortage,0);
G.settle(0);assert.equal(gate.grain,0);assert.equal(city.grain,70);
