'use strict';
const anchorAt=new Map([...cities].flatMap(([p,tiles])=>tiles.map(i=>[i,p])));
const cityRoutes=new Map([...cities.keys()].map(p=>{
 const distance=[],queue=perimeter(p);
 for(const i of queue)distance[i]=1;
 for(const i of queue)for(const j of near[i])if(!distance[j]){
  distance[j]=distance[i]+1;queue.push(j)
 }
 return [p,distance]
}));
const cityStrength=c=>stationed(c).reduce((n,u)=>n+u.hp,c.res);
function campaignGoal(u){
 if(invasion&&u.s===0&&scenario.fronts[generals[u.id]]){
  const east=anchor('江州');
  if(towns.get(east).s!==u.s)return east
 }
 if(cityOwner()!==u.s)return city;
 if(u.s===1)return sources[0];
 return towns.get(sources[1]).s===1?sources[1]:null
}
// 以守军兵力为权重。预备役使用步兵地形，单兵攻防按运输队基础倍率计算。
function defenders(c){
 const parts=stationed(c).map(u=>({u,hp:u.hp,...garrisonStats(u),org:u.org}));
 if(c.res){
  const reserve={hp:c.res,org:c.reserveOrg,s:c.s,p:c.p,home:c.p,k:0,xp:0,t:0,w:0,int:0,poli:0};
  const power=garrisonStats(reserve);
  parts.push({...power,atk:power.atk*rules.attack[3]/rules.attack[0],def:power.def*rules.defense[3]/rules.defense[0],hp:c.res,org:reserve.org})
 }
 const hp=cityStrength(c);
 const mean=key=>parts.reduce((v,t)=>v+t.hp*t[key],0)/Math.max(1,hp);
 return {parts,hp,org:mean('org'),atk:mean('atk'),def:mean('def'),p:mean('p')}
}
function siege(u,c,to){
 const g=defenders(c),s=stats(u),a={...s,def:s.def*terrainDefense(rules.terrain[land[u.p]],BattleWater.effectiveKind(activeMap,u.p,u.k))};
 const damage=g.hp?Math.min(g.hp,Math.max(1,Math.round(rules.damage*u.hp*a.atk/g.def))):0;
 // 反击基数和攻城兵力相同。守军人数只决定各队在加权平均中的占比。
 const counter=Math.min(u.hp,Math.round(rules.damage*u.hp*g.atk/a.def));
 // 攻城不削减守军组织度，攻方只付出普攻费用。
 const loss=0;
 const self=Math.min(u.org,rules.costs[2]);
 to??=cities.get(c.p).reduce((i,j)=>dist(u.p,j)<dist(u.p,i)?j:i);
 return {kind:2,label:g.hp?(isGate(c.p)?'攻关':'攻城'):'占领',siege:c.p,to,damage,counter,loss,self,def:g.def,org:g.org,hp:g.hp}
}
function campaignResult(end){
 if(towns.get(sources[0]).s===1)return [1,'攻占成都'];
 if(towns.get(sources[1]).s===0&&!army.some(u=>u.s===1&&u.hp)&&
    ![...towns.values()].some(c=>c.s===1&&c.res))return [0,'占领长安并全歼曹军'];
 if(end&&continuous&&cityOwner()===0&&!secured&&++held>=rules.hold){
  secured=true;return [0,'连续占领南郑三个完整轮次',true]
 }
}
function resolveSiege(u,a){
 const c=towns.get(a.siege),g=defenders(c);
 // 以人数除以单兵防御力的平方根分摊，满额后由其余守军继续承担。
 let remaining=Math.min(g.hp,a.damage);
 let active=g.parts.map((t,i)=>({i,cap:t.hp,weight:t.hp/Math.sqrt(Math.max(Number.EPSILON,t.def)),loss:0})).filter(t=>t.cap>0);
 const allocation=Array(g.parts.length).fill(0);
 while(active.length&&remaining>0){
  const weight=active.reduce((sum,t)=>sum+t.weight,0);
  const capped=active.filter(t=>remaining*t.weight/weight>=t.cap);
  if(capped.length){
   for(const t of capped){allocation[t.i]=t.cap;remaining-=t.cap}
   active=active.filter(t=>!capped.includes(t));
   continue
  }
  for(const t of active){
   const exact=remaining*t.weight/weight;
   t.loss=Math.floor(exact);t.fraction=exact-t.loss;
   allocation[t.i]=t.loss
  }
  let remainder=remaining-active.reduce((sum,t)=>sum+t.loss,0);
  active.sort((a,b)=>b.fraction-a.fraction||a.i-b.i);
  for(const t of active)if(remainder>0){allocation[t.i]++;remainder--}
  break
 }
 for(const [i,t] of g.parts.entries()){
  const casualties=allocation[i];
  if(t.u){
   t.u.hp-=casualties;t.u.xp+=a.counter===u.hp?2:1;
  }else{
   c.res-=casualties
  }
 }
 u.hp-=a.counter;u.org-=a.self;
 if(cityStrength(c)){
  u.xp++;releaseCommander(u);
  for(const {u:guard} of g.parts)if(guard)releaseCommander(guard);
  return
 }
 u.xp+=3;
 const former=c.s;
 c.s=u.s;c.pros*=.6+u.poli*.0025;c.reserveOrg=caps[u.s];
 // Resolve ownership first so the fallen city cannot receive the defenders.
 for(const name of new Set([...c.free,c.gov,c.financeOfficer,c.worksOfficer]))regroupOfficer(former,name,c.p);
 for(const {u:guard} of g.parts)if(guard)releaseCommander(guard);
 c.free=[];c.gov=actingGovernor;c.financeOfficer='';c.worksOfficer='';c.policyRound=c.buildRound=0;
 resumeRegroup(u.s);
 historyLog.unshift(tag(u)+' 攻占'+place(c.p));
 // 攻占后若部队就在城下（城的出入口格），直接进城驻守。
 if(u.hp>0&&u.home==null&&exits.get(c.p)?.includes(u.p)){
  u.previousCell=u.p;u.p=u.home=c.p;u.payCity=c.p;
  if(c.training!=null)u.train=c.training;
  receiveCargo(c,u);if(!predicting&&typeof showCargoNotice==='function')showCargoNotice(c,u)
 }
 releaseCommander(u)
}
