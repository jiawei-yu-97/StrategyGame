'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(require.resolve('../'+f+'.js'),'utf8');
const prepare=`
 const p=(x,y)=>y*battleMap.n+x;
 for(let y=12;y<=16;y++)for(let x=13;x<=28;x++){
  const k=p(x,y);
  if(battleMap.sites.some(s=>s.tiles.includes(k)))throw Error('测试区域有城关');
  battleMap.land[k]='平原';if(battleMap.access)delete battleMap.access[k];
 }
 const wp=[p(16,14),p(17,14),p(21,14)];
 for(const k of wp)battleMap.land[k]='水域';
 for(const [x,water] of [[15,[wp[0]]],[18,[wp[1]]]]){
  const k=p(x,14);
  battleMap.sites.push({id:'test:'+x,name:'测试港'+x,type:'fort',tiles:[k],port:{kind:'ferry',waterTiles:water}});
 }
 const testCity=p(25,14),cityWater=p(27,14);
 battleMap.land[cityWater]='水域';
 battleMap.sites.push({id:'test:city',name:'测试港城',type:'city',
  tiles:[testCity,p(25,13),p(25,15),p(24,14),p(26,14),p(24,15),p(26,15)],
  port:{kind:'port',waterTiles:[cityWater]}});
`;
const source=read('officers')+'\n'+require('./battle_source.cjs')(prepare)+'\n'+
 ['grain','domestic','siege','policy','ai-tactics','ai-economy','ai-plan'].map(read).join('\n');
function check(){
 init();
 const [u,v]=army,port=pos(15,14),other=pos(18,14),water=pos(16,14),water2=pos(17,14);
 army=[u,v];side=0;
 towns.get(port).s=towns.get(other).s=0;
 Object.assign(u,{p:pos(14,14),home:null,k:1,org:100,used:false,moved:false});
 Object.assign(v,{p:pos(22,14),home:null,s:1,used:false,moved:false});
 refresh();
 assert(!near[pos(16,13)].includes(water),'非港口不可上下岸');
 assert(near[port].includes(water)&&near[water].includes(water2)&&near[other].includes(water2));
 towns.get(port).s=towns.get(other).s=1;
 assert(!moves(u).some(a=>a.to===water),'敌方港渡不可通行');
 assert.equal(marchDistances(u,water)[u.p],undefined,'AI 不可穿过敌方港渡');
 towns.get(port).s=towns.get(other).s=0;
 const enter=moves(u).find(a=>a.enter===port);
 assert(enter,'可进入己方港渡驻防');
 act(u,enter);assert.equal(u.home,port);assert.equal(unitKind(u),1);
 u.used=u.moved=false;
 assert(canDeploy(towns.get(port),u),'驻港部队可再出征');
 const sortie=moves(sortiePreview(u)).find(a=>a.to===water);
 assert(sortie,'驻港部队可上船');
 act(u,sortie);
 assert.equal(u.k,1);assert.equal(unitKind(u),2);assert.equal(unitRange(u),2);
 assert.equal(Grain.carryLimit(u),u.hp*Grain.config.field*Grain.config.carryDays,'水上按弓兵口粮');
 const expected=CombatFormula.stats(rules,{...u,k:2},effective(u,'t'),effective(u,'poli'),level(u.xp),aptitudeMultiplier(generals[u.id],4),unitIntelligence(u));
 assert.deepEqual(stats(u),expected,'船战使用弓兵参数和水军适性');
 Object.assign(v,{p:water2});
 assert.equal(canCounter(u,v),false,'弓兵互射无反击');
 assert.equal(duel(u,v,4).label,tactics[2][0]);
 u.used=u.moved=false;u.k=3;u.carriedGrain=17;
 assert.equal(unitKind(u),2);
 assert(options(u).some(a=>a.kind===4),'运输船也使用弓兵战法');
 v.hp=0;refresh();
 const sail=moves(u).find(a=>a.to===water2);
 assert(sail,'可在水域航行');
 act(u,sail);assert.equal(u.carriedGrain,17,'水上航行保留货物');u.used=u.moved=false;
 towns.get(other).s=1;
 assert(!moves(u).some(a=>a.enter===other),'敌方港渡不可直接登陆');
 assert(options(u).some(a=>a.siege===other),'可攻取敌方港渡');
 towns.get(other).s=0;
 const depot=towns.get(other);depot.grain=storageLimit(depot,'grain')-7;
 const landRoute=moves(u).find(a=>a.enter===other);
 assert(landRoute,'水面可进入友方港渡');
 act(u,landRoute);
 assert.equal(u.home,other);assert.equal(u.k,3);assert.equal(depot.grain,storageLimit(depot,'grain'));assert.equal(u.carriedGrain,10,'入港仅卸到仓储上限');
 assert.equal(unitKind(u),3);assert.equal(stats(u).aptitudeFactor,1);
 const coast=moves(sortiePreview(u)).find(a=>a.enter==null&&!BattleWater.isWater(activeMap,a.to));
 assert(coast,'港口可下岸');
 act(u,coast);
 assert.equal(u.k,3);assert.equal(unitKind(u),3);assert.equal(u.carriedGrain,10,'离港保留未卸粮');
 const isolated=pos(21,14);
 assert(!near[pos(20,14)].includes(isolated));
 assert.equal(marchDistances(u,isolated)[u.p],undefined,'无港孤立水域不可达');
 const route=marchDistances({...u,p:water},other);
 assert(Number.isFinite(route[water]),'AI 与玩家均可经渡口航行');
 const city=pos(25,14),cityWater=pos(27,14);
 towns.get(city).s=0;
 Object.assign(u,{p:cityWater,home:null,k:1,used:false,moved:false});
 refresh();
 const dock=moves(u).find(a=>a.enter===city);
 assert(dock,'可从水格经城墙入口进入港城');
 act(u,dock);u.used=u.moved=false;
 assert(canDeploy(towns.get(city),u),'港城驻军可再次出征');
 const launch=moves(sortiePreview(u)).find(a=>a.to===cityWater);
 assert(launch,'可由港城出征上船');
 act(u,launch);assert.equal(unitKind(u),2);assert.equal(u.k,1);
 console.log('水战、港渡上下岸、运输身份、射程与 AI 寻路验证通过');
}
new Function('assert',source+'\n('+check.toString()+')()')(assert);
