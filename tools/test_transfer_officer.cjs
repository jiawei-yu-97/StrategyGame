const assert=require('node:assert/strict');
const fs=require('node:fs');
const src=require('node:fs').readFileSync(require.resolve('../officers.js'),'utf8')+'\n'+require('./battle_source.cjs')()+'\n'+['grain','domestic','siege','policy'].map(f=>fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert',src+'\n('+test.toString()+')()')(assert);
function test(){
 init();
 // A player city with a commander whose unit is stationed there, and a friendly city the commander can reach.
 // Put the first named player unit in a player city so its commander is stationed there.
 const c=[...towns.values()].find(t=>t.s===0&&!isGate(t.p)),u=living(0).find(x=>generals[x.id]);
 u.home=u.p=c.p;const commander=generals[u.id];
 const dest=[...towns.values()].find(t=>t.s===0&&!isGate(t.p)&&t.p!==c.p&&transferTurns(c.p,t.p,0)!=null);
 const used=new Set([...generals].filter(Boolean));
 for(const t of towns.values())for(const n of [...t.free,t.gov])used.add(n);
 const idle=Object.keys(officers).find(n=>!used.has(n));
 assert(c&&dest&&commander&&idle);
 const turns=transferTurns(c.p,dest.p,0),hp=u.hp;

 // A commander who is also governor: both posts end, the unit keeps its troops and stays in the city.
 c.gov=commander;c.free.push(idle);const before=transfers.length;
 assert.deepEqual(transferOfficer(c,commander,dest.p),{unit:true,gov:true});
 assert.equal(generals[u.id],'');assert.equal(u.t,0);assert.equal(u.hp,hp);
 assert(stationed(c).includes(u));
 assert.equal(c.gov,actingGovernor);
 assert(!c.free.includes(commander));
 assert.deepEqual(transfers.at(-1),{s:0,name:commander,dest:dest.p,left:turns});
 assert.equal(transfers.length,before+1);

 // An idle officer leaves c.free and keeps no post in the city.
 assert.deepEqual(transferOfficer(c,idle,dest.p),{unit:false,gov:false});
 assert(!c.free.includes(idle));
 assert.deepEqual(transfers.at(-1),{s:0,name:idle,dest:dest.p,left:turns});

 // Nothing left to move: an officer with no post in c, or a move to the city itself, returns null.
 assert.equal(transferOfficer(c,idle,dest.p),null);
 c.free.push(idle);
 assert.equal(transferOfficer(c,idle,c.p),null);
 assert.equal(transferOfficer(c,'不存在',dest.p),null);
 console.log('Officer transfer, governor and commander release passed');
}
