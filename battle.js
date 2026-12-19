'use strict';
// 汉中试玩参数
const rules={
 hold:3,damage:.16, troopReference:5000, troopExponent:.75, march:2, fatigue:10, training:6, aura:[75,85], guards:[1000,2000,.5],
 hunger:[[10,0],[15,.01],[20,.03],[20,.05]],
 move:[4,6,4], range:[1,1,2], attack:[1,1.12,.91], defense:[1.12,1,.88],
 match:[[1,1.1,1],[.9,1,1.3],[1.1,.9,1]], costs:{2:5,4:20,5:15},
 // 移动消耗、守方防御、攻方攻击
 terrain:{
 平原:[[1,1,1],1,[1,1.14,1]],古道:[[1,1,1],1,[1,1,1]],
 林地:[[1,2,2],1.2,[1.05,.8,1]],丘陵:[[1,2,2],1.1,[1,.9,1.1]],
 山地:[[2,3,2],1.25,[1.1,.7,1.2]],渡口:[[2,2,2],.9,[1,1,1]],
 关隘:[[1,1,1],1.4,[1,1,1]],城池:[[1,1,1],1.35,[1,1,1]],营垒:[[1,1,1],1.2,[1,1,1]]}
};
const campaign=typeof location!=='undefined'&&new URLSearchParams(location.search).has('full');
const W=45,H=33,pos=(c,r)=>r*W+c,cells=Array.from({length:W*H},(_,i)=>i),
 row=i=>Math.floor(i/W),col=i=>i%W,
 // Odd columns sit half a row lower. Each lateral step covers half a row vertically.
 gridRow=i=>row(i)+(col(i)&1)/2,
 dist=(i,j)=>{
  const dx=Math.abs(col(i)-col(j));
  return dx+Math.max(0,Math.abs(gridRow(i)-gridRow(j))-dx/2)
 },
 city=pos(30,19),gate=pos(11,14),hill=pos(14,19),
 locations={[city]:'南郑',[gate]:'古阳平关',[hill]:'定军山',[pos(6,22)]:'金牛道',[pos(11,4)]:'陈仓道',[pos(28,4)]:'褒斜道',[pos(21,2)]:'秦 岭',[pos(24,29)]:'大巴山',[pos(37,16)]:'汉 水',[pos(21,14)]:'汉中盆地'};
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const sources=[pos(6,31),pos(20,1)];
locations[sources[0]]='成都';locations[sources[1]]='长安';
// Square grid: each city occupies two columns on two successive rows.
const footprint=(c,r)=>[pos(c,r),pos(c+1,r),pos(c,r+1),pos(c+1,r+1)];
const cities=new Map([[city,footprint(29,19)],[sources[0],footprint(6,31)],[sources[1],footprint(20,0)]]);
const cityCells=new Set([...cities.values()].flat());
const cityDistances=cells.map(i=>Math.min(...cities.get(city).map(p=>dist(i,p))));
const cityDistance=i=>cityDistances[i];
const trunks=[
 [seq(13,i=>pos(6,31-i)),[...seq(13,i=>pos(6,31-i)),pos(5,19),pos(4,19),pos(3,19)]],
 [[...seq(10,i=>pos(20-i,1)),...seq(11,i=>pos(11,i+2))],
  [...seq(9,i=>pos(20+i,1)),...seq(12,i=>pos(28,i+2))]]
];
const roads=new Set(trunks.flat(2)),depots=campaign?[]:trunks.flat().map(t=>t.at(-1));
depots.forEach((p,i)=>locations[p]=i<2?'刘军粮栈':'曹军粮栈');
const land=cells.map(i=>{
 const r=row(i),c=col(i),seed=(i*71+c*c*23+r*r*11)%101;
 if(cityCells.has(i))return '城池';
 if(i===gate)return '关隘';
 if(depots.includes(i))return '营垒';
 if(campaign&&((r>=23&&r<=30&&[5,7].includes(c))||(r>=2&&r<=10&&[20,21].includes(c))))return '山地';
 if(roads.has(i))return campaign?(r<11||r>22?'山地':'平原'):'古道';
 if(r===16)return [5,11,18,26,33,41].includes(c)?'渡口':'汉水';
 if(r<6||r>27||((r<10||r>23)&&seed<45))return '险峰';
 if(r<11||r>22||r===19&&c>=12&&c<=16)return '山地';
 return seed<17?'林地':seed<32?'丘陵':'平原'
});
const pass=i=>land[i]!=='城池'&&!!rules.terrain[land[i]],near=cells.map(i=>cells.filter(j=>dist(i,j)===1&&pass(j)));
const perimeter=anchor=>[...new Set(cities.get(anchor).flatMap(p=>near[p]))];
const outskirts=perimeter(city);
const exits=new Map([...cities.keys()].map(i=>[i,perimeter(i)]));
const roster=[
 ['刘备',7,14,0,8000,85,74,80,92,3],['赵云',8,13,1,5000,83,93,77,68,6],
 ['黄忠',9,15,2,5000,85,91,69,52,6],['张飞',8,18,0,6000,87,96,67,36,3],
 ['马超',6,13,1,5000,83,94,57,37,3],['魏延',9,18,0,5000,84,89,77,54,1],
 ['严颜',7,20,2,4000,74,78,66,63,3],['刘封',6,15,1,4000,70,80,54,45,1],
 ['高翔',5,19,0,4000,65,69,57,45,0],['陈式',8,21,0,4000,67,71,54,43,0],
 ['夏侯渊',13,14,1,8000,86,86,69,63,6],['张郃',11,14,0,6000,90,86,84,69,6],
 ['郭淮',13,12,2,4000,85,72,85,81,3],['徐晃',14,18,0,6000,87,87,77,60,3],
 ['曹洪',16,15,1,5000,74,81,57,60,3],['曹休',17,18,1,4000,77,77,68,61,1],
 ['杜袭',31,19,0,4000,68,52,81,86,0],['张既',26,13,2,4000,72,52,82,90,1],
 ['王平',15,20,0,5000,82,75,78,58,1],['夏侯尚',19,14,2,4000,79,75,77,71,1]
];
const generals=roster.map(a=>a[0]),colors=['#b3241d','#151820'],names=['刘备军','曹军'],types=['步','骑','弓'];
let army,area,lines,round,side,historyLog,held,secured,continuous;
const living=s=>army.filter(u=>u.hp&&u.home==null&&u.s===s),at=i=>army.find(u=>u.hp&&u.home==null&&u.p===i),
 strength=u=>u.hp*u.org/100,radius=u=>strength(u)>=8000?2:strength(u)>=3000?1:0,
 zoc=(u,i)=>living(1-u.s).reduce((n,v)=>n+(near[i].includes(v.p)?strength(v):0),0);
