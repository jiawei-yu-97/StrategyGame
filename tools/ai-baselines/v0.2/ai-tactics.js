// Local, bounded tactical search. withPrediction executes real engine actions on an
// isolated copy and restores the live game, including after errors.
(function(root){
 'use strict';
 const budgets=[{width:1,depth:1,units:1,nodes:80,ms:300,k:6},{width:6,depth:3,units:3,nodes:800,ms:800,k:10},{width:10,depth:4,units:4,nodes:1800,ms:1500,k:12}];
 const clamp=x=>Math.max(-1,Math.min(1,x));
 const now=()=>typeof performance==='undefined'?Date.now():performance.now();
 function legalConstraint(u,a,m){
  const c=m?.constraints||{};
  if(c.forbidLeavingSite!=null && a.path && (c.forbidLeavingSite===true || u.p===c.forbidLeavingSite || u.home===c.forbidLeavingSite) && (a.enter??a.to)!==u.p)return false;
  if(Array.isArray(c.allowedSites)&&a.enter!=null&&!c.allowedSites.includes(a.enter))return false;
  return true;
 }
 function feature(u,a,m,level){
  const target=m?.targetSite, type=m?.type||'', defend=/HOLD|DEFEND|GUARD|RELIEVE/i.test(type), recover=/RECOVER|REST|SUPPORT/i.test(type);
  let progress=0,combat=0,position=0,supply=0,cost=0;
  if(a.path){
   if(target!=null){
    const distance=p=>m.route?.[p]??cityRoutes.get(target)?.[p]??dist(p,target);
    progress=clamp((distance(u.p)-(a.enter===target?0:distance(a.to)))/5);
    if(a.enter===target&&recover)progress=1
   }
   supply=lines[u.s]?.[a.enter??a.to]?0.2:-0.2;
   cost=a.kind?-.2:0;
   if(a.enter!=null&&!recover&&!isGate(a.enter))position=-.2;
   if(a.enter!=null&&isGate(a.enter)&&progress>0)position=.3;
  }else if(a.label||a.siege!=null){
   // Lower difficulties do not use exact hidden combat forecasts in evaluation.
   if(level===2)combat=clamp(((a.damage||0)-(a.counter||0))/rules.troopReference);
   else combat=.1;
   if(a.siege===target)progress=.6;
  }else if(a.kind===3){progress=recover?.6:.1}
  else if(a.kind===8){progress=recover?.3:.02}
  const w=recover?[.35,.1,.1,.3,.15]:defend?[.4,.2,.15,.2,.05]:[.35,.3,.15,.15,.05];
  const ag=m?.aggression??.5;
  if(defend&&a.label&&perimeter(target).includes(a.to))progress+=.7;
  return progress*w[0]*(.75+.5*ag)+combat*w[1]+position*w[2]+supply*w[3]+cost*w[4]*(1.5-ag);
 }
 function measure(side, missions){
  let own=0, enemy=0, supplied=0, objectives=0;
  for(const u of army){
   if(!u.hp)continue;
   const value=u.hp*Math.max(0,u.org)/Math.max(1,u.cap||100);
   if(u.s===side){own+=value;if(u.home!=null||lines[side]?.[u.p])supplied+=u.hp}
   else enemy+=value;
  }
  for(const m of missions){
   const c=towns.get(m?.targetSite);
   if(c&&c.s===side)objectives+=1;
  }
  return {own,enemy,supplied,objectives};
 }
 function delta(before,after){
  return .3*clamp(((after.own-before.own)-(after.enemy-before.enemy))/rules.troopReference)
   +.15*clamp((after.supplied-before.supplied)/rules.troopReference)
   +.35*clamp(after.objectives-before.objectives);
 }
 function choose(unit,mission,api={}){
  const actions=(Array.isArray(api.options)?api.options:(api.options||options)(unit)).filter(a=>legalConstraint(unit,a,mission));
  if(!actions.length)return null;
  const level=Math.max(0,Math.min(2,api.difficulty??1));
  return actions.map((a,i)=>({a,i,v:feature(unit,a,mission,level)})).sort((a,b)=>b.v-a.v||a.i-b.i)[0].a;
 }
 // Returns one action only. Caller executes it and re-searches against live state.
 function search(unitIds,missionFor,config={}){
  const level=Math.max(0,Math.min(2,config.difficulty??1)), b=budgets[level], start=now();
  const seed=army.find(u=>u.id===unitIds[0]);
  const seedMission=seed&&missionFor(seed.id);
  const ids=unitIds.filter(id=>{
   const u=army.find(x=>x.id===id);if(!u||!seed)return false;
   const m=missionFor(id);
   return id===seed.id||m?.targetSite===seedMission?.targetSite||dist(seed.p,u.p)<=3;
  }).slice(0,b.units), limit=Math.min(b.nodes,config.nodes??b.nodes), deadline=start+Math.min(b.ms,config.ms??b.ms);
  let nodes=0, beam=[{steps:[],score:0}], best=null, reason='complete', trace=[];
  // Exact enemy prediction would reveal hidden information at lower difficulties.
  // Those levels use the task-aware greedy evaluator without speculative transitions.
  if(level===0||typeof withPrediction!=='function'){
   let ranked=[];
   for(const id of ids){const u=army.find(x=>x.id===id);if(!u)continue;const m=missionFor(id);const a=choose(u,m,{difficulty:level});if(a)ranked.push({id,a,score:feature(u,a,m,level)})}
   ranked.sort((a,b)=>b.score-a.score||a.id-b.id);
   return {step:ranked[0]||null,nodes:0,elapsed:now()-start,reason:level===0?'information-limited greedy':'no isolated transition'};
  }
  const active=army.find(u=>ids.includes(u.id));
  if(!active)return {step:null,nodes:0,elapsed:now()-start,reason:'no unit'};
  const missions=ids.map(id=>missionFor(id)), baseline=withPrediction([],()=>measure(active.s,missions),level);
  for(let depth=0;depth<b.depth;depth++){
   const next=[];
   for(const node of beam){
    if(nodes>=limit||now()>=deadline){reason='budget';break}
    const expanded=withPrediction(node.steps,()=>{
     if(result())return [];
     const candidates=[];
     for(const id of ids){
      const u=army.find(x=>x.id===id);if(!u||!u.hp||u.used)continue;
      const m=missionFor(id);
      const ranked=options(u).filter(a=>legalConstraint(u,a,m)).map((a,i)=>({id,a,i,score:feature(u,a,m,level)})).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,b.k);
      candidates.push(...ranked);
     }
     return candidates;
    },level);
    if(!expanded)continue;
    for(const candidate of expanded){
     if(nodes>=limit||now()>=deadline){reason='budget';break}
     nodes++;
     const steps=[...node.steps,{id:candidate.id,a:candidate.a}];
     const state=withPrediction(steps,()=>measure(active.s,missions),level);if(!state)continue;
     const child={steps,score:node.score+candidate.score+delta(baseline,state)-(node.delta||0),delta:delta(baseline,state)};next.push(child);
     if(trace.length<32)trace.push({id:candidate.id,kind:candidate.a.kind,to:candidate.a.to,score:child.score,stateDelta:child.delta});
     if(!best||child.score>best.score)best=child;
    }
   }
   if(!next.length||reason==='budget')break;
   beam=next.sort((a,b)=>b.score-a.score).slice(0,b.width);
  }
  if(!best){
   const fallback=search(ids,missionFor,{...config,difficulty:0});
   return {...fallback,nodes,elapsed:now()-start,reason:'budget or no valid branch'};
  }
  return {step:best.steps[0],nodes,elapsed:now()-start,reason,score:best.score,trace};
 }
 root.AITactics={choose,search,budgets};
})(globalThis);
