const assert=require('node:assert/strict');
const fs=require('node:fs');
const code=['officers','battle','domestic','policy','siege','grain','ai-tactics','ai-economy','ai-plan'].map(f=>f==='battle'?require('./battle_source.cjs')():fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert','location',code+'\n('+test.toString()+')()')(assert,{search:''});
console.log('Transport conversion: all equipment types, experience, stats and return passed');
function test(){
 init(0,1);
 const city=[...towns.values()].find(c=>c.s===0&&!isGate(c.p));
 const u=army.find(v=>v.s===0);
 for(let kind=0;kind<3;kind++){
  Object.assign(u,{home:city.p,p:city.p,hp:500,k:kind,xp:10,used:false,carriedGrain:0,carriedCash:0,carriedGear:[0,0,0]});
  city.gear=[1000,1000,1000];
  assert(convertUnit(city,u,3));
  assert.deepEqual(city.gear,[0,1,2].map(i=>1000+(i===kind?500:0)));
  assert.equal(u.xp,10);assert.equal(u.used,true);
  const experienced=stats(u), novice=stats({...u,xp:0});
  assert(experienced.atk>novice.atk&&experienced.def>novice.def);
  const foot=stats({...u,k:0});
  const aptitude=aptitudeMultiplier(generals[u.id],0);
  assert(Math.abs(experienced.atk-foot.atk*.7/aptitude)<1e-12);
  assert(Math.abs(experienced.def-foot.def*.7/aptitude)<1e-12);
  assert(!convertUnit(city,u,0));
  u.used=false;u.carriedGrain=1;assert(!convertUnit(city,u,0));
  u.carriedGrain=0;assert(convertUnit(city,u,0));
  assert.equal(u.k,0);assert.equal(u.xp,10);assert.equal(city.gear[0],1000+(kind===0?500:0)-500);
 }
}
