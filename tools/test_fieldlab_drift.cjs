// 设计工作台的 fieldLab 保留了一份交锋公式（stats、fieldStats、hit、duel、暴击率），它读取 battle.js 的 army、land 等状态，
// 暂不共用，因此用本测试比较两者在同一组交锋上的结果。战斗模拟（#sim）经 fieldLab 计算，不另存公式，也由本测试覆盖。
// 任何一处改动公式而另一处未改，本测试失败。
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const html=read('design.html');
const startMarker='const fieldLab=(function(location,rules,roster){',endMarker='})(location,structuredClone(rules),structuredClone(roster));';
const start=html.indexOf(startMarker),end=html.indexOf(endMarker,start);
assert(start>=0&&end>start,'design.html fieldLab block not found');
const fieldLabSource=html.slice(start,end+endMarker.length);
const designCode=read('officers.js')+'\n'+read('maps/qinchuan-10km-v2.js')+'\n'+require('./scenario_source.cjs').source()+'\n'+fieldLabSource+'\nreturn fieldLab;';
const design=new Function('location',designCode)({search:''});

// 两边使用同一组交锋：兵种 0-3 两两组合，组织度 0/50/100，战法 2/4/5，距离 1-2，兵力 500/5000/20000，地形与指数各轮换。
function battleProbe(a,b,kind,alpha,distance,crit){
 const unit=(x,id,p)=>({...x,id,s:id,p,max:x.hp,cap:Math.max(100,x.org),hungry:0,used:false,moved:false});
 const u=unit(a,0,pos(8,8)),v=unit(b,1,pos(8+distance,8));
 army=[u,v];land[u.p]=a.tile;land[v.p]=b.tile;
 rules.troopExponent=alpha;
 const pick=s=>({t:s.t,p:s.p,l:s.l,bonus:s.bonus,atk:s.atk,def:s.def,match:s.match,attackTerrain:s.attackTerrain});
 return [pick(fieldStats(u,v)),pick(fieldStats(v,u)),duel(u,v,kind),canCounter(u,v),hit(u,v,kind,crit),hit(v,u,2,1),critChance({w:a.w,id:0}),critChance({w:a.w,id:99})]
}
const battle=new Function(read('officers.js')+'\n'+require('./battle_source.cjs')()+'\n'+battleProbe.toString()+'\nreturn battleProbe;')();

const rules=new Function(read('officers.js')+'\n'+read('maps/qinchuan-10km-v2.js')+'\n'+require('./scenario_source.cjs').source()+'\nreturn rules;')();
const names=new Function(read('officers.js')+'\n'+require('./battle_source.cjs')()+'\nreturn generals.slice(0,2);')();
assert.equal(rules.terrain.草地,rules.terrain.戈壁);
const tiles=Object.keys(rules.terrain);
const troops=[500,5000,20000],kinds=[2,4,5],alphas=[.6,1],orgs=[0,50,100],distances=[1,2],crits=[1,1.3];
let cases=0;
for(let ka=0;ka<4;ka++)for(let kd=0;kd<4;kd++)for(const org of orgs)for(const kind of kinds)for(const distance of distances)for(const hp of troops){
 const i=cases++;
 const alpha=alphas[i%alphas.length],crit=crits[i%crits.length];
 const a={name:names[0],k:ka,hp,t:(i*7)%100,w:(i*13)%100,int:50,poli:(i*11)%100,xp:i%7,org,tile:tiles[i%tiles.length]};
 const b={name:names[1],k:kd,hp:troops[(i+1)%troops.length],t:(i*5+20)%100,w:(i*17+3)%100,int:50,poli:(i*3+40)%100,xp:(i+2)%7,org:100-org/2,tile:tiles[(i+2)%tiles.length]};
 const pick=s=>({t:s.t,p:s.p,l:s.l,bonus:s.bonus,atk:s.atk,def:s.def,match:s.match,attackTerrain:s.attackTerrain});
 const d=design.trial(a,b,kind,alpha,distance);
 const ea=a.tile==='水域'?2:ka,eb=b.tile==='水域'?2:kd;
 assert.equal(d[0].match,rules.match[ea][eb]);
 assert.equal(d[1].match,rules.match[eb][ea]);
 const dh=design.engage(a,b,distance,alpha),du=dh.u,dv=dh.v;
 const want=JSON.stringify(battle(a,b,kind,alpha,distance,crit));
 const got=JSON.stringify([pick(d[0]),pick(d[1]),d[2],d[3],design.hit(du,dv,kind,crit),design.hit(dv,du,2,1),design.critChance(a.w,true),design.critChance(a.w,false)]);
 assert.equal(got,want,'case '+i+' k'+ka+'/'+kd+' org '+org+' kind '+kind+' dist '+distance+' hp '+hp+' alpha '+alpha+' crit '+crit);
}
console.log('fieldLab drift ok: '+cases+' duels match battle.js (stats, duel, hit with crit, counter, crit chance)');
