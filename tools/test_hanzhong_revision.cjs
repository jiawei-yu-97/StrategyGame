'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=['officers','grain','battle','domestic','policy','siege'].map(f=>f==='battle'?require('./battle_source.cjs')():fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert','location',source+'\n('+test.toString()+')()')(assert,{search:'?full'});
function test(){
 init();
 assert.deepEqual(economy.cost,[.5,1,.5],'步、马、弓单件成本');
 officers.__neutralProduction={politics:50,command:50};
 const city=[...towns.values()].find(c=>!isGate(c.p));
 towns=new Map([[city.p,city]]);army=[];
 const make=(cash,budget,build=[10,10,0,0,0,0])=>({...city,gov:'__neutralProduction',financeOfficer:'',worksOfficer:'',pop:100000,pros:50,cash,res:0,tax:0,draft:0,build,gear:[0,0,0],budget,salaryDebt:0});
 {
  const c=make(100,[2,3,4]),r=economyStep(c,c,true);
  assert.deepEqual(r.made,[4,3,8]);
  assert.deepEqual(c.gear,[4,3,8]);
  assert.equal(c.cash,91,'预算按照实际产量扣款');
 }
 {
  const c=make(3,[10,10,10]),r=economyStep(c,c,true);
  assert.deepEqual(r.made,[6,0,0]);assert.equal(c.cash,0,'现金不足时不透支');
 }
 {
  const c=make(100,[10,10,10],[.01,.01,0,0,0,0]);
  const cap=productionCapacity(c),r=economyStep(c,c,true);
  assert.equal(r.made[0]+r.made[2],cap[0],'步弓共享产能');assert.equal(r.made[1],cap[1]);
 }
 {
  const c=make(100,[10,10,10]),r=economyStep(c,c,false);
  assert.deepEqual(r.made,[0,0,0]);assert.equal(c.cash,100,'预览禁用生产');
 }
 {
  const c=make(100,[0,0,0]);
  assert.equal(Grain.cityCap(c),c.pop*Grain.config.capacity,'城市粮仓基础容量');
  const improved={...c,build:[...c.build]};improved.build[4]=1;
  assert.equal(Grain.cityCap(improved),c.pop*Grain.config.capacity*(1+Grain.config.granary),'粮仓随营建增加');
 }
 delete officers.__neutralProduction;
 console.log('汉中修订生产与仓储规则测试通过');
}
