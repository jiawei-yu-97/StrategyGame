'use strict';
// Headless paired AI comparison. Tactical time limits use a deterministic virtual clock.
const fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
function parse(argv){
 const out={a:'v0.2',b:'current',pairs:1,seed:1,scenario:'',difficulty:1,aggression:1,maxRounds:120,full:false};
 for(let i=0;i<argv.length;i++){
  const k=argv[i].replace(/^--/,'');if(k==='full'||k==='vary'){out[k]=true;continue}
  if(!['a','b','pairs','seed','scenario','difficulty','aggression','maxRounds','mapFile','snapshot','snapshotIndex'].includes(k)||!argv[i].startsWith('--')||i+1===argv.length)throw Error('Invalid argument: '+argv[i]);
  out[k]=argv[++i];
 }
 for(const k of ['pairs','seed','difficulty','aggression','maxRounds','snapshotIndex'])if(out[k]!==undefined){out[k]=Number(out[k]);if(!Number.isInteger(out[k]))throw Error(k+' must be an integer')}
 if(out.pairs<1||out.maxRounds<1||out.difficulty<0||out.difficulty>2||out.aggression<0||out.aggression>2||out.seed<0||out.snapshotIndex<0)throw Error('Invalid numeric argument');
 if(!['','qishan','shu','jiang','guanzhong','jieting','caozhen'].includes(out.scenario))throw Error('Invalid scenario');
 return out;
}
function bundle(version){
 const dir=version==='current'?'':/^v[0-9]+(?:[.][0-9]+)*$/.test(version)?'tools/ai-baselines/'+version+'/':null;
 if(dir===null)throw Error('Unknown AI version: '+version);
 // Each controller has its own lexical plan/economy/tactics, but shares game rules.
 const tactics=read(dir+'ai-tactics.js');
 return `(()=>{const scope={};\n${tactics.includes('})(globalThis);')?tactics.replace('})(globalThis);','})(scope);')+'\nconst AITactics=scope.AITactics;':tactics}\n${read(dir+'ai-economy.js')}\n${read(dir+'ai-plan.js')}\nreturn AIPlan})()`;
}
function run(opts,versions,seed,snapshot){
 let field=require('./battle_source.cjs')();
 if(opts.mapFile){
  const map=JSON.parse(fs.readFileSync(opts.mapFile,'utf8').replace(/^\uFEFF/,''));
  if(!Number.isInteger(map.n)||!Number.isInteger(map.m)||map.n<1||map.m<1||map.land?.length!==map.n*map.m||
     !Array.isArray(map.sites)||!Array.isArray(map.labels)||map.sites.some(site=>!site.tiles?.length||site.tiles.some(p=>!Number.isInteger(p)||p<0||p>=map.land.length)))throw Error('Invalid map dimensions or sites');
  if(snapshot)throw Error('Custom map requires a fresh game');
  field='const battleMap='+JSON.stringify(map)+';\n'+require('./scenario_source.cjs').source()+'\n'+read('battle-water.js')+'\n'+read('battle.js')
 }
 const source=read('officers.js')+'\n'+field+'\n'+['grain','domestic','siege','policy'].map(f=>read(f+'.js')).join('\n');
 const clock={now:()=>0};
 const math=Object.create(Math);let random=seed>>>0;math.random=()=>{random=(Math.imul(random,1664525)+1013904223)>>>0;return random/4294967296};
 const code=source+'\nlet player=0;\nconst controllers=['+versions.map(bundle).join(',')+'];\nreturn ('+game.toString()+')(opts,snapshot)';
 const start=process.hrtime.bigint();
 const answer=new Function('location','performance','Math','opts','snapshot',code)({search:'?scenario='+opts.scenario+(opts.full?'&full':'')},clock,math,opts,snapshot);
 answer.seconds=Number(process.hrtime.bigint()-start)/1e9;answer.seed=seed;answer.versions=versions;return answer;
}
function game(opts,snapshot){
 if(opts.vary&&(snapshot||opts.full))throw Error('--vary requires a fresh battle-mode game');
 // Both sides receive identical normal rule modifiers, independent of AI difficulty.
 initField(0,1);campaignSide=null;startRealm();Grain.init();refresh();
 if(opts.vary){
  for(const u of army){
   if(u.home!=null)continue;
   const original=u.p, occupied=new Set(army.filter(v=>v!==u&&v.hp).map(v=>v.p));
   const candidates=[original,...near[original].filter(p=>pass(p)&&!occupied.has(p))];
   const start=Math.floor(Math.random()*candidates.length);
   for(let i=0;i<candidates.length;i++){
    u.p=candidates[(start+i)%candidates.length];refresh();
    if(army.every(v=>!v.hp||v.home!=null||lines[v.s][v.p]))break;
    u.p=original;
   }
   refresh();
  }
 }
 begin(0);
 if(snapshot){
  if(snapshot.version!==2||snapshot.scenarioId!==scenarioId||snapshot.campaign!==campaign)throw Error('Snapshot scenario or mode mismatch');
  ({player,round,side,held,secured,continuous,army,caps,transfers,historyLog}=structuredClone(snapshot));
  generals.splice(0,generals.length,...snapshot.generals);towns=new Map(structuredClone(snapshot.towns));Grain.settle.last=structuredClone(snapshot.settled);refresh();
  if(snapshot.phase==="initial")begin(side);
 }
 const deployment=army.map(u=>u.p),startRound=round,initial=[0,1].map(s=>army.filter(u=>u.s===s).reduce((n,u)=>n+u.hp,0));
 for(const c of controllers){c.init(opts.difficulty,opts.aggression);c.state.logging=false}
 let winner=result(), actions=0,turns=0;
 const casualties=[0,0],control=[0,0],shortages=[0,0],nodes=[0,0];
 const changes=[0,0],reversals=[0,0],longestIdle=[0,0],idle=[0,0],assigned=[0,0],arrived=[0,0];
 const previous=[new Map(),new Map()],paths=[new Map(),new Map()];
 const manpower=()=>[0,1].map(s=>army.filter(u=>u.s===s).reduce((n,u)=>n+u.hp,0)+[...towns.values()].filter(c=>c.s===s).reduce((n,c)=>n+c.res,0));
 function measure(fn){
  const before=manpower();fn();
  manpower().forEach((n,s)=>casualties[s]+=Math.max(0,before[s]-n))
 }
 while(!winner&&turns<opts.maxRounds*2){
  const c=controllers[side];c.begin(side);
  const tasks=c.state.sides[side].missions||[];
  for(const m of tasks)for(const id of m.assignedUnitIds||[]){
   const key=String(m.targetSite),old=previous[side].get(id);
   if(old!==undefined&&old!==key)changes[side]++;
   previous[side].set(id,key);assigned[side]++;
   const u=army[id];if(u&&(u.home===m.targetSite||u.p===m.targetSite))arrived[side]++;
  }
  let turnActions=0;
  if(controls()||cityOwner()===1)control[cityOwner()]++;
  shortages[side]+=army.filter(u=>u.s===side&&u.hp&&u.hungry).length;
  for(let remaining=army.length*2;remaining>0;remaining--){
   const step=c.next(side);if(!step)break;
   const a=legalAction(step.u,step.a);if(!a)throw Error('AI returned illegal action');
   const from=step.u.p,old=paths[side].get(step.u.id);
   measure(()=>act(step.u,a));
   if(step.u.p!==from){if(old&&old.from===step.u.p&&old.to===from)reversals[side]++;paths[side].set(step.u.id,{from,to:step.u.p})}
   c.after(step.u,a);actions++;turnActions++;winner=result();if(winner)break;
  }
  nodes[side]+=c.state.sides[side].nodes;
  idle[side]=turnActions?0:idle[side]+1;longestIdle[side]=Math.max(longestIdle[side],idle[side]);
  if(winner)break;
  if(side){winner=result(true);if(winner)break;round++}
  measure(()=>begin(1-side));winner=result();turns++;
 }
 const remaining=[0,1].map(s=>army.filter(u=>u.s===s).reduce((n,u)=>n+u.hp,0));
 return {deployment,casualties,control,shortages,nodes,changes,reversals,longestIdle,assigned,arrived,arrivalRate:assigned.map((n,i)=>n?arrived[i]/n:null),winner:winner?.[0]??null,reason:winner?.slice(1)??null,round,startRound,turns,actions,initial,remaining,losses:initial.map((v,i)=>v-remaining[i])};
}
function main(){
 const opts=parse(process.argv.slice(2));let snapshot;
 if(opts.snapshot){let data=JSON.parse((()=>{const raw=fs.readFileSync(opts.snapshot);return (raw[0]===0x1f&&raw[1]===0x8b?require('zlib').gunzipSync(raw):raw).toString('utf8').replace(/^\uFEFF/,'')})());if(data.battleLog?.snapshots)data=data.battleLog;if(data.snapshots){const i=opts.snapshotIndex??data.snapshots.length-1;if(!data.snapshots[i])throw Error('Snapshot index out of range');data=data.snapshots[i]}snapshot=data;opts.scenario=data.scenarioId||'';opts.full=data.campaign}
 const games=[];
 for(let i=0;i<opts.pairs;i++)for(const versions of [[opts.a,opts.b],[opts.b,opts.a]])games.push(run(opts,versions,(opts.seed+i)>>>0,snapshot));
 const summary={};for(const name of new Set([opts.a,opts.b]))summary[name]={wins:0,losses:0,draws:0,games:0,winRate:0,troopLoss:0};
 for(const g of games)for(let side=0;side<2;side++){const s=summary[g.versions[side]];s.games++;s.troopLoss+=g.casualties[side];if(g.winner===null)s.draws++;else if(g.winner===side)s.wins++;else s.losses++}
 for(const s of Object.values(summary))s.winRate=s.wins/s.games;
 console.log(JSON.stringify({versions:{rules:'grain-4.1',scenario:'7',map:opts.mapFile?path.basename(opts.mapFile):'qinchuan-10km-v2',current:'0.4',baseline:opts.a==='v0.3'?'578e1ad':opts.a==='v0.2'?'02fbfa5':opts.a},options:opts,summary,games},null,2));
}
if(require.main===module)try{main()}catch(e){console.error(e.stack);process.exitCode=1}
module.exports={parse,run};
