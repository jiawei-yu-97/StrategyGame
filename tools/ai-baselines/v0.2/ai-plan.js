'use strict';
const AIPlan=(()=>{
 const CONFIG={version:'0.2',traceLimit:160,aggression:[.25,.5,.75],
  strategy:[5,4,3],campaign:[3,2,1],nodes:[1500,8000,16000],radius:6,lowOrg:35};
 let current;
 function init(difficulty=1,aggression=1){
  current={difficulty,aggression,sides:[{},{}],version:CONFIG.version};
 }
 const trace=(st,e)=>{
  if(current.logging===false)return;
  st.trace??=[];
  st.trace.push({round,scenario:scenarioId||'hanzhong',side,version:CONFIG.version,difficulty:current.difficulty,...e});
  if(st.trace.length>CONFIG.traceLimit)st.trace.shift()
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
 // Victory descriptors use the same anchors and counters as result().
 function goals(s){
  const out=[],add=(p,value,why)=>out.push({p,value,why});
  if(invasion||s||secured)add(sources[1-s],1,'攻取敌方据点');
  if(!invasion&&!secured)add(city,s?(controls()?2.4:.88):1.8,'连续占领 '+held+'/'+rules.hold);
  if(scenario?.limit&&s&&scenario.limit-round<=rules.hold)add(city,2,'守至期限');
  if(secured&&!s)for(const c of towns.values())if(c.s===1&&cityStrength(c))add(c.p,1,'清除守军');
  return out
 }
 function signature(s){
  return [held,secured,...[...towns.values()].map(c=>c.s+':'+Number(c.s===s&&Grain.besieged(c))),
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
 function replan(s,st,sites,urgent){
  const d=current.difficulty,a=CONFIG.aggression[current.aggression],units=army.filter(u=>u.hp&&u.s===s);
  const home=sites.filter(v=>v.s===s);
  const candidates=goals(s).map(g=>{
   const v=sites.find(v=>v.p===g.p),defend=v.s===s;
   const cost=Math.min(999,...units.map(u=>distance(g.p,u.p)));
   const risk=(defend?v.pressure:v.garrison+v.pressure)/(1+units.reduce((n,u)=>n+strength(u),0));
   return {...g,defend,cost,risk,score:g.value+(defend?0:a*.55)-cost*.014-risk*(1.5-a)}
  }).sort((x,y)=>y.score-x.score);
  const strategic=urgent||!st.objective||round-st.strategicRound>=CONFIG.strategy[d];
  if(strategic){st.objective=candidates[0];st.strategicRound=round}
  if(!strategic&&round-st.planRound<CONFIG.campaign[d])return;
  const goal=st.objective,defense=[],missions=[],assigned=new Set();
  const add=(type,p,group,priority,need=0,constraints={})=>{
   group=group.filter(u=>!assigned.has(u.id));
   if(!group.length)return;
   group.forEach(u=>assigned.add(u.id));
   const power=group.reduce((n,u)=>n+strength(u),0);
   const eta=Math.max(...group.map(u=>Math.ceil(distance(p,u.p)/rules.move[u.k])));
   missions.push({planId:[s,round,missions.length].join('-'),type,targetSite:p,priority,eta,
    requiredPower:need,shortfall:Math.max(0,need-power),assignedUnitIds:group.map(u=>u.id),constraints,
    aggression:a,steps:type==='CAPTURE_SITE'?['接近','清障','攻城']:type==='RELIEVE_SIEGE'?['迎击','解除封锁']:['就位','维持']})
  };
  for(const v of home.sort((x,y)=>Number(y.besieged)-Number(x.besieged)||y.pressure-x.pressure)){
   const c=towns.get(v.p),g=stationed(c).filter(u=>canDeploy(c,u)).sort((x,y)=>strength(y)-strength(x));
   const reliefPower=living(s).filter(u=>distance(v.p,u.p)<=rules.move[u.k]).reduce((n,u)=>n+strength(u),0);
   const need=Math.max(v.p===sources[s]?1000:0,v.pressure*(v.p===goal.p?1.2:.75)-reliefPower*.35);
   const alternatives=[0,Math.ceil(g.length/2),g.length].map((n,i)=>{
    const out=g.slice(0,n).reduce((sum,u)=>sum+strength(u),0),left=v.garrison-out;
    const exposure=Math.max(0,need-left);
    const relief=v.besieged?Math.min(out,v.pressure+1000)*(v.turns!=null&&v.turns<2?3:1.6):0;
    const score=out*(.18+a*.4)+relief-exposure*(1.5-a)-Math.max(0,out*.5-(v.grain??Infinity))*.6;
    return {mode:['固守','部分出征','主力出征'][i],n,out,left,score}
   }).sort((x,y)=>y.score-x.score);
   const pick=alternatives[0];defense.push({site:v.p,need,alternatives,chosen:pick.mode});
   add('HOLD_SITE',v.p,g.slice(pick.n),4,need,{forbidLeavingSite:true});
   if(v.besieged||v.pressure>v.garrison){
    const ready=units.filter(u=>!assigned.has(u.id)&&u.org>=CONFIG.lowOrg).sort((x,y)=>distance(v.p,x.p)-distance(v.p,y.p)||strength(y)-strength(x));
    let power=0;const group=[];
    for(const u of ready){if(power>=Math.max(1,v.pressure*1.15))break;group.push(u);power+=strength(u)}
    add(v.besieged?'RELIEVE_SIEGE':'REINFORCE',v.p,group,3,v.pressure)
   }
  }
  for(const u of units)if(!assigned.has(u.id)&&(u.org<CONFIG.lowOrg||u.hungry)){
   const refuge=home.filter(v=>!v.besieged&&!v.shortage&&!isGate(v.p)).sort((x,y)=>distance(x.p,u.p)-distance(y.p,u.p))[0];
   if(refuge)add('RECOVER',refuge.p,[u],2,0,{forbidLeavingSite:u.home===refuge.p})
  }
  const route=theater(s,goal.p,sites);
  for(const u of units)if(!assigned.has(u.id)){
   const leg=route(u);
   if(leg.cost==null&&u.p!==goal.p){
    const fallback=home.slice().sort((x,y)=>distance(x.p,u.p)-distance(y.p,u.p))[0];
    if(fallback)add('RESERVE',fallback.p,[u],2,0,{forbidLeavingSite:u.home!=null,reason:'unreachable'})
   }else if(leg.target!==goal.p){
    const gate=sites.find(v=>v.p===leg.target);
    add('CAPTURE_SITE',gate.p,[u],1,gate.garrison,{then:goal.p})
   }
  }
  const dest=sites.find(v=>v.p===goal.p);
  add(goal.defend?'DEFEND_REGION':'CAPTURE_SITE',goal.p,units,1,goal.defend?dest.pressure:dest.garrison);
  st.missions=missions;st.planRound=round;st.signature=signature(s);
  st.corps=[true,false].map((local,i)=>{
   const tasks=missions.filter(m=>(m.priority>1)===local),unitIds=tasks.flatMap(m=>m.assignedUnitIds);
   const leader=unitIds.map(id=>army[id]).filter(u=>generals[u.id]).sort((u,v)=>v.t-u.t)[0];
   return {id:s+'-'+i,commanderId:leader?.id,unitIds,siteIds:[...new Set(tasks.map(m=>m.targetSite))],
    authority:{sortie:true},priority:local?2:1,doctrine:current.aggression,budget:unitIds.reduce((n,id)=>n+army[id].hp*2,0)}
  }).filter(c=>c.unitIds.length);
  trace(st,{event:'plan',urgent,strategic,candidates,objective:goal,sites,defense,corps:st.corps,missions})
 }
 function begin(s){
  const st=current.sides[s],sites=analyze(s);
  st.nodes=0;st.ms=0;st.actions=0;
  const events=AIEconomy.manage(s,sites);
  trace(st,{event:'economy',events});
  replan(s,st,analyze(s),st.signature!==signature(s));
  return st
 }
 function next(s){
  const st=current.sides[s],d=current.difficulty;
  if(st.signature!==signature(s))replan(s,st,analyze(s),true);
  const ready=army.filter(u=>u.s===s&&u.hp&&!u.used).map(u=>({u,m:missionFor(st,u.id)}))
   .filter(({m})=>m&&!m.constraints.forbidLeavingSite).sort((x,y)=>y.m.priority-x.m.priority);
  for(const {u,m} of ready){
   if(u.home!=null){
    if(!canDeploy(towns.get(u.home),u))continue;
    const route=marchDistances(u,m.targetSite);
    const cost=a=>(route[a.to]??distance(m.targetSite,a.to)+20)+a.kind*1.5+(lines[s][a.to]?0:3)+
     (area[a.to].owner===1-s?1.5-m.aggression:0)-Number(m.type==='RELIEVE_SIEGE'&&living(1-s).some(v=>dist(v.p,a.to)<=rules.range[u.k]))*5;
    const a=moves(sortiePreview(u)).filter(a=>a.enter==null).sort((x,y)=>cost(x)-cost(y))[0];
    if(a)return {u,a};
    continue
   }
   const ids=ready.filter(x=>x.u.home==null&&x.m===m&&dist(x.u.p,u.p)<=CONFIG.radius).map(x=>x.u.id);
   const ms=AITactics.budgets[d].ms-st.ms,nodes=CONFIG.nodes[d]-st.nodes;
   const fallback=ms<=0||nodes<=0;
   const routes=new Map();
   const local=id=>{
    const unit=army[id];
    if(!routes.has(unit.k))routes.set(unit.k,marchDistances(unit,m.targetSite));
    return {...m,route:routes.get(unit.k)}
   };
   const choice=AITactics.search(ids,local,{difficulty:fallback?0:d,nodes,ms:Math.min(ms,90)});
   st.ms+=choice.elapsed;st.nodes+=choice.nodes;
   const step=choice.step;
   if(!step)continue;
   const actor=army[step.id],a=legalAction(actor,step.a);
   if(!a)continue;
   trace(st,{event:'search',group:ids,reason:fallback?'turn budget':choice.reason,nodes:choice.nodes,ms:choice.elapsed,
    candidates:choice.trace,score:choice.score,expected:{damage:step.a.damage,counter:step.a.counter}});
   return {u:actor,a}
  }
  return null
 }
 function after(u,a){
  const st=current.sides[u.s],m=missionFor(st,u.id),c=towns.get(m.targetSite);
  m.status=!u.hp?'lost':m.type==='CAPTURE_SITE'&&c.s===u.s||m.type==='RELIEVE_SIEGE'&&!Grain.besieged(c)||m.type==='RECOVER'&&u.org>=70&&!u.hungry?'complete':'active';
  if(m.status!=='active')st.signature=null;
  trace(st,{event:'act',stateVersion:++st.actions,id:u.id,kind:a.kind,to:a.to,status:m.status,hp:u.hp,org:u.org,damage:a.damage,counter:a.counter})
 }
 return {init,begin,next,after,CONFIG,missionFor,get state(){return current},set state(v){current=v}}
})();
