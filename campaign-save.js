'use strict';
(()=>{
 if(globalThis.AsiaTrial){
  $('saveGame').hidden=true;$('resumeGame').hidden=true;
  BattleLog.configure(()=>({scenarioId,campaign,player,round,side,held,secured,continuous,
   towns:[...towns],army,generals,caps,transfers,historyLog,ai:AIPlan.state,settled:Grain.settle.last}));
  return
 }
 const params=new URLSearchParams(location.search);
 const artSlot=scenarioId==='hanzhong-donghan'&&params.get('art')==='han-v2'?'.art-v2':'';
 const key=(params.has('studio')?'studio.trial.':'')+(invasion?'strategy.shu.fort.':'strategy.ai03.')+(scenarioId||'default')+'.'+Number(campaign)+artSlot;
 const resume=$('resumeGame'),save=$('saveGame'),status=$('saveStatus');
 function snapshot(){
  return {version:2,economyRevision:1,achieved,legacy,scenarioId,campaign,mapVersion:globalThis.scenarioMapVersion||undefined,mapRevision:isAsiaV03?activeMap.strategicGeography?.revision:undefined,player,round,side,held,secured,continuous,
   towns:[...towns],army,generals,caps,transfers,historyLog,ai:AIPlan.state,settled:Grain.settle.last}
 }
 BattleLog.configure(snapshot);
 function update(){
  try{resume.hidden=!localStorage.getItem(key);if(autoButton)autoButton.hidden=!localStorage.getItem(key+'.auto')}catch{resume.hidden=true;if(autoButton)autoButton.hidden=true}
 }
 $('menu').addEventListener('click',()=>{
  save.disabled=busy||finished||!!deployment||side!==player;
  status.textContent='';globalThis.paintBattleLog()
 });
 // Keep large, uncompressed event streams out of the synchronous Web Storage quota.
 function archive(value,archiveKey=key){
  return new Promise((resolve,reject)=>{
   let settled=false,db,tx;
   const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timeout);if(db)db.close();error?reject(error):resolve(result)};
   const timeout=setTimeout(()=>{try{tx?.abort()}catch{}finish(new Error('IndexedDB timeout'))},5000);
   try{
    const request=indexedDB.open('strategy-campaigns',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('saves');
    request.onblocked=()=>finish(new Error('IndexedDB blocked'));
    request.onerror=()=>finish(request.error||new Error('IndexedDB open failed'));
    request.onsuccess=()=>{
     db=request.result;if(settled){db.close();return}
     try{
      tx=db.transaction('saves',value?'readwrite':'readonly');
      const store=tx.objectStore('saves'),op=value?store.put(value,archiveKey):store.get(archiveKey);
      tx.oncomplete=()=>finish(null,op.result);
      tx.onabort=()=>finish(tx.error||new Error('IndexedDB transaction aborted'));
      tx.onerror=()=>finish(tx.error||new Error('IndexedDB transaction failed'))
     }catch(error){finish(error)}
    }
   }catch(error){finish(error)}
  })
 }
 function deleteArchive(archiveKey){
  if(!archiveKey)return;
  try{
   const request=indexedDB.open('strategy-campaigns',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('saves');
   request.onsuccess=()=>{const db=request.result,tx=db.transaction('saves','readwrite');tx.objectStore('saves').delete(archiveKey);tx.oncomplete=tx.onabort=()=>db.close()}
  }catch{}
 }
 function archivedAutoKey(){try{const raw=localStorage.getItem(key+'.auto');return raw?.startsWith('{\"indexed\":')?JSON.parse(raw).indexed:null}catch{return null}}
 save.onclick=async()=>{
  const data={...snapshot(),battleLog:BattleLog.export()};
  try{
   const encoded=JSON.stringify(data);
   try{localStorage.setItem(key,encoded)}
   catch{await archive(data);localStorage.setItem(key,'indexed')}
   status.textContent='已保存 · 第 '+data.round+' 轮';update()
  }catch{status.textContent='存储空间不足或已禁用'}
 };
 async function restore(data,automatic=false,rollback=false){
  if(data?.version!==2||data.scenarioId!==scenarioId||data.campaign!==campaign)return;
  if((data.mapVersion||null)!==(globalThis.scenarioMapVersion||null)){resume.textContent='地图版本已变化，无法读取此存档';return}
  if(isAsiaV03&&data.mapRevision!==activeMap.strategicGeography?.revision){resume.textContent='地图版本已变化，无法读取此存档';return}
  ({player,round,side,held,secured,continuous,army,caps,transfers,historyLog}=data);
  generals.splice(0,generals.length,...data.generals);
  lastEnemyPlan=null;
  if(!rollback&&data.ai.version!==AIPlan.CONFIG.version){
   AIPlan.init(data.ai.difficulty,data.ai.aggression);data.ai=AIPlan.state;
   for(const u of army)u.carriedGrain??=0
  }
  campaignSide=player;achieved=data.achieved||[];towns=new Map(data.towns);AIPlan.state=data.ai;Grain.settle.last=data.settled;
  // Saves before per-city policy carry one tax and draft per side (policies[s]); copy them to each city once.
  if(!rollback)for(const c of towns.values()){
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
  if(!rollback&&!data.economyRevision)for(const u of army)if(u.carriedCash!=null)u.carriedCash=Math.round(u.carriedCash/domesticRules.legacyCashDivisor*1000)/1000;
  BattleLog.restore(data.battleLog);courtForms.clear();finished=busy=false;deployment=null;
  $('faction').selectedIndex=player;$('difficulty').selectedIndex=data.ai.difficulty;$('aggression').selectedIndex=data.ai.aggression;
  refresh();$('setup').close();focusCell=rulerPosition(player)??capital(player)??city;
  clearSelection();
  if(automatic&&data.camera){
   const c=data.camera;size(c.zoom,false);
   const el=$('scroll'),map=$('map');el.scrollLeft=c.x*map.clientWidth-el.clientWidth/2;el.scrollTop=c.y*map.clientHeight-el.clientHeight/2
  }else {size(innerWidth<700?1.22:1.5);center(focusCell)}
  autosave.active=true;markSession();if(!automatic&&typeof window!=='undefined')autosave.checkpoint()
 }
 resume.onclick=async()=>{
  generation++;
  let data;
  try{const saved=localStorage.getItem(key);data=saved==='indexed'?await archive():JSON.parse(saved)}
  catch{resume.textContent='无法读取存档';return}
  await restore(data)
 };


 // A separate automatic checkpoint never replaces the player's manual save.
 const autoKey=key+'.auto',sessionKey=autoKey+'.session';
 const autoButton=typeof document==='undefined'?null:document.createElement('button');
 if(autoButton){autoButton.textContent='继续上次战局';autoButton.hidden=true;resume.insertAdjacentElement('afterend',autoButton);autoButton.onclick=()=>loadAutomatic()}
 let timer=null,generation=0;
 function markSession(){try{sessionStorage.setItem(sessionKey,'1')}catch{}}
 function clearAuto(){
  generation++;clearTimeout(timer);timer=null;
  const previous=archivedAutoKey();
  try{localStorage.removeItem(autoKey);deleteArchive(previous)}catch{}
  try{sessionStorage.removeItem(sessionKey)}catch{}
  update()
 }
 function camera(){const el=$('scroll'),map=$('map');return {zoom,x:(el.scrollLeft+el.clientWidth/2)/map.clientWidth,y:(el.scrollTop+el.clientHeight/2)/map.clientHeight}}
 const autosave=globalThis.CampaignAutosave={
  active:false,
  newGame(){this.active=true;clearAuto();markSession()},
  finish(){this.active=false;clearAuto()},
  changed(){
   if(!this.active||busy||finished||deployment||side!==player||$('setup').open||$('popup').open)return;
   clearTimeout(timer);timer=setTimeout(()=>this.checkpoint(),800)
  },
  checkpoint(returnSnapshot=false){
   clearTimeout(timer);timer=null;
   if(!this.active||busy||finished||deployment||side!==player||$('setup').open||$('popup').open)return;
   const seq=++generation;
   try{
    const data={...structuredClone(snapshot()),battleLog:BattleLog.export(),camera:camera()};
    const encoded=JSON.stringify(data),previous=archivedAutoKey();
    try{localStorage.setItem(autoKey,encoded);deleteArchive(previous);markSession();update()}
    catch{
     const archiveKey=autoKey+'.'+Date.now()+'.'+seq;
     archive(data,archiveKey).then(()=>{
      if(seq!==generation||!this.active){deleteArchive(archiveKey);return}
      try{localStorage.setItem(autoKey,JSON.stringify({indexed:archiveKey}));deleteArchive(previous);markSession();update()}
      catch(error){deleteArchive(archiveKey);throw error}
     }).catch(()=>{if(seq===generation)status.textContent='自动存档失败：存储空间不足或已禁用'})
    }
    return returnSnapshot?data:undefined
   }catch{status.textContent='自动存档失败：存储空间不足或已禁用'}
  },
  rollback(data){generation++;return restore(data,true,true)}

 };
 if(typeof viewport!=='undefined')viewport.addEventListener('scroll',()=>autosave.changed(),{passive:true});
 if(typeof window!=='undefined')window.addEventListener('pagehide',()=>autosave.checkpoint());
 if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')autosave.checkpoint()});
 // sessionStorage identifies this tab; arriving from the scenario menu starts normally.
 const nav=globalThis.performance?.getEntriesByType('navigation')[0];
 const fromBattle=(()=>{try{return new URL(document.referrer).pathname===location.pathname}catch{return false}})();
 let resumeTab=false;
 try{resumeTab=sessionStorage.getItem(sessionKey)==='1'&&(nav?.type==='reload'||nav?.type==='back_forward'||!document.referrer||fromBattle)}catch{}
 async function loadAutomatic(){
  const seq=generation;
  try{
   const raw=localStorage.getItem(autoKey),stored=JSON.parse(raw);
   const data=stored?.indexed?await archive(undefined,stored.indexed):stored;
   if(data&&seq===generation&&!autosave.active)await restore(data,true)
  }catch{if(autoButton)autoButton.textContent='自动存档无法读取';status.textContent='自动存档无法读取，可重新开始或读取手动存档'}
 }
 if(resumeTab)loadAutomatic();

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
