'use strict';
// 根据已核、带时间边界的履历生成候选；手工指定始终优先。
(function(root){
 const sideOf=f=>{
  if(typeof f!=='string')return null;
  const shu=/刘备|蜀汉/.test(f),wei=/曹操|曹魏|^魏$/.test(f);
  return shu&&!wei?0:wei&&!shu?1:null
 };
 const date=x=>Number.isInteger(x);
 function details(year,options={}){
  if(!Number.isInteger(year))throw new TypeError('年份必须为整数');
  const profiles=options.profiles??root.OfficerHistory?.list(typeof officers==='undefined'?{}:officers);
  if(!profiles)throw Error('请先加载武将履历');
  const lists=[[],[]],explicit=[[],[]],inferred=[[],[]],confirmed=[[],[]],seen=new Set();
  for(let side=0;side<2;side++)for(const name of options.assigned?.[side]||[]){
   if(typeof name!=='string'||!name||seen.has(name))throw Error('指定武将无效或重复：'+name);
   seen.add(name);lists[side].push(name);explicit[side].push(name)
  }
  for(const p of profiles){
   if(!p.name||seen.has(p.name))continue;
   if(p.fieldStatus?.birth==='verified'&&date(p.birth)&&year<p.birth||p.fieldStatus?.death==='verified'&&date(p.death)&&year>p.death)continue;
   const records=(p.career||[]).filter(c=>c.status==='verified');
   const active=records.filter(c=>date(c.from)&&date(c.to)&&c.from<=year&&year<=c.to);
   const activeSides=new Set(active.map(c=>sideOf(c.faction)));
   let side=null,isInferred=false;
   if(activeSides.size===1&&!activeSides.has(null))side=[...activeSides][0];
   else if(active.length===0){
    const factions=new Set(records.map(c=>sideOf(c.faction)));
    const spans=records.filter(c=>date(c.from)&&date(c.to));
    if(factions.size===1&&!factions.has(null)&&spans.some(c=>c.to<year)&&spans.some(c=>c.from>year)){
     side=[...factions][0];isInferred=true
    }
   }
   if(side!==null){seen.add(p.name);lists[side].push(p.name);(isInferred?inferred:confirmed)[side].push(p.name)}
  }
  return {lists,explicit,confirmed,inferred}
 }
 const api={assign:(year,options)=>details(year,options).lists,details};
 root.HanzhongRoster=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api
})(globalThis);
