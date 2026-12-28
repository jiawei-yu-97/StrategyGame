// Run with node tools/simulate.cjs. No browser or DOM required.
const assert=require('node:assert/strict');
const load=prepare=>require('node:fs').readFileSync(require.resolve('../officers.js'),'utf8')+'\n'+require('./battle_source.cjs')(prepare)+'\n'+['grain','domestic','siege','policy'].map(f=>require('node:fs').readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
// 在一段平地上隔离验证移动、光环和战斗公式。
new Function('assert',load("for(let y=10;y<=17;y++)for(let x=9;x<=23;x++)battleMap.land[y*battleMap.n+x]='平原';")+'\n('+simulate.toString()+')()')(assert);
function simulate(){
 init();
 assert.equal(dist(pos(11,11),pos(12,12)),1);
 assert.equal(dist(pos(12,11),pos(13,12)),2);
 for(const c of [11,12]){
  const p=pos(c,12),r=c%2?13:11;
  assert.deepEqual(new Set(near[p]),new Set([pos(c,11),pos(c,13),pos(c-1,12),pos(c+1,12),pos(c-1,r),pos(c+1,r)]));
  assert.equal(cells.filter(i=>dist(p,i)===2).length,12)
 }
 assert(near[pos(0,12)].every(i=>col(i)<=1));
 assert.equal(cityCells.size,battleMap.sites.flatMap(s=>s.tiles).length);
 for(const i of cityCells)assert(!pass(i));
 assert(outskirts.length>1);
 assert(outskirts.every(i=>cityDistance(i)===1));
 assert(exits.get(sources[1]).some(i=>lines[1][i]?.length===2));
 const archer={...army[0],k:2,p:pos(14,14)},other={...army[10],k:2,p:pos(15,14)};
 for(const k of [2,4,5]){
  const shot=duel(archer,other,k);
  assert.equal(shot.counter,0);assert.equal(shot.self,rules.costs[k]);
  assert(duel({...archer,k:0},other,k).counter>0);
  assert(duel(archer,{...other,k:1},k).counter>0)
 }
 assert.deepEqual(starvation({...archer,hungry:3,hp:101,org:8}),{hp:6,org:8});
 const direct=lines[1].find(path=>path?.length>5&&path.slice(1).every(pass)),target=direct.at(-1);
 assert.equal(towns.get(direct[0]).s,1);
 const cut=direct[1];
 army=[army[0],army[10]];army[0].p=cut;army[1].p=target;refresh();
 assert(!lines[1][target]?.includes(cut));
 init();
 for(const s of [0,1])assert.equal(living(s).reduce((n,u)=>n+u.hp,0),s?97000:98000);
 assert(living(0).concat(living(1)).every(u=>pass(u.p)&&lines[u.s][u.p]));
 const [u,v,w]=army;
 army=[u,v,w];
 Object.assign(u,{p:pos(15,14),k:0,w:100,hp:3000,xp:0});
 Object.assign(v,{...u,id:1,p:pos(16,14)});
 Object.assign(w,{...u,id:10,p:pos(22,14),s:1});
 refresh();
 assert.equal(stats(u).bonus,2000);
 assert(!moves(u).some(a=>a.to===v.p));
 assert(moves(u).some(a=>a.path.includes(v.p)));
 v.hp=1;v.t=95;u.t=65;
 assert.equal(stats(u).t,80);assert.equal(auraEffect(u,"t").source,v);
 v.p=pos(17,14);assert.equal(stats(u).t,73);
 v.hp=0;w.p=pos(17,14);
 const through=()=>moves(u).some(a=>a.path.slice(1,-1).includes(pos(16,14)));
 assert(!through());u.hp=20000;assert(through());
 w.p=pos(16,14);Object.assign(u,{hp:3000,t:w.t,int:50});w.int=50;
 const old=[land[w.p],land[u.p]];
 land[w.p]=land[u.p]='平原';refresh();
 const a=duel(u,w,2);assert.equal(a.damage,a.counter);
 land[u.p]='林地';
 assert.equal(duel(u,w,2).damage,a.damage);
 const forestAttack=rules.terrain.林地[2][w.k],forestDefense=terrainDefense(rules.terrain.林地,u.k);
 assert.equal(fieldStats(w,u).attackTerrain,forestAttack);
 assert.equal(duel(u,w,2).counter,Math.round(rules.damage*effectiveTroops(w.hp)*stats(w).atk*forestAttack/(stats(u).def*forestDefense)));
 land[u.p]='平原';
 act(u,a);assert.equal(u.xp,1);assert.equal(w.xp,1);
 assert(duel(u,w,2).counter<a.counter);
 land[w.p]='关隘';assert(duel(u,w,2).damage<duel(u,w,2).counter);
 [land[w.p],land[u.p]]=old;
 const full=stats(u);u.org=0;assert(stats(u).atk<full.atk&&stats(u).def<full.def);
 u.hp=1000;u.xp=55;assert.equal(level(u.xp),11);reinforce(u,1000);assert.equal(u.xp,27.5);
 v.hp=2000;v.xp=1;merge(u,v);assert.equal(u.xp,14.25);
 init();
 const trainee=army[7];trainee.xp=0;
 for(let i=0;i<18;i++){round++;begin(0);act(trainee,options(trainee).find(a=>a.kind===8))}
 round++;begin(0);assert.equal(level(trainee.xp),4);assert(!options(trainee).some(a=>a.kind===8));
 trainee.carriedGrain=0;
 army=[trainee,...near[trainee.p].map((p,id)=>({...army[10],id:id+10,p}))];refresh();
 round++;begin(0);assert(!options(trainee).some(a=>[3,8].includes(a.kind)));
 const beforeStarvation=trainee.hp;
 round++;begin(0);assert(trainee.hp<beforeStarvation&&trainee.hungry===2);
 for(const player of [0,1])for(const d of [0,1,2]){
  init(player,d);
  assert.equal(living(1-player).reduce((n,u)=>n+u.hp,0),roster.filter(r=>r[1]===1-player).reduce((n,r)=>n+Math.round(r[4]*difficulties[d].troops),0));
  for(const path of army.map(u=>lines[u.s][u.p]))for(let i=1;i<path.length;i++)if(i>1)assert.equal(dist(path[i-1],path[i]),1);
  for(const u of army.filter(u=>u.home==null)){
   assert(pass(u.p)&&towns.get(lines[u.s][u.p][0]).s===u.s);
   assert.equal(u.xp,Math.max(0,roster[u.id][9]+(u.s===player?0:difficulties[d].xp)));
   assert.equal(u.cap,u.s===player?100:difficulties[d].cap);
   assert(!moves(u).some(a=>a.enter==null&&a.path.some(i=>land[i]==='城池')))
  }
 }
 init();const expectedGovernor=towns.get(city).gov;
 army=[army[0],army.find(u=>u.s===1)];army[0].p=outskirts[0];army[1].p=near[gate][0];refresh();
 assert.equal(cityOwner(),1);assert(!controls());
 assert.equal(towns.get(city).gov,expectedGovernor);
 assert.equal(cityStrength(towns.get(city)),1000);
 const attack=options(army[0]).find(a=>a.siege===city);
 assert(attack&&attack.counter>0);act(army[0],attack);
 assert.equal(cityOwner(),0);assert.equal(towns.get(city).gov,actingGovernor);
 assert.equal(result(true),undefined);assert.equal(held,0);
 for(let i=1;i<=3;i++){round++;begin(0);assert.equal(result(true)?.[0],i===3?0:undefined)}
 living(1).forEach(u=>u.hp=0);assert(!result());towns.get(sources[1]).s=0;assert(!result());towns.get(gate).res=0;assert(!result());
 towns.get(anchor('冀县')).res=0;assert.equal(result()[0],0);
 init();living(0).forEach(u=>u.hp=0);assert(!result());towns.get(sources[0]).s=1;assert.equal(result()[0],1);
 init();
 if(process.argv.includes('--rules-only'))return;
 for(round=1;round<=6;round++)for(const s of [0,1]){
  begin(s);
  for(const u of living(s))while(u.hp&&!u.used){
   const a=ai(u);
   assert(options(u).some(b=>b.kind===a.kind&&b.to===a.to));act(u,a)
  }
 }
 console.log('OK · 6 rounds',historyLog.length-1,'actions',...[0,1].map(s=>living(s).reduce((n,u)=>n+u.hp,0)))
}
