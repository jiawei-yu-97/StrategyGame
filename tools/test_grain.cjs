const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const hunger=new Function(fs.readFileSync('officers.js','utf8')+'\n'+require('./scenario_source.cjs').source()+'\nreturn rules.hunger;')();
const context={console,Map,Set,Math,Number,round:1,side:0,army:[],towns:new Map(),
 area:Array.from({length:6},()=>({owner:-1})),rules:{hunger,siteStorage:{grain:10000},cargo:100},
 historyLog:[],isGate:p=>p===4,perimeter:p=>p===0?[1]:[2],
 roadLinks:p=>({0:[1],1:[0,2,4],2:[1,3],3:[2],4:[1]})[p]||[],place:p=>String(p)};
context.stationed=c=>context.army.filter(u=>u.hp&&u.home===c.p);
vm.createContext(context);vm.runInContext(fs.readFileSync('grain.js','utf8')+'\nthis.G=Grain',context);
const G=context.G;
const city={p:0,s:0,pop:100,res:0,reserveOrg:100,grain:0,cash:100,build:[0,0,0,0,0,0]};
context.towns.set(0,city);G.init();
assert.equal(city.grain,250);assert.equal(G.cap(city),1000);assert.equal(G.civilDays(city),10);
{
 city.grain=500;
 const a={id:0,s:0,k:0,p:2,home:null,hp:100,org:100,carriedGrain:0};
 const b={id:1,s:0,k:1,p:3,home:null,hp:50,org:100,carriedGrain:0};
 context.army=[a,b];
 const f=G.forecast(0),row=f.cities.get(0),before=city.grain;
 assert.equal(row.production,15);assert.equal(f.units.get(0).demand,200);assert.equal(f.units.get(1).demand,200);
 assert.equal(f.units.get(0).supplied,200);assert.equal(f.units.get(1).supplied,200);
 assert.equal(city.grain,before,'forecast must not mutate city');
 G.settle(0);
 const carried=(a.carriedGrain||0)+(b.carriedGrain||0);
 assert.ok(Math.abs(before+row.production-400-carried-city.grain)<1e-7,'government grain conserved');
 assert.equal(G.settle(0),null,'same round cannot settle twice');
 context.round++;city.grain=0;a.carriedGrain=b.carriedGrain=0;
 const short=G.forecast(0);assert.ok(short.units.get(0).shortage>0);G.settle(0);
 assert.equal(a.hungry,1);assert.ok(a.org<100);
}
{
 context.round++;city.grain=100;context.army=[{id:2,s:1,p:1,home:null,hp:1,org:100}];
 assert(G.besieged(city));assert.equal(G.forecast(0).cities.get(0).production,0);
 assert.equal(G.buy(city,20),false);
 context.army=[];assert(!G.besieged(city));
}
{
 context.round++;city.pop=100;city.res=20;city.reserveOrg=100;city.grain=0;city.civilGrain=0;
 const guard={id:3,s:0,k:0,p:0,home:0,hp:100,org:100,carriedGrain:0};
 context.army=[guard,{id:4,s:1,p:1,home:null,hp:1,org:100}];
 const f=G.forecast(0);assert.equal(f.cities.get(0).civilShortage,1);
 G.settle(0);assert.equal(city.pop,99,'civilian food deficit reduces population');
 assert.equal(city.grainHunger,1);assert.equal(guard.hungry,1);assert.ok(guard.org<100);
 context.army=[];city.res=0;city.civilGrain=800;
}
{
 context.round++;city.grain=0;city.cash=100;city.civilGrain=800;
 assert.equal(G.buy(city,100),100);assert.equal(G.buy(city,100),100,'no per-turn purchase limit');
 assert.equal(city.grain,200);assert.equal(city.civilGrain,600);
 const before=city.civilGrain;assert.equal(G.relief(city,50),50);assert.equal(city.civilGrain,before+50);
 context.side=1;assert.equal(G.buy(city,10),false);context.side=0;
 city.grain=G.cap(city);assert.equal(G.buy(city,10),false,'full granary cannot buy');
}
{
 context.round++;city.s=0;city.pop=100;city.res=0;city.grain=0;city.grainTax=0;
 const second={...city,p:3,grain:400,civilGrain:800};context.towns.set(3,second);
 const unit={id:30,s:0,k:0,p:2,home:null,hp:10,org:100,carriedGrain:0};
 context.army=[unit];const f=G.forecast(0);
 assert.equal(f.units.get(30).shortage,0);
 assert.equal(f.units.get(30).sources[0].city,3,'next reachable city supplies shortfall');
 const saved=city.grain;G.preview(unit);assert.equal(city.grain,saved);
 context.area[2].owner=1;assert.equal(G.preview(unit).reachable,false);
 context.area[2].owner=-1;
}
{
 context.round++;context.towns=new Map();
 city.pop=100;city.grain=0;city.res=10;city.s=0;city.grainShare=100;
 const source={...city,p:3,res:0,grain:100,civilGrain:800};
 context.towns.set(0,city);context.towns.set(3,source);
 context.army=[{id:31,s:1,p:1,home:null,hp:1,org:100}];
 const before=city.grain+source.grain,forecast=G.forecast(0),rows=[...forecast.cities.values()];
 const produced=rows.reduce((n,r)=>n+r.production,0),consumed=rows.reduce((n,r)=>n+r.localSupplied+r.fieldSupplied,0);
 const loss=rows.flatMap(r=>r.exports).reduce((n,t)=>n+t.loss,0);
 assert.ok(loss>0,'fixture must transport grain with loss');G.settle(0);
 assert.ok(Math.abs(before+produced-consumed-loss-city.grain-source.grain)<1e-7,'city transfer conserves grain');
}
{
 context.round++;context.towns=new Map();
 const gate={p:4,s:0,pop:0,res:20,reserveOrg:100,grain:30};
 const guard={id:40,s:0,k:0,p:4,home:4,hp:100,org:100,carriedGrain:0};
 context.towns.set(4,gate);context.army=[guard];
 const f=G.forecast(0),d=f.demands.find(x=>x.gate===gate);
 assert.equal(f.units.get(40).demand,150);assert.equal(d.demand,30);
 assert.equal(f.units.get(40).supplied,25);assert.equal(d.gateInfo.supplied,5);
 assert.equal(gate.grain,30);G.settle(0);assert.equal(gate.grain,0);
 context.round++;gate.grain=200;
 const surplus=G.forecast(0);assert.equal(surplus.units.get(40).shortage,0);
 assert.equal(surplus.siteRemaining.get(4),20,'unspent site grain remains stored');
 G.settle(0);assert.equal(gate.grain,20);
 context.round++;gate.grain=30;
 city.s=0;city.pop=0;city.res=0;city.grain=200;city.grainTax=0;city.grainShare=100;
 context.towns.set(0,city);
 const fallback=G.forecast(0),d2=fallback.demands.find(x=>x.unit===guard);
 assert.equal(d2.localUsed,25);assert.equal(fallback.units.get(40).shortage,0);
 assert.ok(fallback.cities.get(0).fieldSupplied>0,'city provides deficit after site stock');
 const prev=guard.grainInfo;G.preview(guard);assert.strictEqual(guard.grainInfo,prev,'preview preserves settled report');
 const settled=G.settle(0);assert.equal(gate.grain,0);
 // The battle log must record both the gate's own stock and the external route.
 const logSource=fs.readFileSync('battle-log.js','utf8');
 context.structuredClone=structuredClone;vm.runInContext(logSource,context);
 const snapshotArmy=[];snapshotArmy[guard.id]=guard;
 context.BattleLog.configure(()=>({round:context.round,army:snapshotArmy,towns:[...context.towns]}));
 context.BattleLog.start();context.BattleLog.turn(0,settled);
 const log=context.BattleLog.export(),ration=log.events.find(e=>e.type==='ration'&&e.unit===guard.id);
 const local=ration.sources.find(x=>x.city===gate.p),external=ration.sources.find(x=>x.city===city.p);
 assert.equal(local.amount,25);assert.deepEqual(Array.from(local.path),[gate.p]);
 assert.ok(external.amount>0);assert.deepEqual(Array.from(external.path),[0,1,4]);
 assert.equal(log.events.find(e=>e.type==='turn').gates[0].site,gate.p);
 assert.equal(log.snapshots.length,2);assert.equal(log.snapshots[1].phase,'turn');
 assert.equal(log.snapshots[1].army[guard.id].grainInfo.supplied,settled.units.get(guard.id).supplied);
 assert.equal(log.snapshots[1].eventOffset,log.events.length);
}
console.log('OK · grain forecast, settlement, supply, blockade, market and site allocation');
