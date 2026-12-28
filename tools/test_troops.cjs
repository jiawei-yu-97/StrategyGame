const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require.resolve('../officers.js'),'utf8')+'\n'+require('./battle_source.cjs')()+'\n'+['grain','domestic','siege','policy'].map(f=>require('node:fs').readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert',src+'\n('+test.toString()+')()')(assert);
function test(){
 // 暴击另有测试（test_crit.cjs）；此处校验伤害公式，关闭暴击掷骰。
 rules.crit.base=0;rules.crit.cap=0;
 init();
 // 攻防各乘一次兵种适性；无将和运输队保持中性，预览与实际结算共用。
 const name=generals[0],saved=officers[name].aptitude;
 officers[name].aptitude={...saved,'步兵':'S'};
 const sample={...army[0],k:0,hp:5000,org:100};
 // 独立乘区，包含低统帅、远超训练上限的等级和自定义规则。
 for(const r of [rules,{...rules,commandRate:.006,experienceRate:.07,guardRate:.3}]){
  const unit={...sample,w:100,hp:r.guards[0]};
  const base=CombatFormula.stats(r,{...unit,w:0},50,50,1);
  for(const t of [0,50,90])for(const l of [1,4,101]){
   const s=CombatFormula.stats(r,unit,t,50,l,r.aptitude.S);
   const ratio=(1+(t-50)*r.commandRate)*(1+(l-1)*r.experienceRate)*(1+r.guardRate)*r.aptitude.S;
   for(const key of ['atk','def'])assert(Math.abs(s[key]/base[key]-ratio)<1e-12);
  }
 }
 const high=stats(sample);officers[name].aptitude={...saved,'步兵':'C'};
 const low=stats(sample),factor=rules.aptitude.S/rules.aptitude.C;
 assert(Math.abs(high.atk/low.atk-factor)<1e-12);assert(Math.abs(high.def/low.def-factor)<1e-12);
 const cart=stats({...sample,k:3}),noGeneral=stats({...sample,id:-1});
 officers[name].aptitude={...saved,'步兵':'S'};
 assert.equal(stats({...sample,k:3}).atk,cart.atk);assert.equal(stats({...sample,id:-1}).atk,noGeneral.atk);
 officers[name].aptitude=saved;
 assert.equal(rules.troopReference,5000);assert.equal(rules.troopExponent,.6);
 for(const [n,want] of [[500,201],[1000,305],[2000,462],[4000,700],[5000,800],[10000,1213],[15000,1547],[20000,1838]]) assert.equal(Math.round(rules.damage*effectiveTroops(n)),want);
 for(const exponent of [0,.5,.6,1,1.5]){rules.troopExponent=exponent;assert.equal(effectiveTroops(5000),5000)}
 rules.troopExponent=1;for(const n of [1,500,1000,5000,10000,20000])assert.equal(Math.round(rules.damage*effectiveTroops(n)),Math.round(rules.damage*n));
 rules.troopExponent=.6;let prev=0,increment=Infinity;for(let n=100;n<=20000;n+=100){const value=effectiveTroops(n),delta=value-prev;assert(value>prev);assert(delta<=increment+1e-9);prev=value;increment=delta}
 const u={...army[0],p:pos(15,14),k:0,hp:5000,org:100},v={...u,id:10,s:1,p:pos(16,14),hp:5000};army=[u,v];land[u.p]=land[v.p]='平原';refresh();
 for(const n of [0,1,500,1000,5000,10000,20000])for(const org of [0,50,100])for(const w of [0,100]){Object.assign(u,{hp:n,org,w});v.hp=5000;const [damage,loss]=hit(u,v);assert(Number.isFinite(damage)&&damage>=0&&damage<=v.hp);assert(Number.isFinite(loss));if(!n)assert.equal(damage,0)}
 Object.assign(u,{hp:20000,org:100,w:100});Object.assign(v,{hp:1,org:100,w:100});const snapshot=duel(u,v,2);assert.equal(snapshot.damage,1);assert(snapshot.counter>0);act(u,snapshot);assert.equal(v.hp,0);
 assert.equal(u.hp,20000-snapshot.counter);
 assert.equal(u.org,100-snapshot.self);
 for(const exponent of [.6,.7,.8,.85,1]){
  rules.troopExponent=exponent;
  Object.assign(v,{hp:20000,org:100,w:90});
  for(let i=0;i<4;i++){
   Object.assign(u,{hp:5000,org:100,w:75,used:false});
   const before={...v},preview=duel(u,v,2);
   const st=fieldStats(v,u),target=fieldStats(u,v);
   const scale=exponent===1?v.hp:5000*(v.hp/5000)**exponent;
   assert.equal(preview.counter,Math.min(u.hp,Math.round(.16*scale*st.atk/target.def)));
   act(u,preview);
   assert.equal(v.hp,before.hp-preview.damage);
   assert.equal(v.org,before.org-preview.loss);
   assert.equal(u.hp,5000-preview.counter);
  }
 }
 console.log('OK · troop scaling, boundaries and simultaneous counterattack');
}
