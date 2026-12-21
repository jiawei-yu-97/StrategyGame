const assert=require('node:assert/strict');
const fs=require('node:fs');
const code=['officers','grain','battle','domestic','policy','siege'].map(f=>f==='battle'?require('./battle_source.cjs')():fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
for(const id of ['hanzhong','qishan','shu','jiang'])for(const full of ['', '&full']){
 new Function('assert','location',code+`
 init();
 const key=scenario?scenarioId:'hanzhong';
 for(const [name,hp] of Object.entries(gateGuards[key])){
  init();
  const c=towns.get(anchor(name)),u=stationed(c).find(u=>u.id>=roster.length);
  assert(u,name);assert.equal(u.hp,hp);assert.equal(c.res,0);
  assert.equal(generals[u.id],districts[key][name]?.[1]??scenario.governors[0]);
  assert.equal(c.gov,actingGovernor);
  assert.equal(cityStrength(c)>=hp,true);
  assert(defenders(c).parts.some(part=>part.u===u));
  for(const v of stationed(c))if(v!==u)v.hp=0;
  const attacker={...army.find(v=>v.s!==u.s),hp:10000,org:100};
  const attack=siege(attacker,c);
  assert(attack.damage>0&&attack.counter>0);
  resolveSiege(attacker,{...attack,damage:1});assert.equal(u.hp,hp-1);
  for(const v of army)if(v!==u&&v.home==null)v.hp=0;
  side=u.s;refresh();
  if(!exits.get(c.p).length){
   assert.equal(name,'子午关');
   assert(!canDeploy(c,u));
   assert.equal(moves(sortiePreview(u)).length,0);
   console.log(key,name,'无可用出口，粮源可达:',Grain.preview(u).reachable);
   continue
  }
  assert(canDeploy(c,u));
  const sortie=moves(sortiePreview(u)).find(a=>a.enter==null);
  assert(sortie,name);act(u,sortie);assert.equal(u.home,null);
  for(const level of [0,2]){
   init(1-u.s,level);
   const guard=stationed(towns.get(anchor(name))).find(v=>v.id>=roster.length);
   assert.equal(guard.hp,Math.round(hp*difficulties[level].troops));
   assert.equal(guard.xp,Math.max(0,difficulties[level].xp));
   assert.equal(guard.cap,difficulties[level].cap);
  }
 }
 `)(assert,{search:(id==='hanzhong'?'?':'?scenario='+id)+full});
}
console.log('Gate guards: all scenarios and modes passed');
