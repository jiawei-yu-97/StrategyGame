const assert=require('node:assert/strict');
const code=['officers','battle','domestic'].map(f=>require('node:fs').readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert','location',code+'\n('+test.toString()+')()')(assert,{search:'?full'});
function test(){
 init();
 assert.equal(Object.keys(officers).length,141);
 assert.equal(cityOwner(),1);
 assert.equal(depots.length,0);
 assert(!land.includes('古道'));
 assert(army.every(u=>u.home!=null&&options(u).length===0));
 assert.equal(new Set([...generals,...[...towns.values()].flatMap(c=>[c.gov,...c.free])]).size,31);
 for(const p of sources)assert(perimeter(p).filter(i=>toCity[i]).length>=3);
 const c=towns.get(sources[0]),u=army[0],old=u.hp,exp=u.xp;
 assert(!recruit(c,0,c.res+1,u));
 assert(recruit(c,0,1000,u));assert.equal(u.xp,old*exp/(old+1000));
 changeOffice(c,'法正',u);changeOffice(c,'法正');assert.equal(c.gov,'诸葛亮');
 const pop=c.pop;disband(c,u);assert.equal(c.pop,pop+old+1000);assert(c.free.includes('法正'));
 const v=army[1];v.xp=7;v.train=0;buildHouse(c,4);
 for(let i=0;i<5;i++)settle(0);
 assert.equal(v.xp,7);assert.equal(c.build[4],1);assert(c.grain<=storage(c));
 init();
 const base=towns.get(sources[1]);
 policies[1]={tax:0,draft:0};base.cash=500;base.budget=[400,300,400];
 const stock=base.gear.slice();settle(1);
 assert.deepEqual(base.gear.map((v,i)=>v-stock[i]),[400,0,100]);assert.equal(base.cash,0);
 assert(!capability('独立粮仓').production&&capability('关隘').appoint);
 init();assert(deploy(towns.get(sources[0]),army[0]));
 army[0].p=outskirts[0];refresh();conquer();
 assert.equal(cityOwner(),0);assert(towns.get(city).pros<14);
 assert.equal(army[16].home,sources[1]);
 init();
 let winner,attacks=0;
 for(;round<=30&&!winner;round++){
  for(const s of [0,1]){
   if(round>1||s)begin(s);
   musterAI(s);
   for(const u of living(s)){
    while(u.hp&&!u.used){
     const a=ai(u);if(a.label)attacks++;act(u,a)
    }
   }
   assert.equal(new Set([...living(0),...living(1)].map(u=>u.p)).size,living(0).length+living(1).length);
   winner=result(!!s);if(winner)break
  }
 }
 console.log('AI',round-1,attacks,winner);
 assert(attacks>0&&winner)
}
