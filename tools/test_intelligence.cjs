const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=['officers.js',...require('./scenario_source.cjs').files].map(f=>fs.readFileSync(require.resolve('../'+f),'utf8')).join('\n');
new Function('assert',source+'\n('+test.toString()+')()')(assert);
function test(){
 const close=(a,b)=>assert(Math.abs(a-b)<1e-12,`${a} != ${b}`);
 const unit={k:0,hp:5000,w:50,org:100};
 const stats=i=>CombatFormula.stats(rules,{...unit,int:i},50,50,1);
 const flat=rules.terrain.平原;
 const field=(i,k,tile,ek,et)=>CombatFormula.field(rules,stats(i),k,tile,ek,et);
 assert.equal(CombatFormula.unitIntelligence(rules,{int:0}),0);
 assert.equal(CombatFormula.unitIntelligence(rules,{}),rules.intelligence.neutral);
 const sample=i=>field(i,1,flat,0,flat);
 const a=sample(85).modifiers.matchAttack.value,b=sample(87).modifiers.matchAttack.value;
 const m=rules.match[1][0],deviation=Math.abs(m-1);
 assert(b>a&&b-a<.003);
 close(a,m+deviation*CombatFormula.intelligence(rules,85));
 close(field(85,0,flat,1,flat).modifiers.matchDefense.value,1+rules.intelligence.defenseWeight*deviation*CombatFormula.intelligence(rules,85));
 const terrains=Object.values(rules.terrain);
 const ints=[0,25,50,75,85,87,100];let cases=0,minRatio=Infinity,maxRatio=0;
 for(let k=0;k<rules.match.length;k++)for(let e=0;e<rules.match.length;e++){
  const m=rules.match[k][e];
  for(const tile of terrains)for(const enemyTile of terrains){
   const d=terrainDefense(enemyTile,e),t=enemyTile[2][k];
   const atk=field(50,k,tile,e,enemyTile),def=field(50,e,enemyTile,k,tile);
   assert.equal(atk.atk,stats(50).atk*t*m);
   assert.equal(def.def,stats(50).def*d);
   for(const i of ints)for(const j of ints){
    const x=field(i,k,tile,e,enemyTile),y=field(j,e,enemyTile,k,tile);
    assert(x.atk>=0&&y.def>0&&Number.isFinite(x.atk/y.def));
    if(m>0){const ratio=x.modifiers.matchAttack.value/y.modifiers.matchDefense.value;
     if(m>1)assert(ratio>1);else if(m<1)assert(ratio<1);else close(ratio,1);
    }
    const ratio=x.atk/y.def;minRatio=Math.min(minRatio,ratio);maxRatio=Math.max(maxRatio,ratio);cases++;
   }
  }
 }
 const no=field(85,0,rules.terrain.林地);
 for(const key of ['matchAttack','matchDefense','terrainAttack'])assert.equal(no.modifiers[key],null);
 assert(no.modifiers.terrainDefense);
 const blocked=[[],1,[0,0,0,0]];
 assert.equal(field(100,0,flat,1,blocked).attackTerrain,0);
 console.log(`OK · intelligence ${cases} terrain and attribute combinations; effective ratio ${minRatio.toFixed(4)}–${maxRatio.toFixed(4)}`);
}
const runtime=fs.readFileSync(require.resolve('../officers.js'),'utf8')+'\n'+require('./battle_source.cjs')()+'\n'+
 ['grain','domestic','siege','policy'].map(f=>fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert',runtime+'\n('+runtimeTest.toString()+')()')(assert);
function runtimeTest(){
 init();
 const u={...army[0],p:pos(15,14),int:50},v={...army.find(x=>x.s!==army[0].s),p:pos(16,14),int:50};
 army=[u,v];refresh();
 const tiles=Object.keys(rules.terrain);
 const legacy=(a,b,kind=2)=>{
  const x=stats(a),y=stats(b),tile=rules.terrain[land[b.p]];
  const attack=x.atk*tile[2][unitKind(a)]*rules.match[unitKind(a)][unitKind(b)];
  const defense=y.def*terrainDefense(tile,unitKind(b));
  return CombatFormula.hit(rules,a,b,{atk:attack},{def:defense,p:y.p},kind)[0]
 };
 for(const k of [0,1,2,3])for(const e of [0,1,2,3])for(const t of tiles)for(const q of tiles){
  u.k=k;v.k=e;land[u.p]=t;land[v.p]=q;
  const a=duel(u,v,2);
  assert.equal(a.damage,legacy(u,v));
  assert.equal(a.counter,canCounter(u,v)?legacy(v,u):0);
 }
 land[u.p]=land[v.p]='平原';u.k=1;v.k=0;u.int=85;v.int=87;
 assert.equal(duel(u,v,2).damage,hit(u,v)[0]);
 assert.equal(duel(u,v,2).counter,hit(v,u)[0]);
 const name=generals[u.id];generals[u.id]='';u.int=0;
 assert.equal(stats(u).intelligence,rules.intelligence.neutral);
 generals[u.id]=name;assert.equal(stats(u).intelligence,0);
 delete u.int;assert.equal(stats(u).intelligence,rules.intelligence.neutral);
 console.log('OK · runtime neutral damage, counterattack and missing intelligence');

 const c=towns.get(sources[v.s]),cityTile=rules.terrain.城池;
 v.home=v.p=c.p;v.int=87;v.k=1;c.res=1000;c.gov=actingGovernor;
 const reserve={hp:c.res,org:c.reserveOrg,s:c.s,p:c.p,k:0,xp:0,t:0,w:0,poli:0};
 const base=stats(v),reserveBase=stats(reserve);
 const oldAttack=cityTile[2][v.k];
 cityTile[2][v.k]=1.2; // 非中性城市攻击倍率用于验证反击确实乘入。
 const stationedPower=fieldStats(v),guard=defenders(c),attack=siege(u,c,c.p);
 assert.equal(stationedPower.atk,base.atk*cityTile[2][v.k]);
 assert.equal(stationedPower.def,base.def*cityTile[1]);
 assert.equal(guard.atk,(v.hp*stationedPower.atk+c.res*(reserveBase.atk*cityTile[2][0]*rules.attack[3]/rules.attack[0]))/guard.hp);
 assert.equal(guard.def,(v.hp*stationedPower.def+c.res*(reserveBase.def*cityTile[1]*rules.defense[3]/rules.defense[0]))/guard.hp);
 assert.equal(attack.counter,Math.min(u.hp,Math.round(rules.damage*u.hp*guard.atk/(stats(u).def*terrainDefense(rules.terrain[land[u.p]],u.k)))));
 for(const tile of ['平原','林地','山地']){
  land[c.p]=tile;
  assert.deepEqual(fieldStats(v),stationedPower);
  assert.deepEqual(siege(u,c,c.p),attack);
 }
 const deployed={...v,home:null,p:u.p};
 land[deployed.p]='山地';
 assert.equal(fieldStats(deployed).def,stats(deployed).def*CombatFormula.modifier(rules,terrainDefense(rules.terrain.山地,v.k),v.int).value);
 cityTile[2][v.k]=oldAttack;
 console.log('OK · city attack and defense, reserves, underlying terrain and return to field combat');
}
