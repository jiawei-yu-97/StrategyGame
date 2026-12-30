const assert=require('node:assert/strict');
const fs=require('node:fs');
const code=fs.readFileSync(require.resolve('../officers.js'),'utf8')+'\n'+require('./battle_source.cjs')()+'\n'+
 ['grain','domestic','siege','policy'].map(f=>fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert',code+'\n('+test.toString()+')()')(assert);
function test(){
 function setup(){
  init();
  const attacker=army[0],c=towns.get(sources[1]),guard=army.find(u=>u.s===c.s);
  army=[attacker,guard];guard.p=guard.home=c.p;guard.hp=1000;c.res=2000;c.reserveOrg=70;
  return {attacker,c,guard};
 }
 function attack(attacker,c,damage){
  resolveSiege(attacker,{...siege(attacker,c),damage,counter:0,self:0});
 }
 {
  const {c,guard}=setup();
  const originalGov=c.gov;
  const commanderName=generals[guard.id];
  officers.__testGovernor50={command:50,politics:50};
  officers.__testGovernor100={command:100,politics:50};
  c.gov=actingGovernor;
  const neutral=garrisonStats(guard),neutralAll=defenders(c);
  c.gov='__testGovernor50';
  const baseline=garrisonStats(guard),baselineAll=defenders(c);
  assert.equal(baseline.atk,neutral.atk);assert.equal(baseline.def,neutral.def);
  c.gov='__testGovernor100';
  const boosted=garrisonStats(guard),boostedAll=defenders(c);
  for(const key of ['atk','def']){
   assert.ok(Math.abs(boosted[key]/baseline[key]-1.3)<1e-9);
   assert.ok(Math.abs(boostedAll[key]/baselineAll[key]-1.3)<1e-9,'garrison and reserve share bonus');
   assert.ok(Math.abs(neutralAll[key]-baselineAll[key])<1e-9);
  }
  if(commanderName){
   c.gov=commanderName;
   const combined=garrisonStats(guard);
   const factor=1+Math.max(0,officers[commanderName].command-50)*.006;
   assert.ok(Math.abs(combined.def/baseline.def-factor)<1e-9,'commander and governor roles apply');
  }
  c.gov=originalGov;
  delete officers.__testGovernor50;delete officers.__testGovernor100;
 }
 {
  const {attacker,c,guard}=setup();
  const reserve={hp:c.res,org:c.reserveOrg,s:c.s,p:c.p,home:c.p,k:0,xp:0,t:0,w:0,int:0,poli:0};
  const base=garrisonStats(reserve),station=garrisonStats(guard),g=defenders(c);
  assert.equal(g.atk,(guard.hp*station.atk+c.res*base.atk*rules.attack[3]/rules.attack[0])/g.hp);
  assert.equal(g.def,(guard.hp*station.def+c.res*base.def*rules.defense[3]/rules.defense[0])/g.hp);
  assert.equal(g.hp,3000);assert.equal(g.org,(guard.hp*guard.org+c.res*c.reserveOrg)/g.hp);
  const weights=g.parts.map(p=>p.hp/Math.sqrt(p.def));
  const expected=300*weights[0]/(weights[0]+weights[1]);
  const before=cityStrength(c);
  attack(attacker,c,300);
  assert.equal(before-cityStrength(c),300);
  assert.ok(Math.abs((1000-guard.hp)-expected)<=1,'guard casualties follow hp / sqrt(defense)');
  assert.equal((1000-guard.hp)+(2000-c.res),300);
 }
 {
  const {attacker,c,guard}=setup();
  c.res=0;guard.xp=0;
  const veteran={...guard,hp:1000,xp:10000};army.push(veteran);
  const parts=defenders(c).parts;
  assert.ok(parts[1].def>parts[0].def,'veteran has higher actual defense');
  attack(attacker,c,400);
  assert.equal(2000-cityStrength(c),400);
  assert.ok(veteran.hp>guard.hp,'higher-defense veteran suffers fewer casualties');
 }
 {
  const {attacker,c,guard}=setup();
  c.res=0;guard.hp=100;guard.xp=0;
  const veteran={...guard,hp:900,xp:10000};army.push(veteran);
  attack(attacker,c,990);
  assert.equal(guard.hp,0,'casualties capped at unit size');
  assert.equal(veteran.hp,10,'excess casualties redistributed');
  assert.equal(cityStrength(c),10);
 }
 {
  const {attacker,c,guard}=setup();
  Object.assign(attacker,{k:3,home:null,p:exits.get(c.p)[0],carriedGrain:12,carriedCash:5,carriedGear:[1,2,3]});
  c.grain=storageLimit(c,'grain')-2;
  const grain=c.grain,cash=c.cash,gear=[...c.gear],side=attacker.s;
  attack(attacker,c,cityStrength(c));
  assert.equal(guard.hp,0);assert.equal(c.res,0);assert.equal(c.s,side);
  assert.equal(attacker.home,c.p);assert.equal(attacker.carriedGrain,10);
  assert.equal(c.grain,grain+2);assert.equal(c.cash,cash+5);
  assert.deepEqual(c.gear,gear.map((n,i)=>n+i+1));
 }
 console.log('OK · reserve combat strength, weighted casualties, cap redistribution and capture');
}
