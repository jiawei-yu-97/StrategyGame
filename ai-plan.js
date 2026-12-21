'use strict';
const AIPlan=(()=>{
 const CONFIG={version:'0.3',aggression:[.25,.5,.75],
  strategy:[5,4,3],campaign:[3,2,1],nodes:[1500,8000,16000],radius:6,lowOrg:35};
 let current;
 function init(difficulty=1,aggression=1){
  current={difficulty,aggression,sides:[{},{}],version:CONFIG.version};
 }
 const trace=(st,e)=>{
  if(current.logging===false)return;
  st.trace??=[];
  const entry={round,scenario:scenarioId||'hanzhong',side,version:CONFIG.version,difficulty:current.difficulty,...e};
  if(globalThis.BattleLog)globalThis.BattleLog.trace(entry);else st.trace.push(structuredClone(entry))
 };
 const missionFor=(st,id)=>st.missions.find(m=>m.assignedUnitIds.includes(id));
 const distance=(p,i)=>p===i?0:cities.has(i)?1+Math.min(...exits.get(i).map(j=>cityRoutes.get(p)?.[j]??999)):cityRoutes.get(p)?.[i]??999;
 const force=(u,s)=>u.s===s?strength(u):current.difficulty===0?Math.round(u.hp/1000)*1000:
  current.difficulty===1?strength(u):strength(u)*(1+level(u.xp)*.04+effective(u,'t')/500);
 function analyze(s){
  const food=Grain.forecast(s),enemy=living(1-s);
  return [...towns.values()].map(c=>{
   const p=c.p,r=food.cities.get(p),visible=c.s===s||current.difficulty>0;
   const garrison=visible?stationed(c).reduce((n,u)=>n+force(u,s),c.res*c.reserveOrg/100):Math.round(cityStrength(c)/3000)*3000;
   const pressure=enemy.reduce((n,u)=>n+(distance(p,u.p)<=CONFIG.radius?force(u,s):0),0);
   const net=r?r.production-r.local-r.field:0;
   return {p,s:c.s,garrison,pressure,besieged:Grain.besieged(c),net,
    reserve:visible?c.res:undefined,grain:r?c.grain:undefined,turns:net<0?c.grain/-net:null,
    shortage:r?Math.max(0,r.local-r.localSupplied):0}
  })
 }
 function goals(s){
  const targets=[];
  for(const g of victoryObjectives()){
   const defending=g.side!==s;
   if(g.type==='hold'){
    const taken=towns.get(g.p).s===g.side,remaining=g.required-g.progress;
    const deadline=g.limit!=null&&g.limit-round<=g.required;
    const value=defending?(taken?3+3*g.progress:deadline?2:1.5):1.8;
    targets.push({p:g.p,value,why:'连续占领 '+g.progress+'/'+g.required,urgent:defending&&taken&&remaining<=1})
   }else if(!defending){
    targets.push({p:g.p,value:g.requires!=null?1.45:1,why:g.type==='clear'?'清除守军':'攻取敌方据点'})
   }
  }
  return targets
 }
 function signature(s){
  return [JSON.stringify(victoryObjectives()),...[...towns.values()].map(c=>c.s+':'+Number(c.s===s&&Grain.besieged(c))),
   ...army.filter(u=>u.s===s).map(u=>!u.hp?'x':u.hungry?'h':'o')].join(',')
 }
 // Work backwards from the objective. Hostile gates become prerequisite captures.
 function theater(s,target,sites){
  const cost=[],firstGate=[],queue=[...exits.get(target)],occupied=new Set(living(s).map(u=>u.p));
  const resistance=new Map(sites.map(v=>[v.p,v.garrison]));
  for(const p of queue)cost[p]=0;
  for(const p of queue){
   const hostile=isGate(p)&&towns.get(p)?.s!==s;
   const toll=(rules.terrain[land[p]]?.[0][0]||1)+(hostile?3+(resistance.get(p)||0)/3000:0)
    +(area[p].owner===1-s?2:0)+(lines[s][p]?0:.5)+(occupied.has(p)?.25:0);
   for(const q of [...(exits.get(p)||near[p]),...(adjacentGates.get(p)||[])]){
    if(cost[q]<=cost[p]+toll)continue;
    cost[q]=cost[p]+toll;firstGate[q]=hostile?p:firstGate[p];queue.push(q)
   }
  }
  return u=>{
   const origin=u.home==null?u.p:exits.get(u.home).slice().sort((x,y)=>(cost[x]??Infinity)-(cost[y]??Infinity))[0];
   return {target:firstGate[origin]??target,cost:cost[origin]}
  }
 }
 // Estimate the time available for relief from actual marching costs.
 function assess(s,v,units){
  const travel=u=>{
   const path=marchDistances(u,v.p);
   const n=u.home==null?path[u.p]:Math.min(...exits.get(u.home).map(p=>path[p]??999));
   return Math.ceil((n??distance(v.p,u.p))/rules.move[u.k])
  };
  const horizon=v.p===sources[s]?CONFIG.strategy[0]+CONFIG.campaign[0]:CONFIG.strategy[0];
  const approaching=living(1-s).filter(u=>distance(v.p,u.p)<=horizon*rules.move[u.k]).map(u=>({
   id:u.id,eta:Math.min(travel(u),Math.ceil(distance(v.p,u.p)*1.5/rules.move[u.k])),power:force(u,s)
  }));
  const enemyETA=Math.min(99,...approaching.map(x=>x.eta));
  const reliefETA=Math.min(99,...units.filter(u=>u.home!==v.p&&distance(v.p,u.p)<=rules.move[u.k]*CONFIG.strategy[0]).map(travel));
  const imminent=approaching.filter(x=>x.eta<=2).reduce((n,x)=>n+x.power,0);
  const key=v.p===sources[s]||victoryObjectives().some(g=>g.p===v.p||g.requires===v.p);
  const typical=units.reduce((n,u)=>n+u.max,0)/Math.max(1,units.length);
  const floor=key?Math.ceil(typical*(v.p===sources[s]?.7:.6)):0;
  const minimum=Math.max(floor,Math.ceil(imminent*.2*Math.min(3,Math.max(1,reliefETA-enemyETA+1))));
  return {approaching,enemyETA,reliefETA,minimum,imminent,key}
 }
 function deploy(s,missions,sites){
  const map=AITactics.influence(s,current.difficulty),taken=new Set();
  for(const m of missions){
   const goal=m.targetSite,v=sites.find(x=>x.p===goal);
   m.defend=v.s===s;m.urgent=goals(s).some(g=>g.p===goal&&g.urgent);
   if(!m.defend||m.constraints.forbidLeavingSite||['GARRISON','RECOVER'].includes(m.type))continue;
   const enemies=living(1-s).sort((a,b)=>distance(goal,a.p)-distance(goal,b.p));
   if(!enemies.length)continue;
   const approach=distances([enemies[0].p]);
   const screen=m.constraints.screen;
   const zone=cells.filter(i=>(screen!=null?dist(i,screen)<=3:distance(goal,i)<=4)&&pass(i)&&approach[i]!=null&&at(i)?.s!==1-s);
   const group=m.assignedUnitIds.map(id=>army[id]).sort((a,b)=>a.k-b.k);
   const plans=[['前沿阻击',3],['城下防御',1],['侧翼反击',2]].map(([name,ring])=>{
    let score=0;const slots={},used=new Set(taken);
    for(const u of group){
     let best=-Infinity,slot;
     for(const i of zone){
      if(used.has(i)||at(i)&&at(i)!==u)continue;
      const flank=ring===2&&u.k===1;
      const value=-Math.abs((screen!=null?dist(i,screen)+1:distance(goal,i))-Math.max(1,ring-Number(u.k===2)))*1.2
       -approach[i]*.65-dist(i,u.p)*.16+rules.terrain[land[i]][1]+Math.min(2,map.traffic[i])*(flank?-.3:1)
       +Math.min(map.support[i],4)*.12-map.focus[i]*(u.k===2?.52:.18)+(lines[s][i]?.4:0)
       +(flank&&map.movement[i]>.2?.9:0)+(v.besieged&&ring===1?1.5:0);
      if(value>best){best=value;slot=i}
     }
     if(slot!=null){used.add(slot);slots[u.id]=slot;score+=best}else score-=50
    }
    return {name,slots,score}
   }).sort((a,b)=>b.score-a.score);
   m.formations=plans;m.slots=plans[0].slots;m.approach=enemies[0].p;
   for(const p of Object.values(m.slots))taken.add(p)
  }
 }
 function replan(s,st,sites,urgent){
  const d=current.difficulty,a=CONFIG.aggression[current.aggression],units=army.filter(u=>u.hp&&u.s===s);
  const home=sites.filter(v=>v.s===s);
  for(const v of home)Object.assign(v,assess(s,v,units));
  const candidates=goals(s).map(g=>{
   const v=sites.find(v=>v.p===g.p),defend=v.s===s;
   const cost=Math.min(999,...units.map(u=>distance(g.p,u.p)));
   const risk=(defend?v.pressure:v.garrison+v.pressure)/(1+units.reduce((n,u)=>n+strength(u),0));
   return {...g,defend,cost,risk,score:g.value+(defend?0:a*.55)-cost*.021-risk*(1.5-a)}
  }).sort((x,y)=>Number(!!y.urgent)-Number(!!x.urgent)||y.score-x.score);
  const strategic=urgent||!st.objective||round-st.strategicRound>=CONFIG.strategy[d];
  if(strategic){st.objective=candidates[0];st.strategicRound=round}
  if(!strategic&&round-st.planRound<CONFIG.campaign[d]&&!home.some(v=>v.enemyETA<=2))return;
  st.revision=(st.revision||0)+1;
  const goal=st.objective,defense=[],missions=[],assigned=new Set();
  const decisive=candidates.find(g=>g.urgent);
  const add=(type,p,group,priority,need=0,constraints={})=>{
   group=group.filter(u=>!assigned.has(u.id));
   if(!group.length)return;
   group.forEach(u=>assigned.add(u.id));
   const power=group.reduce((n,u)=>n+strength(u),0);
   missions.push({planId:[s,round,st.revision,missions.length].join('-'),type,targetSite:p,priority,
    requiredPower:need,shortfall:Math.max(0,need-power),assignedUnitIds:group.map(u=>u.id),constraints,
    aggression:a,status:'active'})
  };
  const available=v=>units.filter(u=>!assigned.has(u.id)&&u.home!==v.p&&generals[u.id])
   .sort((x,y)=>distance(v.p,x.p)-distance(v.p,y.p)||strength(y)-strength(x));
  // Reserve all garrisons before assigning a single reinforcement across theatres.
  for(const v of home.sort((x,y)=>x.enemyETA-y.enemyETA||y.minimum-x.minimum)){
   const g=stationed(towns.get(v.p)).filter(u=>generals[u.id]).sort((x,y)=>strength(y)-strength(x));
   const need=decisive&&v.enemyETA>1?0:v.minimum;
   const alternatives=[0,Math.ceil(g.length/2),g.length].map((n,i)=>{
    const left=v.garrison-g.slice(0,n).reduce((sum,u)=>sum+strength(u),0);
    return {mode:['固守','部分出征','主力出征'][i],n,left,viable:left>=need}
   });
   let left=v.garrison,n=0;
   for(const u of g){if(left-strength(u)<need)break;left-=strength(u);n++}
   defense.push({site:v.p,need,alternatives,chosen:n===0?'固守':n===g.length?'主力出征':'部分出征',left});
   add('HOLD_SITE',v.p,g.slice(n),5,need,{forbidLeavingSite:true});
  }
  for(const v of home){
   if(decisive&&v.p!==decisive.p)continue;
   let gap=v.minimum-v.garrison;
   if(gap>0&&v.key){
    const group=[];
    for(const u of available(v)){
     if(distance(v.p,u.p)>rules.move[u.k]*CONFIG.strategy[0]&&v.enemyETA>3)break;
     group.push(u);gap-=strength(u);if(gap<=0)break
    }
    add('GARRISON',v.p,group,4,v.minimum-v.garrison)
   }
   if(v.besieged||v.enemyETA<=3){
    const need=Math.max(1,v.imminent*1.15,v.pressure,v.key?4500:0);
    let power=0;const group=[];
    for(const u of available(v)){
     if(power>=need||distance(v.p,u.p)>rules.move[u.k]*CONFIG.strategy[0])break;
     group.push(u);power+=strength(u)
    }
    add(v.besieged?'RELIEVE_SIEGE':'REINFORCE',v.p,group,3,need)
   }
  }
  // A mobile reserve can cover an approach only if it can return before the enemy.
  const base=home.find(v=>v.p===sources[s]);
  if(!decisive&&base&&goal.p!==base.p&&base.enemyETA>3&&base.enemyETA<99){
   const reliefETA=Math.ceil(distance(base.p,goal.p)*1.5/rules.move[0]);
   const delay=Math.floor(base.garrison/Math.max(1,base.approaching.reduce((n,x)=>n+x.power*.22,0)));
   if(reliefETA>base.enemyETA+delay){
    const front=base.approaching.sort((x,y)=>x.eta-y.eta)[0];
    const threat=army[front.id],route=cityRoutes.get(base.p);
    let screen=threat.p;
    for(let k=0;k<4;k++){
     const next=near[screen].find(i=>route[i]<route[screen]);if(next==null)break;screen=next
    }
    const group=available(base).filter(u=>distance(base.p,u.p)<=route[threat.p]&&dist(u.p,screen)<distance(goal.p,u.p))
     .sort((x,y)=>dist(x.p,screen)-dist(y.p,screen));
    let power=0;const guards=[],need=base.approaching.reduce((n,x)=>n+x.power,0)*.85;
    for(const u of group){if(power>=need)break;guards.push(u);power+=strength(u)}
    add('RESERVE',base.p,guards,2,need,{screen,reliefETA,delay})
   }
  }
  if(!decisive)for(const u of units)if(!assigned.has(u.id)&&(u.org<CONFIG.lowOrg||u.hungry)){
   const refuge=home.filter(v=>!v.besieged&&!v.shortage&&!isGate(v.p)).sort((x,y)=>distance(x.p,u.p)-distance(y.p,u.p))[0];
   if(refuge)add('RECOVER',refuge.p,[u],2,0,{forbidLeavingSite:u.home===refuge.p})
  }
  const route=theater(s,goal.p,sites);
  for(const u of units)if(!assigned.has(u.id)){
   const leg=route(u);
   if(leg.cost==null&&u.p!==goal.p){
    const fallback=home.slice().sort((x,y)=>distance(x.p,u.p)-distance(y.p,u.p))[0];
    if(fallback)add('RESERVE',fallback.p,[u],2,0,{forbidLeavingSite:u.home!=null,reason:'unreachable'})
   }else if(leg.target!==goal.p)add('CAPTURE_SITE',leg.target,[u],1,sites.find(v=>v.p===leg.target).garrison,{then:goal.p})
  }
  add(goal.defend?'DEFEND_REGION':'CAPTURE_SITE',goal.p,units,decisive?6:1);
  deploy(s,missions,sites);
  st.missions=missions;st.planRound=round;st.signature=signature(s);
  st.corps=[...new Set(missions.map(m=>m.targetSite))].map(p=>{
   const tasks=missions.filter(m=>m.targetSite===p),unitIds=tasks.flatMap(m=>m.assignedUnitIds);
   const leader=unitIds.map(id=>army[id]).filter(u=>generals[u.id]).sort((u,v)=>v.t-u.t)[0];
   return {id:s+'-'+p,commanderId:leader?.id,unitIds,siteIds:[p],priority:Math.max(...tasks.map(m=>m.priority)),plans:tasks.map(m=>m.planId)}
  });
  trace(st,{event:'plan',urgent,strategic,candidates,objective:goal,sites,defense,corps:st.corps,missions})
 }
 function begin(s){
  const st=current.sides[s];
  st.nodes=0;st.ms=0;st.actions=0;
  const events=AIEconomy.manage(s,analyze(s));
  trace(st,{event:'economy',events});
  replan(s,st,analyze(s),st.signature!==signature(s));
  return st
 }
 // Search the best local sequences within each corps. Revalidate the first order live.
 function next(s){
  const st=current.sides[s],d=current.difficulty,b=AITactics.budgets[d];
  if(st.signature!==signature(s))replan(s,st,analyze(s),true);
  const start=performance.now(),ctx=AITactics.context(s,d,st.missions);
  const mission=id=>missionFor(st,id);
  const roots=[],candidates=[];
  for(const corps of st.corps){
   for(const id of corps.unitIds){
    const u=army[id],m=mission(id);if(!u.hp||u.used||m.constraints.forbidLeavingSite)continue;
    const choices=AITactics.rank(u,m,ctx,d);
    if(current.logging!==false)for(const x of choices)candidates.push({id,kind:x.a.kind,to:x.a.to,enter:x.a.enter,siege:x.a.siege,score:x.score,parts:x.parts,follow:x.follow});
    for(const x of choices.slice(0,b.k))roots.push({...x,corps,value:x.score+m.priority*.04})
   }
  }
  if(!roots.length)return null;
  const limit=Math.min(b.nodes,CONFIG.nodes[d]-st.nodes),deadline=start+Math.min(110,b.ms-st.ms);
  let nodes=0,beam=roots.sort((x,y)=>y.value-x.value).slice(0,b.width).map(x=>({steps:[x],value:x.value}));
  const budget=()=>nodes<limit&&performance.now()<deadline;
  let depth=1;
  for(;depth<b.depth&&budget();depth++){
   const expanded=[];
   for(const branch of beam){
    if(!budget())break;
    const first=branch.steps[0],last=branch.steps.at(-1);
    const alternatives=withPrediction(branch.steps,()=>{
     const ids=first.corps.unitIds.filter(i=>army[i].hp&&!army[i].used&&!mission(i).constraints.forbidLeavingSite)
      .sort((i,j)=>dist(army[i].p,last.a.to)-dist(army[j].p,last.a.to)).slice(0,b.units);
     const next=[];
     for(const id of ids){
      if(!budget())break;
      const choices=AITactics.rank(army[id],mission(id),ctx,d);
      for(const x of choices.slice(0,b.k)){
       if(!budget())break;
       nodes++;
       const previous=last.id===id&&last.follow?last.parts.opportunity*AITactics.weights.opportunity:0;
       const focus=last.a.label&&x.a.label&&last.a.to===x.a.to?.15:0;
       next.push({steps:branch.steps.concat(x),value:branch.value+(.8**depth)*(x.score+focus)-previous*.8})
      }
     }
     return next
    },d);
    if(alternatives?.length)expanded.push(...alternatives);else expanded.push(branch)
   }
   if(!expanded.length||!budget())break;
   beam=expanded.sort((x,y)=>y.value-x.value).slice(0,b.width)
  }
  const chosen=beam[0],step=chosen.steps[0],u=army[step.id],a=legalAction(u,step.a);
  if(!a)throw Error('Stale corps order '+step.id);
  const elapsed=performance.now()-start;
  st.ms+=elapsed;st.nodes+=nodes;
  const decisionId=[s,round,st.actions].join('-'),planId=mission(u.id).planId;
  st.pending={decisionId,planId};
  trace(st,{event:'search',decisionId,planId,unit:u.id,group:step.corps.unitIds,
   reason:budget()?'complete':'budget',nodes,ms:elapsed,depth,candidates,score:chosen.value,
   sequence:chosen.steps.map(x=>({id:x.id,a:x.a,score:x.score})),expected:{damage:a.damage,counter:a.counter}});
  return {u,a}
 }
 function after(u,a){
  const st=current.sides[u.s],m=missionFor(st,u.id),c=towns.get(m.targetSite);
  m.status=!u.hp?'lost':m.type==='CAPTURE_SITE'&&c.s===u.s||m.type==='RELIEVE_SIEGE'&&!Grain.besieged(c)||m.type==='RECOVER'&&u.org>=70&&!u.hungry||m.type==='GARRISON'&&u.home===m.targetSite?'complete':'active';
  if(m.status!=='active')st.signature=null;
  trace(st,{event:'act',...st.pending,unit:u.id,stateVersion:++st.actions,id:u.id,kind:a.kind,to:a.to,status:m.status,hp:u.hp,org:u.org,damage:a.damage,counter:a.counter});
  delete st.pending
 }
 return {init,begin,next,after,CONFIG,missionFor,get state(){return current},set state(v){current=v}}
})();
