const assert=require('node:assert/strict');
const code=['officers','grain','battle','domestic','policy','siege'].map(f=>f==='battle'?require('./battle_source.cjs')():require('node:fs').readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert','location',code+'\n('+test.toString()+')()')(assert,{search:'?full'});
function test(){
 init();
 assert(Object.keys(officers).length>=171);
 assert(Object.values(officers).every(o=>o&&typeof o.faction==='string'&&o.aptitude&&['步兵','骑兵','弓兵','水军'].every(k=>o.aptitude[k])));
 assert.equal(cityOwner(),1);
 assert(depots.every(i=>pass(i)));
 assert(!land.includes('古道'));
 assert(army.every(u=>u.home!=null&&options(u).length===0));
 assert.equal(new Set([...generals,...[...towns.values()].flatMap(c=>[c.gov,...c.free].filter(n=>n!==actingGovernor))]).size,30);
 for(const p of sources)assert(perimeter(p).filter(i=>toCity[i]).length>=3);
 const c=towns.get(sources[0]),u=army[0],old=u.hp,exp=u.xp;
 const neutral={...c,gov:actingGovernor};
 assert.equal(policyWork(neutral),100);assert.deepEqual(productionCapacity(neutral),[700,300]);
 assert.equal(policyWork(c),Math.floor(100+(officers[c.gov].politics-50)));
 changeOffice(c,'');assert.equal(c.gov,actingGovernor);changeOffice(c,'诸葛亮');
 setCityTraining(c,4);assert(army.every(a=>a.train===(a.hp&&a.home===c.p?4:2)));setCityTraining(c,2);
 assert(!recruit(c,0,c.res+1,u));
 u.org=53;c.reserveOrg=77;
 assert(recruit(c,0,500,u));assert.equal(u.org,(old*53+38500)/(old+500));assert(canDeploy(c,u));assert.equal(u.xp,old*exp/(old+500));
 changeOffice(c,'法正',u);changeOffice(c,'法正');assert.equal(c.gov,'法正');assert(c.free.includes('诸葛亮')&&!c.free.includes('法正'));
 leaveCity(c,u);assert.equal(c.gov,actingGovernor);changeOffice(c,'法正');changeOffice(c,'诸葛亮');assert.equal(c.gov,'诸葛亮');assert(!c.free.includes('法正'));
 const pop=c.pop;disband(c,u);assert.equal(c.pop,pop+old+500);assert(c.free.includes('法正'));
 const v=army[1];v.xp=7;v.train=0;assert(buildHouse(c,4));assert(!buildHouse(c,2));
 for(let i=0;i<5;i++)settle(0);
 assert.equal(v.xp,7);assert.equal(c.build[4],1);assert(c.grain<=storage(c));
 init();
 const base=towns.get(sources[1]);
 army=army.filter(u=>u.s!==base.s);base.res=0;
 base.tax=0;base.draft=0;base.cash=10;base.budget=[8,6,8];
 const stock=base.gear.slice();settle(1);
 const expectedFoot=Math.floor(8/economy.cost[0]);
 const expectedBow=Math.floor((10-expectedFoot*economy.cost[0])/economy.cost[2]);
 assert.deepEqual(base.gear.map((v,i)=>v-stock[i]),[expectedFoot,0,expectedBow]);assert.equal(base.cash,0);
 // Large budgets remain limited by shared workshop capacity and available cash.
 const abundant=policyClone(base);Object.assign(abundant,{pop:0,res:0,cash:10000,budget:[1000,1000,1000],gear:[0,0,0],gov:actingGovernor,build:[1,1,0,0,0,0]});
 const capacity=productionCapacity(abundant), made=economyStep(abundant).made;
 assert.deepEqual(made,[capacity[0],capacity[1],0]);
 const scarce=policyClone(base);Object.assign(scarce,{pop:0,res:0,cash:10,budget:[1000,1000,1000],gear:[0,0,0],gov:actingGovernor,build:[1,1,0,0,0,0]});
 const scarceMade=economyStep(scarce).made;
 assert.deepEqual(scarceMade,[Math.floor(10/economy.cost[0]),0,0]);assert.equal(scarce.cash,0);
 assert(!capability('独立粮仓').production&&capability('关隘').appoint);
 init();
 const start=towns.get(sources[0]),lord=army[0];
 setCityTraining(start,3);lord.train=0;
 assert(recruit(start,0,100));assert.equal(army.at(-1).train,3);
 assert(canDeploy(start,lord));
 const preview=sortiePreview(lord),order=options(preview).find(a=>a.path?.length===3&&!a.enter&&!a.kind);
 assert.equal(lord.home,start.p);assert.equal(order.path[0],start.p);
 assert(exits.get(start.p).includes(order.path[1]));
 act(lord,order);assert.equal(lord.home,null);assert.equal(rulerPosition(0),lord.p);
 round++;begin(0);
 const back=options(lord).find(x=>x.enter===start.p);
 assert(back&&back.path.length>=3&&cityCells.has(back.to));act(lord,back);
 assert.equal(lord.home,start.p);assert(lord.used);assert(!canDeploy(start,lord));
 assert.equal(rulerPosition(0),start.p);assert.equal(rulerPosition(1),sources[1]);
 init();
 const hero=army[0],foe=army[10];
 hero.home=null;hero.p=exits.get(sources[0])[0];foe.home=null;foe.p=near[hero.p][0];foe.hp=1;refresh();
 const beforeHit=hero.xp;act(hero,options(hero).find(x=>x.kind===2&&x.to===foe.p));
 assert.equal(foe.hp,0);assert.equal(hero.xp,beforeHit+2);
 hero.hp=1;hero.used=false;foe.hp=8000;refresh();
 const beforeCounter=foe.xp;
 act(hero,options(hero).find(x=>x.kind===2&&x.to===foe.p));
 assert.equal(hero.hp,0);assert.equal(foe.xp,beforeCounter+2);
 init();
 const home=towns.get(sources[0]),a=army[0],b=army[3];
 const total=a.hp,leader=generals[a.id],stockBefore=JSON.stringify(home);
 for(const n of [0,-1,1.5,total,total+1,NaN])assert(!splitUnit(home,a,n));
 assert(!splitUnit(towns.get(city),a,1));
 a.used=true;
 const part=splitUnit(home,a,total-1);
 assert.equal(a.hp,1);assert.equal(part.hp,total-1);assert(!splitUnit(home,a,1));
 assert.equal(generals[a.id],leader);assert.equal(generals[part.id],'');assert.equal(part.t,0);
 for(const key of ['train','credit','xp','org','used','moved','home','k'])assert.equal(part[key],a[key]);
 assert.equal(JSON.stringify(home),stockBefore);assert(!canDeploy(home,part));
 assert(combine(home,a,part));assert.equal(a.hp,total);
 // 刘备 now holds 19,500 (unitCap 20,000): merge a 500-man second unit to stay under the cap.
 a.org=49;b.org=88;b.hp=500;const org=(a.hp*a.org+b.hp*b.org)/(a.hp+b.hp);
 const xp=(a.hp*a.xp+b.hp*b.xp)/(a.hp+b.hp);
 assert(!combine(home,a,army[1]));assert(combine(home,a,b));
 assert.equal(a.org,org);assert.equal(a.xp,xp);assert(home.free.includes('张飞'));assert.equal(b.hp,0);
 init();army[0].home=null;
 const attacker=army[0],fort=towns.get(city);
 attacker.hp=10000;attacker.p=outskirts[0];refresh();
 assert.equal(result(true),undefined);assert.equal(cityOwner(),1);
 fort.res=10000;
 const small=siege(attacker,fort);fort.res=100000;
 assert.equal(siege(attacker,fort).counter,small.counter);
 assert(small.counter>0&&small.counter<attacker.hp);
 fort.reserveOrg=25;assert(siege(attacker,fort).counter<small.counter);
 fort.res=50;
 const siegeXP=attacker.xp,prosBefore=fort.pros;
 act(attacker,options(attacker).find(x=>x.siege===city));
 assert.equal(attacker.xp,siegeXP+3);assert.equal(attacker.p,city);assert.equal(attacker.home,city);
 assert.equal(cityOwner(),0);assert.equal(fort.gov,actingGovernor);assert(fort.pros<prosBefore);assert.equal(cityStrength(fort),attacker.hp);
 assert(!result(true));assert.equal(held,0);
 for(let i=1;i<=3;i++){round++;begin(0);const r=result(true);assert(!r);if(i===3)assert(achieved[0].includes("稳守南郑3轮"))}
 assert.equal(result(true),undefined);assert.equal(held,3);
 init();towns.get(sources[0]).s=1;assert.equal(result()?.[0],campaign?undefined:1);
 init();for(const u of army)if(u.s)u.hp=0;
 assert(!result());towns.get(sources[1]).s=0;assert(!result());
 towns.get(city).res=0;assert(!result());towns.get(gate).res=0;assert(!result());
 towns.get(anchor('冀县')).res=0;assert(!result());for(const c of towns.values())c.s=0;assert.equal(result()[0],0);
 // 从城心委托，普通行军穿过己关后停在敌关外围，再委托返回成都。
 init();
 const walker=army[0],bridge=anchor('剑门关');
 army=[walker];refresh();
 for(const target of [gate,sources[0]]){
  walker.delegation={target};let crossed=false;
  for(let i=0;i<40&&walker.delegation;i++){
   round++;begin(0);
   const a=delegatedMove(walker);assert(a);assert.equal(a.kind,0);
   const org=walker.org;act(walker,a,true);
   assert(walker.used);assert.equal(walker.org,org);
   if(a.path.includes(bridge))crossed=true
  }
  assert(crossed);assert(!walker.delegation);assert(marchArrived(walker,target))
 }
 assert.equal(walker.home,sources[0]);
 round++;begin(0);walker.delegation={target:gate};
 act(walker,delegatedMove(walker));assert(!walker.delegation);
 init();round=31;assert(!result(true));

 init();
 if(!process.argv.includes('--play-campaign'))return;
 let winner,attacks=0;
 for(;round<=120&&!winner;round++){
  for(const s of [0,1]){
   if(round>1||s)begin(s);
   musterAI(s);
   for(const u of living(s)){
    while(u.hp&&!u.used){
     const a=ai(u);if(a.label)attacks++;act(u,a)
    }
   }
   assert.equal(new Set([...living(0),...living(1)].map(u=>u.p)).size,living(0).length+living(1).length);
   winner=result(!!s);if(winner)break
  }
 }
 console.log('AI',round-1,attacks,winner);
 assert(attacks>0&&winner)
}

// 六个秦川入口共用同一份脚本，分别创建独立战局。
for(let id of ['qishan','shu','jiang'])for(let full of ['', '&full'])new Function('location','assert',code+`
init();
const expected={qishan:[[11,78500],[9,79000]],shu:[[9,47500],[10,48200]],jiang:[[7,50000],[7,48500]]};
const people=[...generals,...[...towns.values()].flatMap(c=>[c.gov,...c.free].filter(n=>n!==actingGovernor))];
assert.equal(new Set(people).size,people.length);
assert(people.every(n=>officers[n]));
assert.deepEqual([0,1].map(s=>{
 const team=army.filter(u=>u.s===s&&u.id<roster.length);
 return [team.length,team.reduce((n,u)=>n+u.hp,0)]
}),expected[scenarioId]);
for(const c of towns.values()){
 assert(c.s>=0);
 if(!isGate(c.p))assert(c.res>=1000,place(c.p));
 if(!isGate(c.p))assert(officers[c.gov]);
 if(isGate(c.p)){
  assert.equal(c.res,0);
  assert.equal(stationed(c).filter(u=>u.id>=roster.length).reduce((n,u)=>n+u.hp,0),campaign&&!exits.get(c.p).length?0:gateGuards[scenarioId][place(c.p)]??0)
 }
}
assert(army.filter(u=>u.id<roster.length).every(u=>campaign===(u.home!=null)||scenario?.garrisons?.[roster[u.id][0]]));
if(!invasion)for(const name of ['成都','涪县','江州','阳平关'])assert.equal(towns.get(anchor(name)).s,0);
assert(army.every(u=>u.home!=null?towns.get(u.home)?.s===u.s:lines[u.s][u.p]));
assert(!result());
if(invasion){
 const east=anchor('江州');
 assert.equal(towns.get(east).s,1);
 if(campaign)assert(stationed(towns.get(east)).some(u=>generals[u.id]==='严颜'));
 else for(const n of ['诸葛亮','张飞','赵云'])assert(dist(army[generals.indexOf(n)].p,east)<8);
 assert.equal(place(city),'雒城')
}
if(scenario.limit){round=scenario.limit;assert.equal(result(true)?.[0],campaign?undefined:1);round=1}
{
 towns.get(sources[0]).s=1;assert.equal(result()?.[0],campaign?undefined:1);towns.get(sources[0]).s=0;
 if(invasion){towns.get(sources[1]).s=0;assert.equal(result()?.[0],campaign?undefined:0)}
 else{towns.get(city).s=0;continuous=true;held=rules.hold-1;assert.equal(result(true)?.[0],campaign?undefined:0)}
}
`)({search:'?scenario='+id+full},assert)
