'use strict';
// 史料按姓名叠加。游戏场景引用单独保存，不能视作历史任职记录。
(function(root){
 const fields=['birth','death','origin'];
 const unique=(items)=>[...new Map(items.map(item=>[JSON.stringify(item),item])).values()];
 function list(officers,options={}){
  const sources=options.sources??root.OfficerHistorySources??[];
  const references=options.gameReferences??gameReferences(options);
  const entries=Array.isArray(officers)?officers.map(o=>[o.name,o]):Object.entries(officers||{});
  return entries.filter(([name])=>typeof name==='string'&&name).map(([name,officer])=>{
   const record={id:officer?.id??name,name,faction:officer?.faction??null,birth:null,death:null,origin:null,source:null,fieldStatus:{},missingReason:null,career:[],gameReferences:[]};
   for(const source of sources){
    const data=source?.[name];
    if(!data)continue;
    for(const field of fields)if(data[field]!=null)record[field]=data[field];
    if(data.missingReason!=null)record.missingReason=data.missingReason;
    if(data.fieldStatus&&typeof data.fieldStatus==='object')Object.assign(record.fieldStatus,data.fieldStatus);
    if(data.source!=null)record.source=typeof data.source==='object'&&!Array.isArray(data.source)
     ?{...(record.source&&typeof record.source==='object'?record.source:{}),...data.source}:data.source;
    if(Array.isArray(data.career))record.career.push(...data.career.map(c=>({
     from:c.from??null,to:c.to??null,faction:c.faction??null,region:c.region??null,role:c.role??null,source:c.source??null,status:c.status??'pending',
     excerpt:c.excerpt??null,missingReason:c.missingReason??null,phase:c.phase??null
    })));
   }
   record.career=unique(record.career);
   record.gameReferences=unique(references[name]||[]);
   return record
  })
 }
 function gameReferences(options={}){
  const runtime=options.runtime??root.StudioScenarioRuntime;
  const ids=options.scenarioIds??(typeof scenarios!=='undefined'?Object.keys(scenarios):runtime?.ids??[]);
  const out=Object.create(null);
  if(!runtime)return out;
  for(const id of ids){
   const v=runtime.resolve(id,options.patches?.[id]);
   const s=v.scenario, names=[...(s.names||[]),...(s.locals||[])];
   const add=(name,role,side=null,region=null)=>{
    if(!name||name==='代理太守')return;
    (out[name]??=[]).push({scenarioId:id,title:s.title??null,year:s.year??null,role,
     faction:side==null?null:names[side]??null,region})
   };
   for(const [name,side,home] of v.roster||[])add(name,'部队主将',side,home);
   for(const [name,[side,home]] of Object.entries(v.stationed||{}))add(name,'驻城',side,home);
   for(const [name,home] of Object.entries(v.unaffiliated||{}))add(name,'在野',null,home);
   for(const [side,name] of (s.rulers||[]).entries())add(name,'君主',side);
   for(const [home,[side,name]] of Object.entries(v.districts||{}))add(name,'太守',side,home);
   for(const [i,home] of [...(s.bases||[]),s.target].entries()){
    if(!home||v.districts?.[home])continue;
    const [side,name]=runtime.districtAt(v,home);
    add(name,'太守',side,home)
   }
   for(const [i,group] of (s.free||[]).entries()){
    const home=[...(s.bases||[]),s.target][i];
    const [side]=runtime.districtAt(v,home);
    for(const name of String(group||'').split(/\s+/).filter(Boolean))add(name,'待命',side,home)
   }
  }
  for(const name of Object.keys(out))out[name]=unique(out[name]);
  return out
 }
 const api={list,gameReferences};
 root.OfficerHistory=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api
})(globalThis);
