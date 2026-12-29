const assert=require('node:assert/strict');
const fs=require('node:fs');
const code=fs.readFileSync(require.resolve('../officers.js'),'utf8')+'\n'+require('./battle_source.cjs')()+'\n'+
 ['grain','domestic','siege','policy'].map(f=>fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert',code+'\n('+test.toString()+')()')(assert);
function test(){
 init();
 const attacker=army[0],c=towns.get(sources[1]),guard=army.find(u=>u.s===c.s);
 army=[attacker,guard];guard.p=guard.home=c.p;guard.hp=1000;c.res=2000;c.reserveOrg=70;
 const reserve={hp:c.res,org:c.reserveOrg,s:c.s,p:c.p,home:c.p,k:0,xp:0,t:0,w:0,int:0,poli:0};
 const base=garrisonStats(reserve),station=garrisonStats(guard),g=defenders(c);
 assert.equal(g.atk,(guard.hp*station.atk+c.res*base.atk*rules.attack[3]/rules.attack[0])/g.hp);
 assert.equal(g.def,(guard.hp*station.def+c.res*base.def*rules.defense[3]/rules.defense[0])/g.hp);
 assert.equal(g.hp,3000);assert.equal(g.org,(guard.hp*guard.org+c.res*c.reserveOrg)/g.hp);
 const before=cityStrength(c),attack={...siege(attacker,c),damage:300,counter:0,self:0};
 resolveSiege(attacker,attack);
 assert.equal(before-cityStrength(c),300);assert.equal(guard.hp,900);assert.equal(c.res,1800);
 Object.assign(attacker,{k:3,home:null,p:exits.get(c.p)[0],carriedGrain:12,carriedCash:5,carriedGear:[1,2,3]});
 c.grain=storageLimit(c,'grain')-2;
 const grain=c.grain,cash=c.cash,gear=[...c.gear];
 resolveSiege(attacker,{siege:c.p,damage:cityStrength(c),counter:0,self:0});
 assert.equal(attacker.home,c.p);assert.equal(attacker.carriedGrain,10);
 assert.equal(c.grain,grain+2);assert.equal(c.cash,cash+5);
 assert.deepEqual(c.gear,gear.map((n,i)=>n+i+1));
 console.log('OK · reserve combat strength and proportional casualties');
}
