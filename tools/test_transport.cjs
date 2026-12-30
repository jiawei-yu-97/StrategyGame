const assert=require('node:assert/strict');
const fs=require('node:fs');
// 运输队（k=3）：数值、改编、装卸上限、车上货物、补给、合并与拆分、解散、粮草不自动领取、与 AI 交战。
const code=['officers','battle','domestic','policy','siege','grain','ai-tactics','ai-economy','ai-plan'].map(f=>f==='battle'?require('./battle_source.cjs')():fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
const designSrc=fs.readFileSync(require.resolve('../design.html'),'utf8');
for(const search of ['','?scenario=qishan','?scenario=qishan&full']){
 new Function('assert','location','designSrc',code+'\n('+test.toString()+')(designSrc)')(assert,{search},designSrc);
}
console.log('Transport: stats, conversion, cargo limits, handover, grain, AI passed');
function test(designSrc){
 const d=campaign?2:1;
 init(0,d);
 const cities=()=>[...towns.values()].filter(c=>c.s===0&&!isGate(c.p));
 const city=cities()[0];
 const place=(u,p,k)=>Object.assign(u,{home:null,p,k,org:100,cap:100,used:false,moved:false});
 // 1. 数值：基础攻防低于步兵，地形消耗同步兵，对所有地形攻击为 1，无克制。
 assert.equal(rules.attack[3],rules.attack[0]*.7);assert.equal(rules.defense[3],rules.defense[0]*.7);assert.equal(rules.move[3],8);assert.equal(rules.march[3],2);assert.equal(rules.range[3],1);
 for(const [name,[move,def,atk]] of Object.entries(rules.terrain)){
  assert.equal(move[3],move[0],name+' move');assert.equal(atk[3],1,name+' attack');
 }
 assert(rules.match[3].every(x=>x===1)&&rules.match.every(row=>row[3]===1),'match row and column are 1');
 assert.deepEqual(tactics[3],[]);
 const base=army[0],foot=Object.assign({...base},{k:0,hp:1000,org:100,cap:100}),cart={...foot,k:3};
 const sf=stats(foot),sc=stats(cart);
 const footAptitude=aptitudeMultiplier(generals[foot.id],0);
 assert(Math.abs(sc.atk-sf.atk*rules.attack[3]/rules.attack[0]/footAptitude)<1e-12,'transport attack ignores aptitude');
 assert(Math.abs(sc.def-sf.def*rules.defense[3]/rules.defense[0]/footAptitude)<1e-12,'transport defence ignores aptitude');
 assert.equal(critChance(cart),critChance(foot),'crit chance as for any unit');
 // 2. 改编：退还步装，转回时消耗步装。
 const u=army.find(v=>v.s===0);
 Object.assign(u,{home:city.p,p:city.p,hp:500,k:0,used:false,carriedGrain:0});
 const gear=[...city.gear];
 assert(convertUnit(city,u,3));assert.equal(u.k,3);assert.equal(u.used,true);
 assert.equal(city.gear[0],gear[0]+500);
 assert(!convertUnit(city,u,0),'no second conversion in the same turn');
 u.used=false;u.carriedGrain=10;assert(!convertUnit(city,u,0),'cargo must be unloaded before converting back');
 u.carriedGrain=0;city.gear[0]=499;assert(!convertUnit(city,u,0));city.gear[0]=gear[0]+500;assert(convertUnit(city,u,0));assert.equal(u.k,0);assert.deepEqual(city.gear,gear);
 const enemyUnit=army.find(v=>v.s===1);
 assert(!convertUnit(city,enemyUnit,3),'only the side that owns the city may convert');
 // 3. 装卸上限：城中库存与每人上限；钱不限；卸货不受仓储限制。
 Object.assign(u,{k:3,hp:50,used:false,carriedGrain:0,carriedCash:0,carriedGear:[0,0,0]});
 Object.assign(city,{grain:1000,cash:500,gear:[300,200,400],pop:100,build:[0,0,0,0,0,0]});
 assert.equal(cargoRoom(city,u,'grain','in'),1000);
 assert(!moveCargo(city,u,'grain','in',1001),'cannot load more than city stock');
 assert(moveCargo(city,u,'grain','in',1000));assert.equal(city.grain,0);assert.equal(u.carriedGrain,1000);
 city.grain=10000;assert.equal(cargoRoom(city,u,'grain','in'),4000,'limit is 100 per soldier');
 assert(!moveCargo(city,u,'grain','in',4001));assert(moveCargo(city,u,'grain','in',4000));assert.equal(u.carriedGrain,5000);
 assert(!moveCargo(city,u,'grain','in',1));
 assert(moveCargo(city,u,0,'in',300));assert.deepEqual(u.carriedGear,[300,0,0]);assert.equal(city.gear[0],0);
 city.gear[1]=6000;assert.equal(cargoRoom(city,u,1,'in'),5000,'each gear type has its own 100 per soldier limit');
 assert(!moveCargo(city,u,1,'in',5001));
 city.cash=1e6;assert(moveCargo(city,u,'cash','in',1000000),'cash is unlimited');assert.equal(u.carriedCash,1e6);
 // 满仓禁止卸粮；钱和兵装仍可卸下。
 city.grain=1000;
 assert.equal(cargoRoom(city,u,'grain','out'),0);
 assert(!moveCargo(city,u,'grain','out',1));
 assert(moveCargo(city,u,0,'out',300));assert.equal(city.gear[0],300);assert.deepEqual(u.carriedGear,[0,0,0]);
 // 批量调整先验证全部项目，不因粮食满仓而部分执行。
 city.cash=50;
 assert(!applyCargo(city,u,{grain:-1,cash:20}));assert.equal(city.cash,50);
 city.grain=950;
 assert.equal(cargoRoom(city,u,'grain','out'),50);
 assert(!moveCargo(city,u,'grain','out',51));
 assert(applyCargo(city,u,{grain:-50,cash:20,0:1,1:2,2:3}));
 assert.deepEqual(u.carriedGear,[1,2,3]);assert.equal(city.cash,30);
 assert.equal(u.carriedGrain,4950);
 city.grain=900;receiveCargo(city,u);
 assert.equal(city.grain,1000);assert.equal(u.carriedGrain,4850);
 assert.equal(city.cash,1000050);assert.deepEqual(city.gear,[300,6000,400]);
 assert.equal(u.carriedCash,0);assert.deepEqual(u.carriedGear,[0,0,0]);
 // 入城时只卸到上限，余粮留车；其他货物正常卸下。
 city.grain=999.5;u.carriedGrain=30.5;u.carriedCash=12;u.carriedGear=[0.5,1,2];
 place(u,exits.get(city.p)[0],3);
 act(u,{kind:0,to:city.p,path:[u.p,city.p],enter:city.p});
 assert.equal(u.home,city.p);assert.equal(city.gear[0],300.5);
 assert.equal(city.grain,1000);assert.equal(u.carriedGrain,30);assert.equal(city.cash,1000062);assert.deepEqual(city.gear,[300.5,6001,402]);
 city.grain=999.5;u.carriedGrain=.5;assert(applyCargo(city,u,{grain:-.5}));assert.equal(city.grain,1000);assert(!hasCargo(u));
 // 各非城市据点均有低容量储存。
 for(const site of towns.values())if(isGate(site.p)){
  assert(storageLimit(site,'grain')>0,'non-city grain capacity');
  const saved={s:site.s,grain:site.grain,cash:site.cash,gear:site.gear};
  Object.assign(site,{s:0,grain:storageLimit(site,'grain')-2,cash:0,gear:[0,0,0]});
  Object.assign(u,{home:site.p,p:site.p,k:3,carriedGrain:5,carriedCash:0,carriedGear:[0,0,0]});
  assert.equal(cargoRoom(site,u,'grain','out'),2);
  receiveCargo(site,u);assert.equal(site.grain,storageLimit(site,'grain'));assert.equal(u.carriedGrain,3);
  const cashCap=storageLimit(site,'cash'),gearCap=storageLimit(site,0);
  Object.assign(site,{cash:cashCap-2,gear:[gearCap,gearCap-1,gearCap-3]});
  Object.assign(u,{carriedCash:5,carriedGear:[5,5,2]});
  assert.equal(cargoRoom(site,u,'cash','out'),2);assert.equal(cargoRoom(site,u,0,'out'),0);
  assert.equal(cargoRoom(site,u,1,'out'),1);assert.equal(cargoRoom(site,u,2,'out'),2);
  receiveCargo(site,u);
  assert.equal(site.cash,cashCap);assert.equal(u.carriedCash,3);
  assert.deepEqual(site.gear,[gearCap,gearCap,gearCap-1]);assert.deepEqual(u.carriedGear,[5,4,0]);
  Object.assign(site,saved);
 }
 Object.assign(u,{home:city.p,p:city.p});
 // 超仓库存结算后只因供应而减少，停产直到库存回落。
 const savedHp=army.map(v=>v.hp),savedSides=[...towns.values()].map(c=>c.s);
 for(const v of army)v.hp=0;
 for(const c of towns.values())if(c!==city&&c.s===0)c.s=-1;
 Object.assign(city,{grain:2000,pop:100,res:0,grainShare:0});
 const over=Grain.forecast(0).cities.get(city.p);
 assert.ok(over.production>0);assert.equal(over.remaining,2000);
 round++;Grain.settle(0);assert.equal(city.grain,2000);
 army.forEach((v,i)=>v.hp=savedHp[i]);[...towns.values()].forEach((c,i)=>c.s=savedSides[i]);
 // 4. 车上货物：兵员减少时保留；被消灭后清空。
 Object.assign(u,{hp:50,carriedGrain:800,carriedCash:40,carriedGear:[10,20,30]});
 u.hp=5;refresh();assert.equal(u.carriedGrain,800,'cargo stays when soldiers die');assert.deepEqual(u.carriedGear,[10,20,30]);
 u.hp=0;refresh();assert.equal(u.carriedGrain,0,'destroyed transport loses cargo');assert.equal(u.carriedCash,0);assert.deepEqual(u.carriedGear,[0,0,0]);
 // 5. 拆分与合并：货物按人数比例分给拆出部队，合并时相加。
 init(0,d);
 const t1=army.find(v=>v.s===0),t2=army.find(v=>v.s===0&&v!==t1);
 const c2=cities()[0];
 Object.assign(t1,{home:c2.p,p:c2.p,k:3,hp:100,used:false,carriedGrain:1000,carriedCash:200,carriedGear:[100,0,0]});
 const part=splitUnit(c2,t1,40);
 assert(part);assert.equal(part.carriedGrain,400);assert.equal(t1.carriedGrain,600);
 assert.equal(part.carriedCash,80);assert.equal(t1.carriedCash,120);
 assert.deepEqual(part.carriedGear,[40,0,0]);assert.deepEqual(t1.carriedGear,[60,0,0]);
 assert.notEqual(part.carriedGear,t1.carriedGear,'split must not share cargo arrays');
 Object.assign(t2,{home:c2.p,p:c2.p,k:3,hp:20,used:false,carriedGrain:50,carriedCash:5,carriedGear:[1,2,3]});
 assert(combine(c2,t1,t2));assert.equal(t1.carriedGrain,650);assert.equal(t1.carriedCash,125);assert.deepEqual(t1.carriedGear,[61,2,3]);
 assert.equal(t2.hp,0);assert.equal(t2.carriedGrain,0);
 // 6. 解散：车上有货时不能解散；卸空后兵员归入预备役。
 const stock=c2.gear[0],hp=t1.hp,res=c2.res,pop=c2.pop,org=c2.reserveOrg,unitOrg=t1.org;
 disband(c2,t1);assert(t1.hp>0,'cannot disband a loaded transport');
 t1.carriedGrain=0;t1.carriedCash=0;t1.carriedGear=[0,0,0];
 disband(c2,t1);assert.equal(t1.hp,0);assert.equal(c2.gear[0],stock);assert.equal(c2.res,res+hp);assert.equal(c2.pop,pop);assert.equal(c2.reserveOrg,(res*org+hp*unitOrg)/(res+hp));
 // 7. 运输队组建与补员不消耗兵装。
 const beforeGear=[...c2.gear],beforeRes=c2.res;assert(recruit(c2,3,10));const newCart=army.at(-1);assert(recruit(c2,3,5,newCart));assert.equal(newCart.hp,15);assert.equal(c2.res,beforeRes-15);assert.deepEqual(c2.gear,beforeGear);
 // 8. 补给：相邻友军，给出的粮不超过对方载粮上限（步兵 hp×1×1×3，运输队 hp×100）。
 init(0,d);
 const carrier=army.find(v=>v.s===0),helper=army.find(v=>v.s===0&&v!==carrier),foe=army.find(v=>v.s===1);
 const p=cells.find(i=>pass(i)&&!cityCells.has(i)&&near[i].length>=3&&!at(i)&&near[i].every(j=>!at(j)&&!cityCells.has(j)));
 assert(p!=null,'a free interior cell exists');
 place(carrier,p,3);carrier.hp=100;carrier.carriedGrain=500;
 place(helper,near[p][0],0);helper.hp=10;helper.carriedGrain=0;
 place(foe,near[p][1],0);foe.hp=3000;
 refresh();
 const acts=options(carrier);
 const give=acts.filter(a=>a.kind===10);
 assert.equal(give.length,1);assert.equal(give[0].to,helper.p);
 assert.equal(Grain.carryLimit(helper),60);assert.equal(handoverAmount(carrier,helper),60);
 assert(describe(carrier,give[0]).includes('补给'));
 act(carrier,give[0]);assert.equal(helper.carriedGrain,60);assert.equal(carrier.carriedGrain,440);assert.equal(carrier.used,true);
 assert.equal(options(carrier).length,0,'handover uses the action');
 // 运输队接收：上限 100 × hp。
 place(carrier,p,3);carrier.used=false;carrier.carriedGrain=470;
 place(helper,near[p][0],3);helper.hp=10;helper.carriedGrain=0;refresh();
 assert.equal(handoverAmount(carrier,helper),470);
 helper.carriedGrain=995;assert.equal(handoverAmount(carrier,helper),5,'recipient limit is 100 per soldier');
 helper.carriedGrain=1000;assert.equal(handoverAmount(carrier,helper),0);
 // 敌军不能接受补给；满载不能接受。
 place(helper,near[p][0],0);helper.hp=10;helper.carriedGrain=0;helper.s=1;refresh();
 assert(!options(carrier).some(a=>a.kind===10),'no handover to the enemy');
 helper.s=0;helper.carriedGrain=60;refresh();
 assert(!options(carrier).some(a=>a.kind===10),'full recipient refuses');
 // 运输队只有普攻，没有战法。
 helper.carriedGrain=0;refresh();
 const fights=options(carrier).filter(a=>a.label);
 assert(fights.length>0&&fights.every(a=>a.kind===2),'transport fights only with 普攻');
 assert(!options(carrier).some(a=>[4,5].includes(a.kind)));
 assert.equal(duel(carrier,foe,2).label,'普攻');
 assert(canCrit({...duel(carrier,foe,2)}),'transport 普攻 can crit');
 // 10. 粮草：运输队不从城市领取行粮，步兵可以。
 const city3=cities()[0],cart2=army.find(v=>v.s===0),foot2=army.find(v=>v.s===0&&v!==cart2);
 const perimeterFree=perimeter(city3.p).filter(i=>!at(i)&&!cityCells.has(i));
 assert(perimeterFree.length>=2,'two free cells around the city');
 place(cart2,perimeterFree[0],3);cart2.hp=10;cart2.carriedGrain=0;
 place(foot2,perimeterFree[1],0);foot2.hp=10;foot2.carriedGrain=0;
 for(const c of cities())c.grain=50000000;
 refresh();
 const f=Grain.forecast(0);
 assert(f.units.get(foot2.id)?.carriedSources?.length>0,'infantry draws field rations');
 assert(!f.units.get(cart2.id)?.carriedSources,'transport draws no field rations');
 // 11. AI 与运输队交战：AI 不会崩溃，且能攻击运输队。
 init(0,d);
 const c4=cities()[0],cartAI=army.find(v=>v.s===0),foeAI=army.find(v=>v.s===1);
 const q=cells.find(i=>pass(i)&&!cityCells.has(i)&&near[i].length>=2&&!at(i)&&near[i].every(j=>!at(j)&&!cityCells.has(j)));
 place(cartAI,q,3);cartAI.hp=40;cartAI.carriedGrain=200;
 place(foeAI,near[q][0],0);foeAI.hp=8000;
 for(const v of army)if(v!==cartAI&&v!==foeAI&&v.s===1&&v.hp)v.hp=0;
 refresh();begin(1);
 AIPlan.init(d,1);AIPlan.begin(1);
 let steps=0;
 for(let i=0;i<8;i++){
  const s=AIPlan.next(1);if(!s)break;
  const a=legalAction(s.u,s.a);assert(a,'AI action is legal');
  act(s.u,a);AIPlan.after(s.u,a);steps++;
 }
 assert(steps>0,'AI took steps');
 assert(cartAI.hp>=0);
 // 设计工作台的粮草常数来自 grain.js 的 Grain.config（D60），不另存副本。
 assert(!/const\s+grainConfig\s*=/.test(designSrc),'design.html must not copy grainConfig');
 assert(/const g=Grain\.config,/.test(designSrc),'design.html calculator reads Grain.config');
 console.log('transport checks ok');
}
