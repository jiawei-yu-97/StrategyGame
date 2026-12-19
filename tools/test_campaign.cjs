const assert=require('node:assert/strict');
const code=['officers','battle','domestic','policy','siege'].map(f=>f==='battle'?require('./battle_source.cjs')():require('node:fs').readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert','location',code+'\n('+test.toString()+')()')(assert,{search:'?full'});
function test(){
 // 先将汉中两军撤回驻地，隔离测试整编、出征与攻城。自动对战恢复实际开局。
 const field=deploymentCells.slice();
 roster.forEach((r,i)=>deploymentCells[i]=anchor(r[2]));
 init();
 assert.equal(Object.keys(officers).length,168);
 assert.equal(cityOwner(),1);
 assert(depots.every(i=>pass(i)));
 assert(!land.includes('古道'));
 assert(army.every(u=>u.home!=null&&options(u).length===0));
 assert.equal(new Set([...generals,...[...towns.values()].flatMap(c=>[c.gov,...c.free].filter(n=>n!==actingGovernor))]).size,31);
 for(const p of sources)assert(perimeter(p).filter(i=>toCity[i]).length>=3);
 const c=towns.get(sources[0]),u=army[0],old=u.hp,exp=u.xp;
 const neutral={...c,gov:actingGovernor};
 assert.equal(policyWork(neutral),100);assert.deepEqual(productionCapacity(neutral),[700,300]);
 assert.equal(policyWork(c),Math.floor(100+(officers[c.gov].politics-50)*1.5));
 changeOffice(c,'');assert.equal(c.gov,actingGovernor);changeOffice(c,'诸葛亮');
 setArmyTraining(0,4);assert(army.every(a=>a.train===(a.s?2:4)));setArmyTraining(0,2);
 assert(!recruit(c,0,c.res+1,u));
 assert(recruit(c,0,1000,u));assert.equal(u.xp,old*exp/(old+1000));
 changeOffice(c,'法正',u);changeOffice(c,'法正');assert.equal(c.gov,'诸葛亮');
 const pop=c.pop;disband(c,u);assert.equal(c.pop,pop+old+1000);assert(c.free.includes('法正'));
 const v=army[1];v.xp=7;v.train=0;assert(buildHouse(c,4));assert(!buildHouse(c,2));
 for(let i=0;i<5;i++)settle(0);
 assert.equal(v.xp,7);assert.equal(c.build[4],1);assert(c.grain<=storage(c));
 init();
 const base=towns.get(sources[1]);
 policies[1]={tax:0,draft:0};base.cash=500;base.budget=[400,300,400];
 const stock=base.gear.slice();settle(1);
 assert.deepEqual(base.gear.map((v,i)=>v-stock[i]),[400,0,100]);assert.equal(base.cash,0);
 assert(!capability('独立粮仓').production&&capability('关隘').appoint);
 init();
 const start=towns.get(sources[0]),lord=army[0];
 setArmyTraining(0,3);lord.train=0;
 assert(recruit(start,0,100));assert.equal(army.at(-1).train,3);
 const chosen=deploymentTiles(start).find(i=>i!==exitTile(start));
 assert(!deploy(start,lord,start.p));assert.equal(lord.home,start.p);
 assert(deploy(start,lord,chosen));assert.equal(lord.p,chosen);assert(!deploymentTiles(start).includes(chosen));assert.equal(rulerPosition(0),lord.p);
 lord.p=near[lord.p].find(i=>!exits.get(start.p).includes(i));
 refresh();
 const back=options(lord).find(x=>x.enter===start.p);
 assert(back&&back.path.length>=3&&cityCells.has(back.to));act(lord,back);
 assert.equal(lord.home,start.p);assert(lord.used);assert(!deploy(start,lord));
 assert.equal(rulerPosition(0),start.p);assert.equal(rulerPosition(1),sources[1]);
 init();
 const hero=army[0],foe=army[10];
 deploy(towns.get(sources[0]),hero);foe.home=null;foe.p=near[hero.p][0];foe.hp=1;refresh();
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
 assert.equal(JSON.stringify(home),stockBefore);assert(!deploy(home,part));
 assert(combine(home,a,part));assert.equal(a.hp,total);
 const xp=(a.hp*a.xp+b.hp*b.xp)/(a.hp+b.hp);
 assert(!combine(home,a,army[1]));assert(combine(home,a,b));
 assert.equal(a.xp,xp);assert(home.free.includes('张飞'));assert.equal(b.hp,0);
 init();assert(deploy(towns.get(sources[0]),army[0]));
 const attacker=army[0],fort=towns.get(city);
 attacker.hp=10000;attacker.p=outskirts[0];refresh();
 assert.equal(result(true),undefined);assert.equal(cityOwner(),1);
 army[16].hp=0;fort.res=10000;
 const small=siege(attacker,fort);fort.res=100000;
 assert.equal(siege(attacker,fort).counter,small.counter);
 assert(small.counter>0&&small.counter<attacker.hp);
 fort.reserveOrg=25;assert(siege(attacker,fort).counter<small.counter);
 fort.res=50;army[16].hp=30;
 const siegeXP=attacker.xp;
 act(attacker,options(attacker).find(x=>x.siege===city));
 assert.equal(attacker.xp,siegeXP+2);
 assert.equal(cityOwner(),0);assert.equal(fort.gov,actingGovernor);assert(fort.pros<14);assert.equal(cityStrength(fort),0);
 assert(!result(true));assert.equal(held,0);
 for(let i=1;i<=3;i++){begin(0);const r=result(true);if(i<3)assert(!r);else {assert.equal(r[0],0);assert.equal(r[2],true)}}
 assert.equal(result(true),undefined);assert.equal(held,3);
 init();towns.get(sources[0]).s=1;assert.equal(result()[0],1);
 init();for(const u of army)if(u.s)u.hp=0;
 assert(!result());towns.get(sources[1]).s=0;assert(!result());
 towns.get(city).res=0;assert.equal(result()[0],0);
 init();round=31;assert(!result(true));
 deploymentCells.splice(0,field.length,...field);
 init();
 let winner,attacks=0;
 for(;round<=80&&!winner;round++){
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
const expected={qishan:[[14,70000],[11,60000]],shu:[[11,45000],[13,50000]],jiang:[[10,45000],[8,40000]]};
const people=[...generals,...[...towns.values()].flatMap(c=>[c.gov,...c.free].filter(n=>n!==actingGovernor))];
assert.equal(new Set(people).size,people.length);
assert(people.every(n=>officers[n]));
assert.deepEqual([0,1].map(s=>{
 const team=army.filter(u=>u.s===s);
 return [team.length,team.reduce((n,u)=>n+u.hp,0)]
}),expected[scenarioId]);
assert(army.every(u=>u.home!=null?towns.get(u.home)?.s===u.s:lines[u.s][u.p]));
assert(!result());
if(invasion){
 const east=anchor('江州');
 assert.equal(towns.get(east).s,1);
 assert(stationed(towns.get(east)).some(u=>generals[u.id]==='严颜'));
 for(const n of ['诸葛亮','张飞','赵云'])assert(dist(army[generals.indexOf(n)].p,east)<8);
 assert.equal(place(city),'雒城')
}
if(scenario.limit){round=scenario.limit;assert.equal(result(true)[0],1);round=1}
{
 towns.get(sources[0]).s=1;assert.equal(result()[0],1);towns.get(sources[0]).s=0;
 if(invasion){towns.get(sources[1]).s=0;assert.equal(result()[0],0)}
 else{towns.get(city).s=0;continuous=true;held=rules.hold-1;assert.equal(result(true)[0],0)}
}
`)({search:'?scenario='+id+full},assert)
