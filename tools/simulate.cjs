// Run with node tools/simulate.cjs. No browser or DOM required.
const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require.resolve('../battle.js'),'utf8');
new Function('assert',src+'\n('+simulate.toString()+')()')(assert);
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
 assert.equal(cityCells.size,12);
 for(const i of cityCells)assert(!pass(i));
 assert.equal(outskirts.length,10);
 assert(outskirts.every(i=>cityDistance(i)===1));
 assert(lines[1][pos(22,1)]?.length===2);
 const archer={...army[0],k:2,p:pos(14,14)},other={...army[10],k:2,p:pos(15,14)};
 for(const k of [2,4,5]){
  const shot=duel(archer,other,k);
  assert.equal(shot.counter,0);assert.equal(shot.self,rules.costs[k]);
  assert(duel({...archer,k:0},other,k).counter>0);
  assert(duel(archer,{...other,k:1},k).counter>0)
 }
 assert.deepEqual(starvation({...archer,hungry:3,hp:101,org:8}),{hp:6,org:8});
 const guo=army.find(u=>roster[u.id][0]==='郭淮');
 army=[army[0],guo];
 Object.assign(army[0],{p:depots[2],hp:100});
 guo.p=pos(13,10);refresh();
 const direct=lines[1][guo.p];
 assert.equal(direct[0],sources[1]);
 assert(direct.includes(pos(11,4))&&!direct.some(i=>depots.includes(i)));
 assert.equal(direct.length-1,19);
 army[0].p=pos(11,4);refresh();
 assert(lines[1][guo.p].includes(pos(28,4)));
 init();
 for(const s of [0,1])assert.equal(living(s).reduce((n,u)=>n+u.hp,0),50000);
 assert(army.every(u=>pass(u.p)&&lines[u.s][u.p]));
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
 v.p=pos(17,14);assert.equal(stats(u).t,72.5);
 v.hp=0;w.p=pos(17,14);
 const through=()=>moves(u).some(a=>a.path.slice(1,-1).includes(pos(16,14)));
 assert(!through());u.hp=20000;assert(through());
 w.p=pos(16,14);Object.assign(u,{hp:3000,t:w.t});
 const old=[land[w.p],land[u.p]];
 land[w.p]=land[u.p]='平原';refresh();
 const a=duel(u,w,2);assert.equal(a.damage,a.counter);
 land[u.p]='林地';
 assert.equal(duel(u,w,2).damage,a.damage);
 assert.equal(fieldStats(w,u).attackTerrain,1.05);
 assert.equal(duel(u,w,2).counter,Math.round(rules.damage*effectiveTroops(w.hp)*stats(w).atk*1.05/(stats(u).def*1.2)));
 land[u.p]='平原';
 act(u,a);assert.equal(u.xp,1);assert.equal(w.xp,1);
 assert(duel(u,w,2).counter<a.counter);
 land[w.p]='关隘';assert(duel(u,w,2).damage<duel(u,w,2).counter);
 [land[w.p],land[u.p]]=old;
 const full=stats(u);u.org=0;assert(stats(u).atk<full.atk&&stats(u).def<full.def);
 u.hp=1000;u.xp=55;assert.equal(level(u.xp),11);reinforce(u,1000);assert.equal(u.xp,27.5);
 v.hp=2000;v.xp=1;merge(u,v);assert.equal(u.xp,14.25);
 init();
 const trainee=army[8];
 for(let i=0;i<18;i++){begin(0);act(trainee,options(trainee).find(a=>a.kind===8))}
 begin(0);assert.equal(level(trainee.xp),4);assert(!options(trainee).some(a=>a.kind===8));
 army[10].p=trunks[0][0][3];army[11].p=trunks[0][1][2];refresh();
 begin(0);assert(!options(trainee).some(a=>[3,8].includes(a.kind)));
 begin(0);assert(trainee.hp<4000&&trainee.hungry===2);
 for(const player of [0,1])for(const d of [0,1,2]){
  init(player,d);
  assert.equal(living(1-player).reduce((n,u)=>n+u.hp,0),[40000,50000,60000][d]);
  for(const path of trunks.flat())for(let i=1;i<path.length;i++)assert.equal(dist(path[i-1],path[i]),1);
  for(const u of army){
   assert(pass(u.p)&&lines[u.s][u.p][0]===sources[u.s]);
   assert.equal(u.xp,Math.max(0,roster[u.id][9]+(u.s===player?0:difficulties[d].xp)));
   assert.equal(u.cap,u.s===player?100:difficulties[d].cap);
   assert(!moves(u).some(a=>a.path.some(i=>land[i]==='城池')))
  }
 }
 init();army[0].p=pos(28,19);refresh();assert(controls());
 army[16].hp=army[0].hp;refresh();assert.equal(cityOwner(),-1);assert(!controls());
 init();army[16].hp=0;army[0].p=pos(28,19);refresh();
 for(let i=1;i<=3;i++){begin(0);assert.equal(result(true)?.[0],i===3?0:undefined)}
 living(1).forEach(u=>u.hp=0);assert(result()[1].includes('完全'));
 init();living(0).forEach(u=>u.hp=0);assert.equal(result()[0],1);
 init();
 for(round=1;round<=6;round++)for(const s of [0,1]){
  begin(s);
  for(const u of living(s))while(u.hp&&!u.used){
   const a=ai(u);
   assert(options(u).some(b=>b.kind===a.kind&&b.to===a.to));act(u,a)
  }
 }
 console.log('OK · 6 rounds',historyLog.length-1,'actions',...[0,1].map(s=>living(s).reduce((n,u)=>n+u.hp,0)))
}