const difficulties=[
 {name:'初级',troops:.8,xp:-2,cap:85},
 {name:'中级',troops:1,xp:0,cap:100},
 {name:'高级',troops:1.2,xp:3,cap:115}
];
function init(player=0,difficulty=1){
 army=roster.map(([name,c,r,k,hp,t,w,int,poli,xp],id)=>{
  const s=+(id>=10),d=difficulties[s===player?1:difficulty];
  hp=Math.round(hp*d.troops);
  return {id,s,p:pos(c,r),k,hp,max:hp,t,w,int,poli,xp:Math.max(0,xp+d.xp),org:d.cap,cap:d.cap,hungry:0,used:false,moved:false}
 });
 round=1;side=held=0;secured=continuous=false;historyLog=['阳平对峙 · 夺取南郑，守住粮道'];if(campaign)startRealm(player,difficulty);refresh()
}
function refresh(){
 area=cells.map(()=>({f:[0,0],owner:-1}));
 for(const u of army)if(u.hp&&u.home==null)for(const i of cells){
  const d=dist(i,u.p);if(d<=radius(u)&&pass(i))area[i].f[u.s]+=strength(u)/2**d
 }
 for(const a of area)a.owner=a.f[0]===a.f[1]?-1:+(a.f[1]>a.f[0]);
 for(const u of army)if(u.hp&&u.home==null)area[u.p].owner=u.s;
 lines=sources.map((source,s)=>{
  if(campaign){source=capital(s);if(source==null)return []}
  // 同层全部处理完才扩展下一层，等长时保留转运次数更少的路线。
  const paths=[],stops=[],queue=[source];
  paths[source]=[source];stops[source]=0;
  for(const i of queue)for(const j of exits.get(i)??near[i]){
   if(area[j].owner===1-s)continue;
   const count=stops[i]+Number(depots.includes(j));
   if(!paths[j])queue.push(j);
   else if(paths[j].length<paths[i].length+1||stops[j]<=count)continue;
   paths[j]=[...paths[i],j];stops[j]=count
  }
  return paths
 });
 for(const u of army)if(lines[u.s][u.p])u.hungry=0;
 if(!controls()){held=0;continuous=false}
}
function cityOwner(){
 if(campaign)return towns.get(city).s;
 const totals=[0,0];
 for(const u of army)if(u.hp&&cityDistance(u.p)===1)totals[u.s]+=u.hp;
 return totals[0]===totals[1]?-1:+(totals[1]>totals[0])
}
const controls=()=>cityOwner()===0&&(campaign||outskirts.some(i=>at(i)?.s===0&&lines[0][i]));
const level=xp=>Math.floor((1+Math.sqrt(1+8*xp+1e-10))/2),
 reach=(u,key)=>u.special?.[key]===3?3:rules.aura.filter(n=>u[key]>=n).length;
