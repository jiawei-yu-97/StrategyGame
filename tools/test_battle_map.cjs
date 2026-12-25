const assert=require('node:assert/strict'),fs=require('node:fs');
const load=require('./battle_source.cjs');
const officersSource=fs.readFileSync(require.resolve('../officers.js'),'utf8');
const libs=['grain','domestic','siege','policy'].map(f=>fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
function check(open=false){
 init();
 if(!campaign)assert.equal(new Set(army.map(u=>u.p)).size,army.length);
 for(const [center,tiles] of cities){
  if(!isGate(center))assert(towns.get(center).res>=1000,place(center));
  if(isGate(center)){assert.deepEqual(tiles,[center]);continue}
  assert.equal(tiles.length,7);
  assert.equal(tiles[0],center);
  assert.deepEqual(new Set(tiles.slice(1)),new Set(cells.filter(i=>dist(i,center)===1)));
  assert(tiles.every(i=>!pass(i)));
  assert(perimeter(center).every(i=>pass(i)&&dist(i,center)===2));
 }
 assert.equal(locations[city],'南郑');
 assert.equal(locations[gate],'阳平关');
 assert.equal(land[gate],'关隘');
 assert(sources.every(i=>exits.get(gate).some(j=>distances(exits.get(i))[j]!=null)));
 assert(army.every(u=>campaign||isGate(u.home)?towns.get(u.home)?.s===u.s:pass(u.p)&&lines[u.s][u.p]));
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
 init();
 if(open){
  const [u,v]=army;army=[u,v];
  u.home=null;u.p=exits.get(gate)[0];v.p=v.home=gate;
  const target=exits.get(gate).find(i=>dist(i,u.p)===2&&!near[i].some(j=>near[u.p].includes(j)));
  assert(target!=null);
  const c=towns.get(gate);
  for(const s of [1,-1,0]){
   c.s=s;refresh();
   const routes=moves(u);
   assert(!routes.some(a=>a.to===gate&&a.enter==null));
   assert.equal(routes.some(a=>a.enter===gate),s===0);
   assert.equal(routes.some(a=>a.path.includes(gate)&&a.to===target&&a.kind===0),s===0)
  }
  u.delegation={target};
  const order=delegatedMove(u);assert.deepEqual(order.path,[u.p,gate,target]);
  act(u,order,true);assert.equal(u.p,target);assert.equal(v.home,gate);
  init()
 }
 const fort=towns.get(gate),attacker=army[0];
 const guard=stationed(fort)[0];
 assert.equal(generals[guard.id],'夏侯尚');assert.equal(fort.res,0);assert.equal(cityStrength(fort),3000);
 attacker.home=null;attacker.p=exits.get(gate)[0];refresh();
 const assault=options(attacker).find(a=>a.siege===gate);
 assert.equal(assault.label,'攻关');assert(assault.counter>0);
 act(attacker,assault);assert.equal(guard.hp,3000-assault.damage);
 assert.equal(fort.s,1);begin(1);assert.equal(guard.hp,3000-assault.damage);
 for(const p of [gate,anchor('江州')]){
  init();
  const [u,v]=army;army=[u,v];
  u.home=v.home=null;[u.p,v.p]=exits.get(p);refresh();
  const c=towns.get(p);c.s=-1;c.gov=actingGovernor;c.res=0;
  act(u,options(u).find(a=>a.siege===p));assert.equal(c.s,0);
  const before=[c.cash,c.grain,c.res,...c.gear];
  act(v,moves(v).find(a=>a.enter===p));round++;begin(0);
  if(isGate(p))assert.deepEqual([c.cash,c.grain,c.res,...c.gear],before);
  else if(!campaign){
   assert(c.cash>before[0]&&c.grain>before[1]);
   assert.deepEqual([c.res,...c.gear],before.slice(2))
  }
  act(u,moves(u).find(a=>a.enter===p));assert.equal(stationed(c).length,2);
  assert.equal(cityStrength(c),u.hp+v.hp+c.res);
  round++;begin(0);assert(canDeploy(c,u))
 }
 return [city,gate]
}
for(const search of ['','?full']){
 const run=(prep,open=false)=>new Function('location','assert','open',officersSource+'\n'+load(prep)+'\n'+libs+'\nreturn ('+check.toString()+')(open)')({search},assert,open);
 const original=run('');
 if(!search)new Function('assert',officersSource+'\n'+load()+'\n'+libs+`
  init();
  assert.equal(living(0).filter(u=>col(u.p)<col(gate)&&cityRoutes.get(gate)[u.p]<=6).length,5);
  assert.equal(living(0).filter(u=>col(u.p)>col(city)&&cityRoutes.get(city)[u.p]<=10).length,3);
 `)(assert);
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
