'use strict';
(()=>{
 if(globalThis.AsiaTrial){
  $('saveGame').hidden=true;$('resumeGame').hidden=true;
  BattleLog.configure(()=>({scenarioId,campaign,player,round,side,held,secured,continuous,
   towns:[...towns],army,generals,caps,transfers,historyLog,ai:AIPlan.state,settled:Grain.settle.last}));
  return
 }
 const key=(new URLSearchParams(location.search).has('studio')?'studio.trial.':'')+(invasion?'strategy.shu.fort.':'strategy.ai03.')+(scenarioId||'default')+'.'+Number(campaign);
 const resume=$('resumeGame'),save=$('saveGame'),status=$('saveStatus');
 function snapshot(){
  return {version:2,economyRevision:1,achieved,legacy,scenarioId,campaign,mapRevision:isAsiaV03?activeMap.strategicGeography?.revision:undefined,player,round,side,held,secured,continuous,
   towns:[...towns],army,generals,caps,transfers,historyLog,ai:AIPlan.state,settled:Grain.settle.last}
 }
 BattleLog.configure(snapshot);
 function update(){
  try{resume.hidden=!localStorage.getItem(key)}catch{resume.hidden=true}
 }
 $('menu').addEventListener('click',()=>{
  save.disabled=busy||finished||!!deployment||side!==player;
  status.textContent='';globalThis.paintBattleLog()
 });
 // Keep large, uncompressed event streams out of the synchronous Web Storage quota.
 function archive(value){
  return new Promise((resolve,reject)=>{
   const request=indexedDB.open('strategy-campaigns',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('saves');
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>{
    const db=request.result,tx=db.transaction('saves',value?'readwrite':'readonly'),store=tx.objectStore('saves');
    const op=value?store.put(value,key):store.get(key);
    tx.oncomplete=()=>{db.close();resolve(op.result)};
    tx.onabort=()=>{db.close();reject(tx.error)}
   }
  })
 }
 save.onclick=async()=>{
  const data={...snapshot(),battleLog:BattleLog.export()};
  try{
   const encoded=JSON.stringify(data);
   try{localStorage.setItem(key,encoded)}
   catch{await archive(data);localStorage.setItem(key,'indexed')}
   status.textContent='已保存 · 第 '+data.round+' 轮';update()
  }catch{status.textContent='存储空间不足或已禁用'}
 };
 resume.onclick=async()=>{
  let data;
  try{
   const saved=localStorage.getItem(key);
   data=saved==='indexed'?await archive():JSON.parse(saved)
  }catch{resume.textContent='无法读取存档';return}
  if(data?.version!==2||data.scenarioId!==scenarioId||data.campaign!==campaign)return;
  if(isAsiaV03&&data.mapRevision!==activeMap.strategicGeography?.revision){resume.textContent='地图版本已变化，无法读取此存档';return}
  ({player,round,side,held,secured,continuous,army,caps,transfers,historyLog}=data);
  generals.splice(0,generals.length,...data.generals);
  lastEnemyPlan=null;
  if(data.ai.version!==AIPlan.CONFIG.version){
   AIPlan.init(data.ai.difficulty,data.ai.aggression);data.ai=AIPlan.state;
   for(const u of army)u.carriedGrain??=0
  }
  campaignSide=player;achieved=data.achieved||[];towns=new Map(data.towns);AIPlan.state=data.ai;Grain.settle.last=data.settled;
  // Saves before per-city policy carry one tax and draft per side (policies[s]); copy them to each city once.
  for(const c of towns.values()){
   const old=data.policies?.[c.s];c.tax??=old?.tax??domesticRules.taxNeutral;c.draft??=old?.draft??domesticRules.draftDefault;c.grainShare??=50;
   c.grainTax??=Grain.config.grainTax;
   c.civilGrain??=(c.pop||0)*Grain.config.civilian*Grain.config.civilInitialTurns;
   c.tax=Math.max(0,Math.min(domesticRules.taxMax,c.tax));
   // Existing saves use the former monetary scale. Keep fractional 贯 to one 钱.
   if(!data.economyRevision){
    const convert=value=>Math.round((value||0)/domesticRules.legacyCashDivisor*1000)/1000;
    c.cash=convert(c.cash);
    if(Array.isArray(c.budget))c.budget=c.budget.map(convert)
   }
  }
  if(!data.economyRevision)for(const u of army)if(u.carriedCash!=null)u.carriedCash=Math.round(u.carriedCash/domesticRules.legacyCashDivisor*1000)/1000;
  BattleLog.restore(data.battleLog);courtForms.clear();finished=busy=false;deployment=null;
  $('faction').selectedIndex=player;$('difficulty').selectedIndex=data.ai.difficulty;$('aggression').selectedIndex=data.ai.aggression;
  refresh();$('setup').close();focusCell=rulerPosition(player)??capital(player)??city;
  clearSelection();size(innerWidth<700?1.22:1.5);center(focusCell)
 };

 async function download(event){
  const data=BattleLog.export();if(!data)return;
  let blob=new Blob([JSON.stringify(data)],{type:'application/json'}),suffix='.json';
  if(event?.currentTarget?.id!=='traceJson' && !event?.shiftKey && typeof CompressionStream!=='undefined'){
   try{blob=await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob();suffix='.json.gz'}catch{}
  }
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download='battle-log-'+round+suffix;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 $('traceGame').onclick=download;
 $('traceJson').onclick=download;
 $('downloadBattleLog').onclick=download;
 const actionTitle=e=>{
  switch(e.type){
   case 'action':return e.description||e.action.label;
   case 'regroup':return e.name+(e.dest==null?' · 等待归队':' · 归队于'+place(e.dest));
   case 'idle':return e.reason;
   case 'enemyPlan':return e.issued?'敌军计划 · 已下达':'敌军计划 · 轮初';
   case 'turn':return '回合结算';
   case 'result':return e.reason;
   case 'plan':return '军团部署 · '+place(e.objective.p)+' · '+e.missions.length+' 项任务';
   case 'search':return '决策 · '+e.candidates.length+' 个候选 · '+Math.round(e.ms)+' ms';
   case 'economy':return '内政 · '+e.events.length+' 项调整';
   case 'ration':return '配粮 '+Math.round(e.supplied)+' / '+e.demand+' · '+e.reason;
   case 'city':return place(e.site)+' · '+e.label;
   default:return e.description||'战局更新'
  }
 };
 const filters=['logRound','logSide','logUnit'].map($);
 function options(el,values,label){
  const selected=el.value;el.replaceChildren(new Option(label,''),...values.map(([value,text])=>new Option(text,String(value))));el.value=selected
 }
 globalThis.paintBattleLog=()=>{
  const events=BattleLog.filter().filter(e=>e.type!=='act');
  for(const s of [0,1])filters[1].options[s+1].textContent=names[s];
  options(filters[0],[...new Set(events.map(e=>e.round).filter(v=>v!=null))].sort((a,b)=>a-b).map(v=>[v,'第 '+v+' 轮']),'全部轮次');
  options(filters[2],[...new Set(events.map(e=>e.unit).filter(v=>v!=null))].map(v=>[v,generals[v]||army[v]?.formerCommander||String(v)]),'全部部队');
  const [r,s,u]=filters.map(x=>x.value);
  const shown=events.filter(e=>(!r||String(e.round)===r)&&(!s||String(e.side)===s)&&(!u||String(e.unit)===u));
  $('log').replaceChildren(...shown.slice().reverse().map(e=>{
   const p=document.createElement('p');p.className=e.side===1?'cao':'liu';if(e.side!=null)p.style.color=sideText(e.side);
   const who=e.unit==null?'':(generals[e.unit]||army[e.unit]?.formerCommander||e.unit)+' · ';
   p.textContent='第 '+e.round+' 轮 · '+(names[e.side]||'')+' · '+(['action','regroup'].includes(e.type)?'':who)+actionTitle(e);
   if(e.type==='enemyPlan'&&observeAI){
    const b=document.createElement('button');b.textContent='查看';
    b.onclick=()=>{const previous=lastEnemyPlan;lastEnemyPlan=e;showEnemyPlan(false,true);lastEnemyPlan=previous};
    p.append(' ',b)
   }
   return p
  }))
 };
 filters.forEach(el=>el.addEventListener('change',globalThis.paintBattleLog));

 update()
})();
