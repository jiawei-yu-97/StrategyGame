const assert=require('node:assert/strict');
const fs=require('node:fs');
const code=fs.readFileSync(require.resolve('../officers.js'),'utf8')+'\n'+require('./battle_source.cjs')()+'\n'+
 ['grain','domestic','siege','policy'].map(f=>fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert',code+'\n('+test.toString()+')()')(assert);
function test(){
 initField();startRealm();Grain.init();refresh();
 const c=towns.get(sources[1]),guard=army.find(u=>u.s===c.s),attacker=army.find(u=>u.s!==c.s);
 army=[attacker,guard];guard.home=guard.p=c.p;guard.hp=1000;c.res=2000;c.reserveOrg=70;
 attacker.p=exits.get(c.p)[0];refresh();
 const snapshot=()=>({unit:fieldStats(guard),army:defenders(c),attack:siege(attacker,c,c.p)});
 const before=snapshot(),original=activeMap.land[c.p];
 for(const ground of ['平原','林地','山地','水域']){
  activeMap.land[c.p]=ground;
  const after=snapshot();
  assert.deepEqual(after.unit,before.unit,'驻军攻防不得受底层地形影响 '+ground);
  assert.equal(after.army.atk,before.army.atk,'预备役和驻军攻击');
  assert.equal(after.army.def,before.army.def,'预备役和驻军防御');
  assert.equal(after.attack.damage,before.attack.damage,'攻城预测伤亡');
  assert.equal(after.attack.counter,before.attack.counter,'攻城预测反击');
 }
 activeMap.land[c.p]=original;
 assert.equal(land[c.p],siteTerrain(siteAt.get(c.p)),'显示和通行地形应为城池');
 console.log('OK · 城池独立地形、驻军与预备役及攻城预览');
}
const court=fs.readFileSync(require.resolve('../court.js'),'utf8');
assert.match(court,/const n=generals\[u\.id\],st=fieldStats\(u\)/,'城内面板应读取相同攻防');
