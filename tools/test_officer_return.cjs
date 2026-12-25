const assert=require('node:assert/strict');
const fs=require('node:fs');
const src=require('node:fs').readFileSync(require.resolve('../officers.js'),'utf8')+'\n'+require('./battle_source.cjs')()+'\n'+['grain','domestic','siege','policy'].map(f=>fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert',src+'\n('+test.toString()+')()')(assert);
function test(){
 const citiesOf=s=>[...towns.values()].filter(c=>c.s===s&&!isGate(c.p));
 const check=(u,name)=>{
  assert.equal(u.hp,0);assert.equal(generals[u.id],'');
  const dest=citiesOf(u.s).sort((a,b)=>dist(u.p,a.p)-dist(u.p,b.p)||a.p-b.p)[0];
  assert(dest.free.includes(name),name);
  assert.equal([...towns.values()].flatMap(c=>c.free).filter(n=>n===name).length,1)
 };
 init();
 let u=living(0)[0],v=living(1)[0];
 const a=generals[u.id],b=generals[v.id];
 const extra=[...towns.values()].find(c=>c.s!==0&&!isGate(c.p)&&c.p!==sources[1]);
 extra.s=0;u.p=exits.get(extra.p)[0];v.p=near[u.p][0];u.hp=v.hp=1;refresh();
 const hit={kind:2,label:'交战',to:v.p,damage:1,counter:1,loss:1,self:1};
 const state=()=>JSON.stringify([army,generals,transfers,[...towns],historyLog]);
 const before=state();
 withPrediction([],()=>act(army[u.id],hit));assert.equal(state(),before);
 act(u,hit);check(u,a);check(v,b);assert(extra.free.includes(a));
 init();u=living(0)[0];v=living(1)[0];
 const c=towns.get(sources[1]),guard=generals[v.id];
 v.p=v.home=c.p;
 const refuge=[...towns.values()].find(t=>t!==c&&!isGate(t.p)&&t.s!==0);
 refuge.s=1;
 act(u,{kind:2,label:'攻城',siege:c.p,damage:cityStrength(c),counter:0,loss:0,self:0});
 assert.equal(c.s,0);check(v,guard);assert(!c.free.includes(guard));
 init();u=living(0)[0];const hungry=generals[u.id];
 for(const t of citiesOf(0)){t.pop=t.grain=0}
 u.carriedGrain=0;u.hp=1;u.hungry=1;round++;begin(0);check(u,hungry);
 init();u=living(0)[0];v=living(1)[0];const lost=generals[u.id];
 for(const t of citiesOf(0))t.s=1;
 act(u,{...hit,to:v.p,damage:0,counter:u.hp});
 assert(transfers.some(t=>t.regroup&&t.name===lost));
 const city=towns.get(sources[0]),other=living(0)[0];
 act(other,{kind:2,label:'攻城',siege:city.p,damage:cityStrength(city),counter:0,loss:0,self:0});
 assert(city.free.includes(lost));assert(!transfers.some(t=>t.name===lost));
 console.log('Officer return, isolation, starvation and recapture passed');
}
