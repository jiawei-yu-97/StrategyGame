'use strict';
// Store only aggregated, paired results. Never embed local manifests, paths or raw logs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
// 历史为 .js（设计工作台以 <script> 加载，file:// 下不能 fetch JSON）。
const history=path.resolve(__dirname,'../docs/ai/benchmark-history.js');
const readHistory=()=>new Function(fs.readFileSync(history,'utf8').replace(/^\uFEFF/,'')+'\nreturn aiHistory;')();
const writeHistory=data=>fs.writeFileSync(history,'// 版本评测历史（tools/record_ai.cjs 维护）。设计工作台直接加载此文件，避免 file:// 下 fetch 失败。\nconst aiHistory='+JSON.stringify(data,null,2)+';\n');
function summarize(report,kind,date,version,baseline){
 assert(['baseline','training'].includes(kind));
 assert(/^\d{4}-\d\d-\d\d$/.test(date));
 for(const tag of [version,baseline])assert(/^v[\w.-]+$/.test(tag));
 assert.notEqual(version,baseline);
 const {options:o,games}=report;
 assert(o.b==='current'&&o.a===baseline&&games.length>0&&games.length%2===0);
 const groups=new Map();
 for(let i=0;i<games.length;i+=2){
  const a=games[i],b=games[i+1];
  assert.deepEqual(a.case,b.case);assert.equal(a.seed,b.seed);assert.deepEqual(a.deployment,b.deployment);
  assert.deepEqual(a.versions,[baseline,'current']);assert.deepEqual(b.versions,['current',baseline]);
  const {scenario,full,split,mapFamily}=a.case;
  assert(['train','holdout'].includes(split)&&/^[\p{L}\d._-]+$/u.test(mapFamily));
  const key=JSON.stringify([scenario,full,split,mapFamily]);
  if(!groups.has(key))groups.set(key,{scenario:scenario||'hanzhong',full,split,mapFamily,wins:0,losses:0,unresolved:0});
  const g=groups.get(key);
  for(const game of [a,b]){
   assert([0,1,null].includes(game.winner));
   if(game.winner===null)g.unresolved++;
   else if(game.versions[game.winner]==='current')g.wins++;else g.losses++
  }
 }
 const rows=[...groups.values()];
 if(kind==='training'){
  const trained=new Set(rows.filter(g=>g.split==='train').map(g=>g.mapFamily));
  assert(!rows.some(g=>g.split==='holdout'&&trained.has(g.mapFamily)));
 }
 const behavior=games.every(g=>g.changes&&g.reversals&&g.longestIdle&&g.shortages&&g.assigned&&g.arrived)?
   [version,baseline].map((tag,j)=>{
    const values=k=>games.map(g=>g[k][g.versions.indexOf(j?baseline:'current')]);
    const sum=k=>values(k).reduce((a,b)=>a+b,0);
    return {tag,changes:sum('changes'),reversals:sum('reversals'),idle:Math.max(...values('longestIdle')),
     shortages:sum('shortages'),assigned:sum('assigned'),arrived:sum('arrived')}
   }):undefined;
 return {date,kind,version,baseline,behavior,rules:report.rules,scenarioVersion:report.scenarioVersion,
  difficulty:o.difficulty,aggression:o.aggression,seed:o.seed,vary:o.vary,maxRounds:o.maxRounds,rows}
}
if(require.main===module){
 const [file,kind,date,version,baseline]=process.argv.slice(2);
 const record=summarize(JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')),kind,date,version,baseline);
 const data=readHistory();
 assert(!data.some(r=>r.version===version&&r.baseline===baseline&&r.kind===kind&&r.date===date&&r.rules===record.rules&&r.difficulty===record.difficulty&&r.seed===record.seed&&r.maxRounds===record.maxRounds&&r.aggression===record.aggression),'Duplicate evaluation');
 data.unshift(record);writeHistory(data);
}
module.exports=summarize;
