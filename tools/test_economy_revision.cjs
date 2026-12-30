const assert=require('node:assert/strict');
const fs=require('node:fs');
const code=fs.readFileSync(require.resolve('../officers.js'),'utf8')+'\n'+
 require('./battle_source.cjs')()+'\n'+
 ['grain','domestic','policy','siege'].map(f=>fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert',code+'\n('+test.toString()+')()')(assert);
function test(){
 init();
 const city=towns.get(sources[0]);
 army=[];
 officers.__economicNeutral={politics:50,command:50};
 const snapshot=()=>({
  ...city,gov:'__economicNeutral',pop:1000000,pros:50,res:0,cash:0,
  tax:15,draft:5,grainHunger:0,civilGrain:8000000,grainReport:null,populationCarry:0,draftCarry:0,
  build:[0,0,0,0,0,0],gear:[0,0,0],budget:[0,0,0]
 });
 for(const pop of [10000,100000,1000000]){
  const c={...snapshot(),pop,civilGrain:pop*8};economyStep(c,c,true);
  assert.equal(c.pop,pop,'population balances at draft 5, independent of city size');
  assert.equal(c.res,pop*.0005);
 }
 for(const pop of [176100,43100]){
  const c={...snapshot(),pop,civilGrain:pop*8};
  for(let i=0;i<20;i++)economyStep(c,c,true);
  assert.equal(c.pop,pop,'draft 5 must balance across repeated rounds for non-round populations');
 }
 {
  const c=snapshot();c.draft=0;economyStep(c,c,true);
  assert.equal(c.pop,1002000);
 }
 {
  const c=snapshot();c.draft=10;economyStep(c,c,true);
  assert.equal(c.pop,998000,JSON.stringify({carry:c.populationCarry,gov:c.gov,days:Grain.civilDays(c)}));
 }
 {
  const c=snapshot(),result=economyStep(c,c,true);
  assert.equal(result.income,150,'1000000 residents yield 150 guan at 15%');
  assert.equal(result.salary,.5,'new reserves receive salary');
  assert.equal(c.pros,50,'15% tax and normal draft preserve prosperity');
 }
 {
  officers.__economic100={politics:100,command:50};
  officers.__economicFinance={politics:100,command:50};
  officers.__economicWorks={politics:100,command:50};
  const c=snapshot();c.gov='__economic100';c.financeOfficer='__economicFinance';c.worksOfficer='__economicWorks';
  const result=economyStep(c,c,true);
  assert.equal(result.income,300,'governor and finance bonuses add');
  assert.equal(policyWork(c),200,'governor and construction bonuses add');
  delete officers.__economic100;delete officers.__economicFinance;delete officers.__economicWorks;
 }
 {
  const c=snapshot();c.res=10000;c.tax=0;c.draft=0;
  towns=new Map([[c.p,c]]);
  economyStep(c,c,true);assert.equal(c.salaryDebt,10,'unpaid wages are recorded');
  c.cash=20;economyStep(c,c,true);assert.equal(c.salaryDebt,0);assert.equal(c.cash,0,'later funds repay arrears');
 }
 {
  const c=snapshot(),other={...snapshot(),p:sources[1],s:c.s,res:500};
  c.res=1000;towns=new Map([[c.p,c],[other.p,other]]);
  army=[{s:c.s,p:c.p,home:c.p,hp:1000},
   {s:c.s,p:other.p,home:null,payCity:c.p,hp:2000}];
  assert.equal(citySalary(c),4,'reserve, garrison and field unit each counted once');
  assert.equal(citySalary(other),.5,'other city does not pay same units again');
  c.s=1-c.s;
  assert.equal(citySalary(other),3.5,'field and garrison wages fall back after paying city lost');
  army=[];
 }
 {
  const c=snapshot();
  Object.assign(c,{civilGrain:8000000,grain:0,cash:10000,grainTax:15});
  const initial=Grain.civilDays(c);
  assert.ok(Math.abs(initial-10)<1e-9,'normal reserves equal 10 rounds');
  assert.ok(Math.abs(Grain.marketPrice(c)-.001)<1e-9,'normal price is one qian per grain');
  const projected=Grain.purchaseCost(c,1000000);
  assert.ok(projected>1000,'buying lowers reserves and increases marginal price');
  const bulk={...c},split={...c};
  side=c.s;towns=new Map([[bulk.p,bulk]]);
  assert.equal(Grain.buy(bulk,1000000),1000000);
  towns=new Map([[split.p,split]]);
  for(let i=0;i<10;i++)assert.equal(Grain.buy(split,100000),100000);
  assert.ok(Math.abs(bulk.cash-split.cash)<.02,'bulk and split purchase cost match');
  assert.equal(bulk.civilGrain,split.civilGrain);
  assert.ok(Grain.marketPrice(bulk)>Grain.marketPrice(c));
  assert.equal(bulk.grain,1000000);
  towns=new Map([[bulk.p,bulk]]);
  const amount=Grain.relief(bulk,100000);
  assert.equal(amount,100000);
  assert.equal(bulk.grain,900000);
  assert.equal(bulk.civilGrain,c.civilGrain-900000);
 }
 delete officers.__economicNeutral;
 console.log('OK · population, draft, tax and prosperity neutral policies');
}
