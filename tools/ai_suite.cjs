'use strict';
const fs=require('node:fs'),path=require('node:path');
const {run}=require('./ai_compare.cjs');
const root=path.resolve(__dirname,'..');
const map=(fs.readFileSync(path.join(root,'battle.html'),'utf8').match(/<script id="scenario-map" src="([^"?]+)/)||[])[1];
if(!map)throw Error('Cannot determine active map');
const catalog=new Function('globalThis',fs.readFileSync(path.join(root,'officers.js'),'utf8')+'\n'+require('./scenario_source.cjs').source()+'\nreturn globalThis.StudioScenarioRuntime.catalog()')({});
// Keep the historical Qin-Chuan evaluation set; the East Han runtime needs a different map.
const supported=new Set(['guanzhong','shu','qishan','caozhen','jiang']);
const liveContext={};require('node:vm').runInNewContext(fs.readFileSync(path.join(root,'scenarios/live.js'),'utf8'),liveContext);
const skipped=liveContext.liveScenarios.filter(id=>!supported.has(id));
if(skipped.length)console.warn('AI suite: unsupported scenarios skipped: '+skipped.join(', '));
console.warn('AI suite: using the legacy Hanzhong case.');
const builtin=[...catalog.filter(({id})=>supported.has(id)).map(({id,mode})=>({scenario:id,full:mode==='full',mapFamily:'qinchuan',split:'train'})),{scenario:'',full:true,mapFamily:'qinchuan',split:'train'}];
function args(argv){
 const out={a:'v0.2',b:'current',pairs:1,seed:1,difficulty:0,aggression:1,maxRounds:1,split:'all',vary:false};
 for(let i=0;i<argv.length;i++){
  if(argv[i]==='--vary'){out.vary=true;continue}
  const k=argv[i].startsWith('--')?argv[i].slice(2):'';
  if(!['a','b','pairs','seed','difficulty','aggression','maxRounds','split','manifest'].includes(k)||i+1>=argv.length)throw Error('Invalid argument: '+argv[i]);
  out[k]=argv[++i];
 }
 for(const k of ['pairs','seed','difficulty','aggression','maxRounds']){out[k]=Number(out[k]);if(!Number.isSafeInteger(out[k]))throw Error('Invalid '+k)}
 if(out.pairs<1||out.seed<0||out.maxRounds<1||out.difficulty<0||out.difficulty>2||out.aggression<0||out.aggression>2||!['all','train','holdout'].includes(out.split))throw Error('Invalid options');
 if(out.a===out.b)throw Error('Choose two distinct version names');
 return out;
}
function validate(cases){
 if(!Array.isArray(cases)||!cases.length)throw Error('Manifest must be a nonempty JSON array');
 const splits=new Map(),unique=new Set(),mapFamilies=new Map();
 for(const c of cases){
  if(!c||!builtin.some(row=>row.scenario===c.scenario)||typeof c.full!=='boolean'||typeof c.mapFamily!=='string'||!c.mapFamily.trim()||!['train','holdout'].includes(c.split)||(c.mapFile!==undefined&&(typeof c.mapFile!=='string'||!c.mapFile.trim())))throw Error('Invalid manifest case');
  const mapId=c.mapFile?path.resolve(c.mapFile):map;
  if(mapFamilies.has(mapId)&&mapFamilies.get(mapId)!==c.mapFamily)throw Error('Same map assigned to different families: '+mapId);
  mapFamilies.set(mapId,c.mapFamily);
  const family=c.mapFamily,key=JSON.stringify([c.scenario,c.full,c.mapFamily,c.mapFile||map]);
  if(splits.has(family)&&splits.get(family)!==c.split)throw Error('Map family appears in both splits: '+family);
  if(unique.has(key))throw Error('Duplicate case: '+key);
  splits.set(family,c.split);unique.add(key);
 }
 return cases;
}
const empty=()=>({games:0,wins:0,losses:0,unresolved:0,casualties:0,rounds:0,seconds:0});
function finalize(s){return {...s,winRate:s.wins/s.games,lossRate:s.losses/s.games,unresolvedRate:s.unresolved/s.games,meanCasualties:s.casualties/s.games,meanRounds:s.rounds/s.games,meanSeconds:s.seconds/s.games}}
function main(){
 const opts=args(process.argv.slice(2));
 const manifestPath=opts.manifest&&path.resolve(opts.manifest);
 const input=manifestPath?JSON.parse(fs.readFileSync(manifestPath,'utf8')):builtin;
 if(Array.isArray(input)&&manifestPath)for(const c of input)if(typeof c?.mapFile==='string')c.mapFile=path.resolve(path.dirname(manifestPath),c.mapFile);
 const cases=validate(input).filter(c=>opts.split==='all'||c.split===opts.split);
 if(!cases.length)throw Error('Selected split has no cases');
 const groups=new Map(),games=[];
 for(const c of cases){
  const key=JSON.stringify([c.scenario,c.mapFamily,c.split]);
  if(!groups.has(key))groups.set(key,{scenario:c.scenario,mapFamily:c.mapFamily,split:c.split,cases:[],versions:{[opts.a]:empty(),[opts.b]:empty()}});
  const group=groups.get(key);group.cases.push(c.full?'full':'battle');
  for(let i=0;i<opts.pairs;i++)for(const versions of [[opts.a,opts.b],[opts.b,opts.a]]){
   const seed=(opts.seed+i)>>>0,config={...opts,scenario:c.scenario,full:c.full,mapFile:c.mapFile,vary:opts.vary&&!c.full};
   let game;
   try{game=run(config,versions,seed)}
   catch(error){throw Error(JSON.stringify({scenario:c.scenario,full:c.full,versions,seed})+' '+error.stack)}
   games.push({case:c,...game});
   for(let side=0;side<2;side++){
    const s=group.versions[versions[side]];s.games++;s.casualties+=game.casualties[side];s.rounds+=game.turns/2;s.seconds+=game.seconds;
    if(game.winner===null)s.unresolved++;else if(game.winner===side)s.wins++;else s.losses++;
   }
  }
 }
 const grouped=[...groups.values()].map(g=>({...g,versions:Object.fromEntries(Object.entries(g.versions).map(([k,v])=>[k,finalize(v)]))}));
 const macro=Object.fromEntries(['train','holdout'].map(split=>[split,grouped.filter(g=>g.split===split)]).filter(([,gs])=>gs.length).map(([split,gs])=>[split,Object.fromEntries([opts.a,opts.b].map(v=>[v,Object.fromEntries(['winRate','lossRate','unresolvedRate','meanCasualties','meanRounds','meanSeconds'].map(metric=>[metric,gs.reduce((n,g)=>n+g.versions[v][metric],0)/gs.length]))]))]));
 console.log(JSON.stringify({activeMap:map,rules:'grain-4.1',scenarioVersion:'7',aiVersion:'0.4',options:opts,groups:grouped,macro,games},null,2));
}
module.exports={validate};
if(require.main===module)try{main()}catch(e){console.error(e.message);process.exitCode=1}
