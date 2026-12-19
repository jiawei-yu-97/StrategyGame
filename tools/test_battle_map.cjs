const assert=require('node:assert/strict'),fs=require('node:fs');
const load=require('./battle_source.cjs');
const libs=['officers','domestic','siege','policy'].map(f=>fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
function check(open=false){
 init();
 assert.equal(new Set(army.map(u=>u.p)).size,campaign?3:army.length);
 for(const [center,tiles] of cities){
  assert.equal(tiles.length,7);
  assert.equal(tiles[0],center);
  assert.deepEqual(new Set(tiles.slice(1)),new Set(cells.filter(i=>dist(i,center)===1)));
  assert(tiles.every(i=>!pass(i)));
  assert(perimeter(center).every(i=>pass(i)&&dist(i,center)===2));
 }
 assert.equal(locations[city],'南郑');
 assert.equal(locations[gate],'阳平关');
 assert.equal(land[gate],'关隘');
 assert(sources.every(i=>distances(exits.get(i))[gate]!=null));
 if(campaign)assert(army.every(u=>u.home===anchor(roster[u.id][2])));
 else assert(army.every(u=>pass(u.p)&&lines[u.s][u.p]));
 if(campaign){
  const u=army[0];u.home=null;u.k=2;
  const hit=new Set();
  for(const i of outskirts){
   u.p=i;refresh();
   const targets=options(u).filter(a=>a.siege===city).map(a=>a.to);
   assert.deepEqual(targets,cities.get(city).slice(1).filter(j=>dist(i,j)<=rules.range[u.k]));
   assert(!targets.includes(city));
   for(const t of targets)hit.add(t);
  }
  if(open){assert.equal(outskirts.length,12);assert.equal(hit.size,6)}
 }
 // 单格关隘是终点，驻军可在下一回合出关。
 const [u,v]=army;army=[u,v];
 u.home=v.home=null;u.p=near[gate][0];v.p=near[gate][1];refresh();
 const routes=moves(u),entry=routes.find(a=>a.to===gate);
 assert(entry);
 act(u,entry);assert(u.used&&at(gate)===u);
 assert(!moves(v).some(a=>a.to===gate));
 assert.equal(fieldStats(u).def,stats(u).def*rules.terrain.关隘[1]);
 assert.equal(fieldStats(v).def,stats(v).def*rules.terrain[land[v.p]][1]);
 begin(0);assert(options(u).some(a=>a.path&&a.to===entry.path[0]));
 return [city,gate]
}
for(const search of ['','?full']){
 const run=(prep,open=false)=>new Function('location','assert','open',load(prep)+'\n'+libs+'\nreturn ('+check.toString()+')(open)')({search},assert,open);
 const original=run('');
 run("battleMap.land.fill('平原');",true);
 const moved=run(`
  battleMap.sites.reverse();
  for(const site of battleMap.sites){
   if(['南郑','阳平关'].includes(site.name)){
    site.x+=2;site.tiles=site.tiles.map(i=>i+2);
   }
  }
 `);
 assert.deepEqual(moved,original.map(i=>i+2))
}
console.log('OK: both scenarios follow relocated sites');
