'use strict';
(()=>{
 const key='strategy.ai02.'+(scenarioId||'default')+'.'+Number(campaign);
 const resume=$('resumeGame'),save=$('saveGame'),status=$('saveStatus');
 function snapshot(){
  return {version:2,scenarioId,campaign,player,round,side,held,secured,continuous,
   towns:[...towns],army,generals,caps,policies,transfers,historyLog,ai:AIPlan.state,settled:Grain.settle.last}
 }
 function update(){
  try{resume.hidden=!localStorage.getItem(key)}catch{resume.hidden=true}
 }
 $('menu').addEventListener('click',()=>{
  save.disabled=busy||finished||!!deployment||side!==player;
  status.textContent=''
 });
 save.onclick=()=>{
  try{localStorage.setItem(key,JSON.stringify(snapshot()));status.textContent='已保存 · 第 '+round+' 轮';update()}
  catch{status.textContent='本地存储空间不足或已禁用'}
 };
 resume.onclick=()=>{
  const data=JSON.parse(localStorage.getItem(key));
  if(data?.version!==2||data.scenarioId!==scenarioId||data.campaign!==campaign)return;
  ({player,round,side,held,secured,continuous,army,caps,policies,transfers,historyLog}=data);
  generals.splice(0,generals.length,...data.generals);
  towns=new Map(data.towns);AIPlan.state=data.ai;Grain.settle.last=data.settled;
  courtForms.clear();finished=busy=false;deployment=null;
  $('faction').selectedIndex=player;$('difficulty').selectedIndex=data.ai.difficulty;$('aggression').selectedIndex=data.ai.aggression;
  refresh();$('setup').close();focusCell=rulerPosition(player)??capital(player)??city;
  clearSelection();size(innerWidth<700?1.22:1.5);center(focusCell)
 };
 $('traceGame').onclick=()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot())],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='ai-v02-'+round+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000)
 };
 update()
})();