function auraEffect(u,key){
 let value=u[key],source=null;
 for(const v of living(u.s)){
  const d=dist(u.p,v.p);
  if(v.id===u.id||d>reach(v,key))continue;
  const candidate=u[key]+(v[key]-u[key])*v.org/100/2**d;
  if(candidate>value){value=candidate;source=v}
 }
 return {value,source}
}
const effective=(u,key)=>auraEffect(u,key).value;
function stats(u){
 const t=effective(u,'t'),p=effective(u,'poli'),l=level(u.xp),[g,r,b]=rules.guards;
 const bonus=u.w/100*(Math.min(u.hp,g)+b*Math.min(r,Math.max(0,u.hp-g)));
 const quality=(.5+t/100+l**Math.log10(1.5))/2+bonus/Math.max(1,u.hp);
 return {t,p,l,bonus,atk:rules.attack[u.k]*quality*(.3+.007*u.org),def:rules.defense[u.k]*quality*(.6+.004*u.org)}
}
function reinforce(u,n,xp=0){
 u.xp=(u.hp*u.xp+n*xp)/(u.hp+n);u.hp+=n;u.max=Math.max(u.max,u.hp)
}
function merge(u,v){reinforce(u,v.hp,v.xp);v.hp=0;refresh()}
const recover=u=>.8+.004*effective(u,'poli');
function fieldStats(u,v){
 const st=stats(u),tile=rules.terrain[land[u.p]],match=v?rules.match[u.k][v.k]:1;
 const attackTerrain=v?rules.terrain[land[v.p]][2][u.k]:1;
 return {...st,atk:st.atk*attackTerrain*match,def:st.def*tile[1],match,attackTerrain}
}
function starvation(u){
 const [loss,rate]=rules.hunger[Math.min(u.hungry,rules.hunger.length-1)];
 return {org:Math.min(u.org,loss),hp:Math.ceil(u.hp*rate)}
}
const canCounter=(u,v)=>!(u.k===2&&v.k===2)&&dist(u.p,v.p)<=rules.range[v.k];
function effectiveTroops(n){
 if(!(n>0))return 0;
 if(rules.troopExponent===1)return n;
 return rules.troopReference*(n/rules.troopReference)**rules.troopExponent
}
function hit(u,v,kind=2){
 if(!(u.hp>0)||!(v.hp>0))return [0,0];
 const a=fieldStats(u,v),b=fieldStats(v);
 const n=Math.min(v.hp,Math.max(0,Math.round(rules.damage*effectiveTroops(u.hp)*a.atk/b.def*(kind===4?1.5:kind===5 ? .8 : 1))));
 const loss=(kind===5?12+70*n/v.hp:3+50*n/v.hp)*(1.1-.002*b.p);
 return [n,Math.min(v.org,Math.round(loss))]
}
function duel(u,v,kind){
 const [damage,loss]=hit(u,v,kind),[counter,back]=canCounter(u,v)?hit(v,u):[0,0];
 return {kind,to:v.p,damage,loss,counter,self:Math.min(u.org,back+rules.costs[kind]),label:kind===2?'普攻':tactics[u.k][kind-4]}
}
const tactics=[['奋击','震慑'],['突击','冲阵'],['强射','扰射']];
function moves(u){
 const budget=rules.move[u.k],extra=u.org>rules.fatigue?rules.march:0;
 const best=[],paths=[],queue=[u.p];best[u.p]=0;paths[u.p]=[u.p];
 for(const i of queue){
  if(i!==u.p&&strength(u)<2*zoc(u,i))continue;
  for(const j of near[i]){
   const cost=best[i]+rules.terrain[land[j]][0][u.k];
   if(cost>budget+extra||best[j]<=cost||at(j)?.s===1-u.s)continue;
   best[j]=cost;paths[j]=[...paths[i],j];queue.push(j)
  }
 }
 const routes=[...new Set(queue)].filter(i=>!at(i)).map(to=>({kind:+(best[to]>budget),to,path:paths[to]}));
 // 友城只作终点，不能借城穿越敌方控制区。
 if(campaign)for(const c of towns.values()){
  if(c.s!==u.s)continue;
  const gate=exits.get(c.p).filter(i=>best[i]+1<=budget+extra&&(i===u.p||strength(u)>=2*zoc(u,i)))
   .sort((a,b)=>best[a]-best[b])[0];
  if(gate==null)continue;
  const to=cities.get(c.p).find(i=>near[i].includes(gate));
  routes.push({kind:+(best[gate]+1>budget),to,path:[...paths[gate],to],enter:c.p})
 }
 return routes
}
function options(u){
 if(u.home!=null||!u.hp||u.used||u.s!==side)return [];
 const acts=[{kind:6,to:u.p}];
 if(!u.moved){
  acts.push(...moves(u));
  if(lines[u.s][u.p]){
   if(u.org<u.cap)acts.push({kind:3,to:u.p});
   if(u.xp<rules.training-1e-9)acts.push({kind:8,to:u.p})
  }
 }
 for(const v of living(1-u.s))if(dist(u.p,v.p)<=rules.range[u.k])
  for(const k of [2,4,5])if(u.org>rules.costs[k])acts.push(duel(u,v,k));
 if(campaign&&u.org>rules.costs[2])for(const c of towns.values()){
  if(c.s!==u.s&&cities.get(c.p).some(i=>dist(i,u.p)<=rules.range[u.k]))acts.push(siege(u,c))
 }
 return acts
}
const tag=u=>generals[u.id]+'·'+types[u.k];
function describe(u,a){
 if(a.enter!=null)return (a.kind?'急行军 −10 · ':'')+'回城 → '+place(a.enter)+' · 入城后结束行动';
 if(a.path)return (a.kind?'急行军 −10':'行军')+' → '+place(a.to)+' · 组织 '+(u.org-a.kind*rules.fatigue);
 if(a.siege!=null)return a.label+' · '+place(a.siege)+' 守军 '+a.hp+' → '+(a.hp-a.damage)+' / 我方兵−'+a.counter+' 组−'+a.self;
 if(a.label)return a.label+' → '+generals[at(a.to).id]+' 兵−'+a.damage+' 组−'+a.loss+' / 我方兵−'+a.counter+' 组−'+a.self;
 return a.kind===3?'休整 +'+Math.min(u.cap-u.org,Math.round(25*recover(u))):a.kind===8?'训练 +⅓ XP':'收兵'
}
const place=i=>locations[i]||land[i];
function act(u,a){
 historyLog.unshift(round+' · '+tag(u)+' '+describe(u,a));
 u.used=true;
 if(a.path){
  u.moved=true;u.org-=a.kind*rules.fatigue;
  if(a.enter!=null){
   u.home=u.p=a.enter;u.hungry=0
  }else{
   u.p=a.to;u.used=false;
   if(!options(u).some(b=>b.label))u.used=true
  }
 }else if(a.siege!=null)resolveSiege(u,a);
 else if(a.label){
  const v=at(a.to);
  v.hp-=a.damage;u.hp-=a.counter;v.org-=a.loss;u.org-=a.self;
  v.xp+=u.hp?1:2;u.xp+=v.hp?1:2
 }else if(a.kind===3)u.org=Math.min(u.cap,u.org+Math.round(25*recover(u)));
 else if(a.kind===8)u.xp=Math.min(rules.training,u.xp+1/3);
 refresh()
}
function begin(s){
 side=s;
 if(campaign)settle(s);
 const updates=living(s).map(u=>[u,lines[s][u.p]?Math.round(10*recover(u)):0]);
 for(const [u,gain] of updates){
  u.used=u.moved=false;
  if(gain)u.org=Math.min(u.cap,u.org+gain);
  else{
   const loss=starvation(u);
   u.hungry++;u.org-=loss.org;u.hp-=loss.hp
  }
 }
 refresh();
 if(!s)continuous=controls()
}
function result(end=false){
 if(campaign)return campaignResult(end);
 if(!living(0).length)return living(1).length?[1,cityOwner()===1?'完全胜利 · 守住南郑并全歼刘军':'战略胜利 · 全歼刘军']:[-1,'双方覆灭'];
 if(!living(1).length&&cityOwner()!==0)return [0,'战略胜利 · 全歼曹军'];
 if(cityOwner()===0&&!living(1).length)return [0,'完全胜利 · 占领南郑并全歼曹军'];
 if(end&&continuous&&controls()&&!secured&&++held>=rules.hold){
  secured=true;return [0,'战略胜利 · 南郑稳固，可继续全歼曹军',true]
 }
}
// 局部搜索，先筛选落点，再比较移动后的交锋。
function ai(u){
 const acts=options(u),foes=living(1-u.s),friends=living(u.s).filter(v=>v!==u);
 const nearest=p=>Math.min(99,...foes.map(v=>dist(p,v.p)));
 const defend=u.s&&foes.some(v=>cityDistance(v.p)<=7);
 const goal=campaign?campaignGoal(u):defend||!u.s&&(!controls()||cityDistance(u.p)===1&&!secured)?city:null;
 const value=a=>{
  if(a.siege!=null)return 5000+a.damage-a.counter+(a.damage===a.hp?15000:0);
  if(a.label){
   const v=at(a.to);
   return a.damage*(1+level(v.xp)*.04)+a.loss*20-a.counter*(.85+level(u.xp)*.06)-a.self*9+
    (a.damage===v.hp?2600:0)-(a.counter===u.hp?2400:0)+(cityDistance(v.p)===1?4000:0)
  }
  if(a.kind===3)return (u.cap-u.org)*9;
  if(a.kind===8)return 50;
  return 0
 };
 const position=p=>{
  const d=nearest(p),support=friends.filter(v=>dist(v.p,p)<=2).length;
  const pressure=zoc(u,p),road=!campaign&&trunks[1-u.s].some(t=>t.includes(p));
  const probe={...u,p},power=stats(probe);
  return -d*120-(goal===null?0:(campaign?(cityRoutes.get(goal)[p]??100):cityDistance(p))*190)+(goal!==null&&(campaign?cityRoutes.get(goal)[p]:cityDistance(p))===1?1200:0)
   +Math.min(3,support)*30+power.def*rules.terrain[land[p]][1]*120+power.atk*60
   -Math.max(0,pressure-strength(u))*.035+(road?240:0)+(lines[u.s][p]?150:0)
 };
 const base=position(u.p);
 const ranked=acts.filter(a=>!a.path).map(a=>[value(a),a]);
 const moves=acts.filter(a=>a.path&&a.enter==null).map(a=>[position(a.to)-base-a.kind*110,a]).sort((a,b)=>b[0]-a[0]);
 for(const [score,a] of moves.slice(0,10)){
  const probe={...u,p:a.to,moved:true,org:u.org-a.kind*rules.fatigue};
  ranked.push([score+Math.max(...options(probe).map(value)),a])
 }
 return ranked.sort((a,b)=>b[0]-a[0])[0][1]
}
