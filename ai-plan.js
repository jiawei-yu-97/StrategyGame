'use strict';
const AIPlan=(()=>{
 const CONFIG={version:'0.4',aggression:[.25,.5,.75],
  strategy:[5,4,3],campaign:[3,2,1],nodes:[1500,8000,16000],radius:6,lowOrg:35};
 let current;
 function init(difficulty=1,aggression=1){
  current={difficulty,aggression,sides:[{},{}],version:CONFIG.version};
 }
 const trace=(st,e)=>{
  if(st.preview||current.logging===false)return;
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
   const net=r?r.remaining-c.grain:0;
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
    targets.push({p:g.p,value:g.requires!=null?1.45:1,why:g.type==='clear'?'清剿敌军':g.type==='defend'?'守至战役期限':'攻取敌方据点'})
   }
  }
  if(!targets.length){
   const c=[...towns.values()].find(c=>c.s!==s)??towns.values().next().value;
   targets.push({p:c.p,value:1,why:'清剿残军'})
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
 function assess(s,v,units,route){
  const travel=u=>{
   const path=route(u,v.p);
   const n=u.home==null?path[u.p]:Math.min(...exits.get(u.home).map(p=>path[p]??999));
   return Math.ceil((n??distance(v.p,u.p))/rules.move[u.k])
  };
  const horizon=v.p===sources[s]?CONFIG.strategy[0]+CONFIG.campaign[0]:CONFIG.strategy[0];
  const approaching=living(1-s).filter(u=>distance(v.p,u.p)<=horizon*rules.move[u.k]).map(u=>({
   id:u.id,eta:Math.min(travel(u),Math.ceil(distance(v.p,u.p)*1.5/rules.move[u.k])),power:force(u,s)
  }));
  const enemyETA=Math.min(99,...approaching.map(x=>x.eta));
  const reliefETA=Math.min(99,...units.filter(u=>(u.home==null||exits.get(u.home).length)&&u.home!==v.p&&distance(v.p,u.p)<=rules.move[u.k]*CONFIG.strategy[0]).map(travel));
  const imminent=approaching.filter(x=>x.eta<=2).reduce((n,x)=>n+x.power,0);
  const key=v.p===sources[s]||victoryObjectives().some(g=>g.p===v.p||g.requires===v.p);
  const typical=units.reduce((n,u)=>n+u.max,0)/Math.max(1,units.length);
  const floor=key?Math.ceil(typical*(v.p===sources[s]?.7:.6)):0;
  const minimum=Math.max(floor,Math.ceil(imminent*.2*Math.min(3,Math.max(1,reliefETA-enemyETA+1))));
  return {approaching,enemyETA,reliefETA,minimum,imminent,key}
 }
 // Cache reverse routes for the duration of a single allocation only.
 function travelTable(){
  const routes=new Map();
  const route=(u,p)=>{
   const key=[u.s,u.k,p].join('/');
   if(!routes.has(key))routes.set(key,marchDistances(u,p));
   return routes.get(key)
  };
  const travel=(u,p)=>{
   if(u.home===p)return 0;
   const cost=route(u,p);
   const start=u.home==null?cost[u.p]:Math.min(...exits.get(u.home).map(i=>cost[i]??Infinity));
   return Number.isFinite(start)?Math.max(1,Math.ceil((start+1)/rules.move[u.k])):Infinity
  };
  travel.route=route;
  return travel
 }
 function deploy(s,missions,sites){
  const map=AITactics.influence(s,current.difficulty),taken=new Set();
  for(const m of missions){
   const goal=m.targetSite,v=sites.find(x=>x.p===goal);
   m.defend=v.s===s;m.urgent=goals(s).some(g=>g.p===goal&&g.urgent);
   if(!m.defend||['withdraw','hold','breakout'].includes(m.scheme)||m.constraints.forbidLeavingSite||['GARRISON','RECOVER'].includes(m.type))continue;
   const enemies=living(1-s).sort((a,b)=>distance(goal,a.p)-distance(goal,b.p));
   if(!enemies.length)continue;
   const approach=distances([enemies[0].p]);
   const screen=m.constraints.screen;
   const zone=cells.filter(i=>(screen!=null?dist(i,screen)<=3:distance(goal,i)<=4)&&pass(i)&&approach[i]!=null&&at(i)?.s!==1-s);
   const group=m.assignedUnitIds.map(id=>army[id]).sort((a,b)=>a.k-b.k);
   const plans=[['前沿阻击',3],['城下防御',1],['侧翼反击',2]].map(([name,ring])=>{
    let score=0;const slots={},used=new Set(taken);
    const values=new Map();
    for(const u of group){
     const row=new Map();values.set(u.id,row);
     let best=-Infinity,slot;
     for(const i of zone){
      if(taken.has(i)||at(i)&&at(i)!==u)continue;
      const flank=ring===2&&unitKind(u,i)===1;
      const value=-Math.abs((screen!=null?dist(i,screen)+1:distance(goal,i))-Math.max(1,ring-Number(unitKind(u,i)===2)))*1.2
       -approach[i]*.65-dist(i,u.p)*.16+CombatFormula.modifier(rules,terrainDefense(rules.terrain[land[i]],unitKind(u,i)),unitIntelligence(u)).value+Math.min(2,map.traffic[i])*(flank?-.3:1)
       +Math.min(map.support[i],4)*.12-map.focus[i]*(unitKind(u,i)===2?.52:.18)+(lines[s][i]?.4:0)
       +(flank&&map.movement[i]>.2?.9:0)+(v.besieged&&ring===1?1.5:0);
      row.set(i,value);if(!used.has(i)&&value>best){best=value;slot=i}
     }
     if(slot!=null){used.add(slot);slots[u.id]=slot;score+=best}else score-=50
    }
    for(const x of group)for(const y of group){
     if(x.id>=y.id)continue;
     const i=slots[x.id],j=slots[y.id],a=values.get(x.id),b=values.get(y.id);
     const gain=a.get(j)+b.get(i)-a.get(i)-b.get(j);
     if(gain>0){slots[x.id]=j;slots[y.id]=i;score+=gain}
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
  const eta=travelTable(),previous=new Map(),changes=[];
  for(const v of home)Object.assign(v,assess(s,v,units,eta.route));
  for(const m of st.missions||[])for(const id of m.assignedUnitIds)previous.set(id,m);
  const candidates=goals(s).map(g=>{
   const v=sites.find(v=>v.p===g.p),defend=v.s===s;
   const cost=Math.min(999,...units.map(u=>distance(g.p,u.p)));
   const risk=(defend?v.pressure:v.garrison+v.pressure)/(1+units.reduce((n,u)=>n+strength(u),0));
   const continuity=st.objective?.p===g.p&&!g.urgent?.22:0;
   return {...g,defend,cost,risk,continuity,score:continuity+g.value+(defend?0:a*.55)-cost*.021-risk*(1.5-a)}
  }).sort((x,y)=>Number(!!y.urgent)-Number(!!x.urgent)||y.score-x.score);
  const strategic=urgent||!st.objective||round-st.strategicRound>=CONFIG.strategy[d];
  if(strategic){st.objective=candidates[0];st.strategicRound=round}
  else st.objective=candidates.find(g=>g.p===st.objective.p)??candidates[0];
  if(!strategic&&round-st.planRound<CONFIG.campaign[d]&&!home.some(v=>v.enemyETA<=2))return;
  st.revision=(st.revision||0)+1;
  let goal=st.objective;
  const defense=[],missions=[],assigned=new Set();
  const decisive=candidates.find(g=>g.urgent);
  const add=(type,p,group,priority,need=0,constraints={})=>{
   group=group.filter(u=>!assigned.has(u.id));
   if(!group.length)return;
   group.forEach(u=>assigned.add(u.id));
   const power=group.reduce((n,u)=>n+strength(u),0);
   const site=sites.find(v=>v.p===p),defending=site.s===s;
   const scheme=constraints.scheme??({GARRISON:'relieve',RECOVER:'rotate',RESERVE:'control',
    DEFEND_REGION:site.pressure?'intercept':'consolidate',CAPTURE_SITE:site.besieged?'siege':constraints.then!=null?'breach':a<.5?'flank':'breach'}[type]||'intercept');
   const ids=group.map(u=>u.id).sort((x,y)=>x-y);
   const planId=[s,p,type,ids[0]].join('-');
   const since=Object.fromEntries(ids.map(id=>{
    const old=previous.get(id);
    return [id,old?.targetSite===p?old.since?.[id]??round:round]
   }));
   const arrivals=group.map(u=>({id:u.id,from:u.p,eta:eta(u,p),power:strength(u)}));
   const reason=constraints.reason??(decisive?'胜负期限迫近':defending?'保护据点与接近路线':constraints.then!=null?'先打通进军通道':'向胜利目标推进');
   for(const id of ids){
    const old=previous.get(id);
    if(old&&(old.targetSite!==p||old.scheme!==scheme))changes.push({id,from:old.targetSite,to:p,old:old.scheme,scheme,reason});
   }
   missions.push({planId,since,revision:st.revision,type,targetSite:p,priority,scheme,power,reason,
    eta:Math.min(...arrivals.map(x=>x.eta)),arrivals,deadline:constraints.deadline,rally:constraints.rally,
    alternatives:constraints.alternatives,requiredPower:need,shortfall:Math.max(0,need-power),assignedUnitIds:ids,constraints,
    aggression:a,status:'active'})
  };
  const available=v=>units.filter(u=>!assigned.has(u.id)&&u.home!==v.p&&generals[u.id]&&Number.isFinite(eta(u,v.p)))
   .sort((x,y)=>cost(x,v)-cost(y,v)||strength(y)-strength(x));
  function cost(u,v){
   const old=previous.get(u.id),t=eta(u,v.p);
   if(st.callups?.some(o=>o.unitId===u.id&&o.target===v.p))return -10;
   if(!old||old.status!=='active'||!Number.isFinite(eta(u,old.targetSite))||v.enemyETA<=1||decisive)return t;
   if(old.targetSite===v.p)return t-1;
   const prior=home.find(x=>x.p===old.targetSite);
   return t+1+Number(prior?.enemyETA<=3)+Math.min(2,distance(v.p,old.targetSite)/10)
  }
  // Keep a local screen, then allocate each reinforcement once, by deadline.
  home.sort((x,y)=>x.enemyETA-y.enemyETA||y.minimum-x.minimum);
  const locked=new Set();
  for(const v of home){
   const g=stationed(towns.get(v.p)).filter(u=>generals[u.id]).sort((x,y)=>strength(y)-strength(x));
   v.need=decisive&&v.enemyETA>1?0:v.minimum;
   v.left=v.garrison;v.guards=[];
   for(const u of g){
    if(v.left-strength(u)>=v.need&&!st.callups?.some(o=>o.unitId===u.id&&o.target===v.p)){v.left-=strength(u);continue}
    locked.add(u.id);v.guards.push(u.id)
   }
   v.lastChance=victoryObjectives().some(g=>g.p===v.p&&(
    g.side!==s&&g.type==='capture'||g.type==='hold'&&(g.side===s||g.required-g.progress<=v.reliefETA+1)));
   v.screenPower=units.filter(u=>u.home==null&&distance(v.p,u.p)<=3).reduce((n,u)=>n+strength(u),0);
   v.holdObjective=victoryObjectives().some(g=>g.p===v.p&&g.type==='hold');
   v.survival=Math.min(12,Math.max(1,Math.floor(v.garrison/Math.max(1,v.imminent*.22))));
   v.deadline=round+Math.min(12,v.enemyETA+v.survival);
  }
  // Honor the current march while it remains feasible. An immediate crisis overrides it.
  const commitment=u=>{
   const m=previous.get(u.id);
   if(!m||m.status!=='active'||!['GARRISON','REINFORCE','RELIEVE_SIEGE','RESERVE','WITHDRAW','RECOVER'].includes(m.type))return;
   const dest=home.find(x=>x.p===m.targetSite);
   if(!dest||u.home===dest.p||!Number.isFinite(eta(u,dest.p)))return;
   if(m.type==='RECOVER'&&(u.org>=70&&!u.hungry||dest.besieged))return;
   if(m.type==='RELIEVE_SIEGE'&&!dest.besieged)return;
   if(m.type==='GARRISON'&&dest.left>=dest.need)return;
   if(m.type!=='RECOVER'&&round-(m.since?.[u.id]??round)>=3)return;
   if(u.hungry&&m.type!=='RECOVER')return;
   if(m.deadline!=null&&round+eta(u,dest.p)>m.deadline)return;
   return m
  };
  for(const v of home){
   const local=v.guards.map(id=>army[id]),critical=v.besieged||v.enemyETA<=3;
   const gap=Math.max(0,v.need-v.left);
   const demand=Math.max(gap,v.besieged?1:0,critical?Math.max(v.pressure,v.imminent*1.15)-v.left:0);
   const relief=[];let promised=0;
   if((!decisive||v.p===decisive.p)&&(critical||v.key&&gap>0)){
    for(const u of available(v)){
     if(u.hungry&&v.enemyETA>1||u.org<CONFIG.lowOrg&&v.enemyETA>1)continue;
     const existing=previous.get(u.id);
     if(existing?.targetSite!==v.p&&existing?.status==='active'&&existing.targetSite===goal.p&&
        !v.lastChance&&!v.holdObjective&&v.p!==sources[s]&&v.enemyETA>0&&eta(u,goal.p)<=eta(u,v.p))continue;
     if(locked.has(u.id)||st.callups?.some(o=>o.unitId===u.id&&o.target!==v.p)||promised>=demand)continue;
     const t=eta(u,v.p),old=previous.get(u.id);
     if(v.enemyETA>1&&old?.targetSite!==v.p&&commitment(u))continue;
     if(t>Math.min(6,v.deadline-round)||u.hungry&&t>1)continue;
     if(!critical&&gap<strength(u)*.25&&v.enemyETA>t+1)continue;
     if(!critical&&old?.status==='active'&&old.targetSite!==v.p&&v.enemyETA>t+2&&Number.isFinite(eta(u,old.targetSite)))continue;
     relief.push({id:u.id,eta:t,power:strength(u),from:u.p,onScreen:u.home==null&&distance(v.p,u.p)<=3});promised+=strength(u)
    }
   }
   const refuge=local.length?home.filter(x=>x!==v&&!x.besieged&&!x.shortage&&x.enemyETA>2&&local.every(u=>Number.isFinite(eta(u,x.p))))
    .sort((x,y)=>eta(local[0],x.p)-eta(local[0],y.p))[0]?.p:null;
   const alternatives=AITactics.project(v,local,relief,refuge);
   const chosen=critical?alternatives[0].scheme:'hold';
   const abandon=chosen==='withdraw'&&refuge!=null&&!v.lastChance;
   const rally=exits.get(v.p).filter(i=>pass(i)&&at(i)?.s!==1-s).sort((i,j)=>Number(lines[s][j])-Number(lines[s][i])||near[j].length-near[i].length)[0];
   const orders={deadline:v.deadline,alternatives,rally};
   defense.push({site:v.p,need:v.need,left:v.left,alternatives,chosen,refuge,relief:abandon?[]:relief,deadline:v.deadline,demand});
   if(abandon){
    if(goal.p===v.p){
     goal=st.objective=candidates.find(g=>g.p!==v.p&&!g.defend)??{p:refuge,defend:true,why:'保留战力，整军反攻',value:1};
    }
    add('WITHDRAW',refuge,local,4,0,{...orders,rally:undefined,scheme:'withdraw',reason:'增援难以及时抵达，转守后方'})
   }else{
    const sortie=chosen==='breakout'||chosen==='relieve'&&v.besieged&&local.length>1&&v.shortage>0;
    if(sortie&&local.length>1&&!v.shortage){
     add('HOLD_SITE',v.p,local.slice(0,1),5,v.need,{...orders,scheme:'hold',reason:'保留城防支点',forbidLeavingSite:true})
    }
    add(sortie?'SORTIE':'HOLD_SITE',v.p,local,5,v.need,{...orders,scheme:chosen,reason:sortie?'出击打开通道':critical?'保存城防战力':'维持最低守备',forbidLeavingSite:!sortie});
    const incoming=relief.map(r=>army[r.id]);
    const guards=[];
    let filled=0;
    for(const u of incoming)if(filled<gap&&(!v.besieged||v.holdObjective&&!v.shortage)){guards.push(u);filled+=strength(u)}
    add('GARRISON',v.p,guards,4,gap,{...orders,scheme:'relieve',reason:'补足限期内的守备缺口'});
    add(v.besieged?'RELIEVE_SIEGE':'REINFORCE',v.p,incoming,3,demand,{...orders,scheme:v.besieged?'relieve':'intercept',reason:v.besieged?'内外协同解围':'控制敌军进路'})
   }
  }
  if(!decisive)for(const u of units){
   if(assigned.has(u.id))continue;
   const m=commitment(u);
   if(m&&!defense.some(x=>x.site===m.targetSite&&x.chosen==='withdraw'))
    add(m.type,m.targetSite,[u],m.priority,m.requiredPower,{scheme:m.scheme,screen:m.constraints.screen,
     deadline:m.deadline,rally:m.rally,reason:'原路线仍可达，继续执行'})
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
    const group=available(base).filter(u=>!commitment(u)&&distance(base.p,u.p)<=route[threat.p]&&dist(u.p,screen)<distance(goal.p,u.p))
     .sort((x,y)=>dist(x.p,screen)-dist(y.p,screen));
    let power=0;const guards=[],need=base.approaching.reduce((n,x)=>n+x.power,0)*.85;
    for(const u of group){if(power>=need)break;guards.push(u);power+=strength(u)}
    add('RESERVE',base.p,guards,2,need,{screen,reliefETA,delay})
   }
  }
  for(const u of units)if(!assigned.has(u.id)&&u.home!=null&&!exits.get(u.home).length)
   add('RESERVE',u.home,[u],0,0,{forbidLeavingSite:true,reason:'无出口，无法驰援'});
  if(!decisive)for(const u of units)if(!assigned.has(u.id)&&(u.org<CONFIG.lowOrg||u.hungry&&u.org<60)&&!(goal.defend&&distance(goal.p,u.p)<=3&&!u.hungry)){
   const refuge=home.filter(v=>!v.besieged&&!v.shortage&&!isGate(v.p)&&Number.isFinite(eta(u,v.p))).sort((x,y)=>distance(x.p,u.p)-distance(y.p,u.p))[0];
   if(refuge)add('RECOVER',refuge.p,[u],2,0,{forbidLeavingSite:u.home===refuge.p})
  }
  const route=theater(s,goal.p,sites);
  for(const u of units)if(!assigned.has(u.id)){
   const leg=route(u);
   if(leg.cost==null&&u.p!==goal.p){
    const fallback=home.slice().sort((x,y)=>distance(x.p,u.p)-distance(y.p,u.p))[0];
    if(fallback)add('RESERVE',fallback.p,[u],2,0,{forbidLeavingSite:u.home!=null,reason:'目标不可达'})
   }else if(leg.target!==goal.p)add('CAPTURE_SITE',leg.target,[u],1,sites.find(v=>v.p===leg.target).garrison,{then:goal.p})
  }
  add(goal.defend?'DEFEND_REGION':'CAPTURE_SITE',goal.p,units,decisive?6:1);
  deploy(s,missions,sites);
  st.candidates=candidates;st.defense=defense;st.changes=changes;st.missions=missions;st.planRound=round;st.signature=signature(s);
  st.corps=[...new Set(missions.map(m=>m.targetSite))].map(p=>{
   const tasks=missions.filter(m=>m.targetSite===p),unitIds=tasks.flatMap(m=>m.assignedUnitIds);
   const leader=unitIds.map(id=>army[id]).filter(u=>generals[u.id]).sort((u,v)=>v.t-u.t)[0];
   return {id:s+'-'+p,commanderId:leader?.id,unitIds,siteIds:[p],priority:Math.max(...tasks.map(m=>m.priority)),plans:tasks.map(m=>m.planId)}
  });
  trace(st,{event:'plan',revision:st.revision,changes,urgent,strategic,candidates,objective:goal,sites,defense,corps:st.corps,missions})
 }
 function preview(s){
  const {trace,pending,...prior}=current.sides[s];
  const st={...structuredClone(prior),preview:true};
  replan(s,st,analyze(s),true);
  return st
 }
 function begin(s){
  const st=current.sides[s];
  st.nodes=0;st.ms=0;st.actions=0;
  const events=AIEconomy.manage(s,analyze(s));
  const sites=analyze(s),units=army.filter(u=>u.hp&&u.s===s);
  const travel=travelTable();
  for(const v of sites)if(v.s===s)Object.assign(v,assess(s,v,units,travel.route));
  for(const v of sites)if(v.s===s){
   v.committed=units.filter(u=>u.home!==v.p&&!u.hungry&&st.missions?.find(m=>m.assignedUnitIds.includes(u.id))?.targetSite===v.p&&travel(u,v.p)<=Math.max(1,v.enemyETA))
    .reduce((sum,u)=>sum+strength(u),0)
  }
  const orders=AIEconomy.mobilize(s,sites,travel);
  st.callups=orders;
  if(orders.length){events.push(...orders);st.signature=null;refresh()}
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
  if(!roots.length){
   trace(st,{event:'idle',revision:st.revision,reason:st.actions?'本轮可执行命令已完成':'留守或无合法行动',missions:st.missions.map(m=>m.planId)});
   return null
  }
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
 return {init,preview,begin,next,after,CONFIG,missionFor,get state(){return current},set state(v){current=v}}
})();
