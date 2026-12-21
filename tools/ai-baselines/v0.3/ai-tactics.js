'use strict';
// Shared calculations. The corps owns the search frontier, reservations and orders.
const AITactics=(()=>{
 const budgets=[{width:1,depth:1,units:3,nodes:80,ms:300,k:4},{width:3,depth:2,units:4,nodes:300,ms:800,k:7},{width:5,depth:3,units:6,nodes:600,ms:1500,k:10}];
 const weights={objective:1.4,combat:1.1,position:.55,formation:.35,threat:.44,logistics:.52,mobility:.36,opportunity:.85};
 const grid=()=>new Float32Array(cells.length);
 function influence(s,d){
  const movement=grid(),attack=grid(),focus=grid(),support=grid(),traffic=grid();
  for(const v of army){
   if(!v.hp||v.home!=null&&!generals[v.id])continue;
   const friend=v.s===s,unit=sortiePreview(v);
   const stops=moves(unit).filter(a=>a.enter==null).map(a=>a.to);
   if(v.home==null)stops.push(v.p);
   const covered=new Set(),power=(friend||d===2?strength(v):d?strength(v):Math.round(v.hp/1000)*1000)/5000;
   for(const p of stops){
    if(!friend)movement[p]+=power;
    const r=friend||d?rules.range[v.k]:1;
    for(let y=Math.max(0,row(p)-r);y<=Math.min(H-1,row(p)+r);y++)
     for(let x=Math.max(0,col(p)-r);x<=Math.min(W-1,col(p)+r);x++){
      const q=pos(x,y);if(dist(q,p)<=r)covered.add(q)
     }
   }
   for(const p of covered)if(friend)support[p]+=power;else{attack[p]+=power;focus[p]++}
   if(!friend)for(const c of towns.values())if(c.s===s){
    const route=cityRoutes.get(c.p);
    let p=v.p;
    while(route[p]>0&&route[p]<=14){
     traffic[p]+=power*(7-near[p].length)/5;
     const next=near[p].filter(i=>route[i]<route[p]).sort((a,b)=>near[a].length-near[b].length)[0];
     if(next==null)break;p=next
    }
   }
  }
  return {movement,attack,focus,support,traffic,food:Grain.forecast(s)}
 }
 function attacks(u,p){
  const result=[],r=rules.range[u.k],actor={...u,p};
  for(const v of living(1-u.s))if(dist(p,v.p)<=r)
   for(const k of [2,4,5])if(actor.org>rules.costs[k])result.push(duel(actor,v,k));
  if(actor.org>rules.costs[2])for(const c of towns.values())if(c.s!==u.s){
   const tile=cities.get(c.p).slice(isGate(c.p)?0:1).find(i=>dist(i,p)<=r);
   if(tile!=null)result.push(siege(actor,c,tile))
  }
  return result
 }
 function exchange(a,d,m){
  const enemy=a.siege==null?at(a.to):null;
  const kill=a.damage>=(a.hp??enemy?.hp??Infinity);
  const net=d===0?Math.round((a.damage-a.counter)/500)*.25:(a.damage-a.counter)/1800;
  const finish=a.siege===m.targetSite&&kill;
  return .36+net+(kill?1:0)+(finish?8:0)+(a.siege===m.targetSite?(m.urgent?3:.75):0)
   +(d?(a.loss-a.self*.55)/110:0)+(enemy&&m.defend&&exits.get(m.targetSite)?.includes(enemy.p)?.65:0)
 }
 function rank(u,m,ctx,d){
  const list=u.home==null?options(u):canDeploy(towns.get(u.home),u)?moves(sortiePreview(u)):[];
  const {map,reserved}=ctx,goal=m.targetSite,slot=m.slots?.[u.id],ag=m.aggression??.5;
  const route=ctx.route(u,slot??goal),distance=p=>route[p]??cityRoutes.get(goal)?.[p]??dist(p,slot??goal);
  const ranked=[];
  for(const a of list){
   if(a.path&&m.constraints?.forbidLeavingSite||a.enter!=null&&a.enter!==goal&&!isGate(a.enter))continue;
   const p=a.path?a.to:u.p;
   let follow=null;
   const parts={objective:0,combat:0,position:0,formation:0,threat:0,logistics:0,mobility:0,opportunity:0};
   if(a.path){
    const from=u.home==null?distance(u.p):Math.min(...exits.get(u.home).map(distance))+1;
    const delta=from-(a.enter===goal?0:distance(p));
    parts.objective=Math.max(-1,Math.min(1,delta/5))*(m.urgent?2:1);
    if(a.enter!=null){
     if(a.enter===goal)parts.objective+=m.type==='GARRISON'||m.type==='RECOVER'?4:m.defend?-.8:0;
     else parts.objective+=delta>0?.4:-.5
    }else{
     if(m.type==='GARRISON')parts.objective-=.2;
     if(p===slot)parts.position+=1.15;
     if(reserved.has(p)&&reserved.get(p)!==u.id)parts.formation-=1.4;
     parts.position+=rules.terrain[land[p]][1]-1+(m.defend?Math.min(.8,map.traffic[p]):0);
     parts.formation+=Math.min(.6,map.support[p]*.09);
     parts.threat=-Math.min(1.8,map.attack[p]*.12+Math.max(0,map.focus[p]-1)*.15)*(1.4-ag)*(m.urgent?.25:1);
     const linked=lines[u.s][p]||near[p].some(i=>lines[u.s][i]);
     parts.logistics=linked?-.15*(map.food.units.get(u.id)?.shortage||0):-.65;
     for(const b of attacks({...u,org:u.org-a.kind*rules.fatigue},p)){
      const value=exchange(b,d,m);
      if(value>parts.opportunity){parts.opportunity=value;follow=b}
     }
    }
    parts.mobility=-.08-a.kind*.25-(a.to===u.previousCell&&!follow ? .65:0);
   }else if(a.label)parts.combat=exchange(a,d,m);
   else if(a.kind===3)parts.mobility=Math.min(25,u.cap-u.org)/65+(m.type==='RECOVER'?.6:0);
   else if(a.kind===8)parts.mobility=.04;
   const score=Object.keys(weights).reduce((n,key)=>n+weights[key]*parts[key],0);
   ranked.push({id:u.id,a,score,parts,follow})
  }
  return ranked.sort((a,b)=>b.score-a.score)
 }
 function context(s,d,missions){
  const routes=new Map(),reserved=new Map();
  for(const m of missions)for(const [id,p] of Object.entries(m.slots||{}))reserved.set(p,+id);
  return {map:influence(s,d),reserved,route(u,p){
   const key=u.k+'-'+p;
   if(!routes.has(key))routes.set(key,marchDistances(u,p));
   return routes.get(key)
  }}
 }
 return {budgets,weights,context,rank,influence}
})();
