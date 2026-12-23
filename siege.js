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
// 以守军兵力为权重。预备役按无主将一级步兵计，保留独立组织度。
function defenders(c){
 const parts=stationed(c).map(u=>({u,hp:u.hp,...stats(u),org:u.org}));
 if(c.res){
  const reserve={hp:c.res,org:c.reserveOrg,s:c.s,p:c.p,k:0,xp:0,t:0,w:0,int:0,poli:0};
  parts.push({...stats(reserve),hp:c.res,org:reserve.org})
 }
 const hp=cityStrength(c);
 const mean=key=>parts.reduce((v,t)=>v+t.hp*t[key],0)/Math.max(1,hp);
 return {parts,hp,org:mean('org'),atk:mean('atk'),def:mean('def')*rules.terrain[land[c.p]][1],p:mean('p')}
}
function siege(u,c,to){
 const g=defenders(c),a=fieldStats(u);
 const damage=g.hp?Math.min(g.hp,Math.max(1,Math.round(rules.damage*u.hp*a.atk/g.def))):0;
 // 反击基数和攻城兵力相同。守军人数只决定各队在加权平均中的占比。
 const counter=Math.min(u.hp,Math.round(rules.damage*u.hp*g.atk/a.def));
 const loss=g.hp?Math.round((3+50*damage/g.hp)*(1.1-.002*g.p)):0;
 const self=Math.min(u.org,rules.costs[2]+(g.hp?Math.round((3+50*counter/u.hp)*(1.1-.002*a.p)):0));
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
 let hp=g.hp,remaining=a.damage;
 for(const t of g.parts){
  const casualties=Math.round(remaining*t.hp/hp);
  remaining-=casualties;hp-=t.hp;
  if(t.u){
   t.u.carriedGrain=(t.u.carriedGrain||0)*(1-casualties/t.u.hp);t.u.hp-=casualties;t.u.org=Math.max(0,t.u.org-a.loss);t.u.xp+=a.counter===u.hp?2:1;
  }else{
   c.res-=casualties;c.reserveOrg=Math.max(0,c.reserveOrg-a.loss)
  }
 }
 u.carriedGrain=(u.carriedGrain||0)*(1-a.counter/u.hp);u.hp-=a.counter;u.org-=a.self;
 if(cityStrength(c)){
  u.xp++;releaseCommander(u);
  for(const {u:guard} of g.parts)if(guard)releaseCommander(guard);
  return
 }
 u.xp+=3;
 const former=c.s;
 c.s=u.s;c.pros*=.6+u.poli*.0025;c.reserveOrg=caps[u.s];
 // Resolve ownership first so the fallen city cannot receive the defenders.
 for(const name of [...c.free,c.gov])regroupOfficer(former,name,c.p);
 for(const {u:guard} of g.parts)if(guard)releaseCommander(guard);
 c.free=[];c.gov=actingGovernor;c.policyRound=c.buildRound=0;
 resumeRegroup(u.s);
 historyLog.unshift(tag(u)+' 攻占'+place(c.p));
 // 攻占后若部队就在城下（城的出入口格），直接进城驻守。
 if(u.hp>0&&u.home==null&&exits.get(c.p)?.includes(u.p)){
  u.previousCell=u.p;u.p=u.home=c.p;
  if(c.training!=null)u.train=c.training;
  if(!isGate(c.p)){c.grain=(c.grain||0)+(u.carriedGrain||0);u.carriedGrain=0}
 }
 releaseCommander(u)
}
