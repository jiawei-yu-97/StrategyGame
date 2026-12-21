const assert=require('node:assert/strict'),fs=require('node:fs');
const load=require('./battle_source.cjs');
const officers=fs.readFileSync(require.resolve('../officers.js'),'utf8');
const libs=['domestic','policy','siege','grain','ai-tactics','ai-economy','ai-plan'].map(f=>fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
const shift=`
 const oldW=battleMap.n,oldH=battleMap.m,dx=2,dy=2,newW=oldW+dx,newH=oldH+dy;
 const move=i=>(Math.floor(i/oldW)+dy)*newW+i%oldW+dx;
 const terrain=Array(newW*newH).fill('山地');
 battleMap.land.forEach((v,i)=>terrain[move(i)]=v);
 battleMap.land=terrain;battleMap.n=newW;battleMap.m=newH;
 for(const site of battleMap.sites){site.x+=dx;site.y+=dy;site.tiles=site.tiles.map(move)}
 for(const label of battleMap.labels)label.i=move(label.i);
`;
const changed=`
 for(let i=0;i<battleMap.land.length;i++)if(battleMap.land[i]==='平原' && i%11===0)battleMap.land[i]='林地';
`;
function run(prep,rename=false){
 return new Function('assert','location','globalThis','rename',officers+'\n'+load(prep)+'\n'+libs+'\nreturn ('+check.toString()+')(rename)')(assert,{search:'?scenario=qishan'}, {},rename)
}
function check(rename){
 AIPlan.init(0,1);init(0,0);
 if(rename)for(let i=0;i<generals.length;i++)generals[i]='将'+i;
 const strategies=[];
 for(const s of [0,1]){
  begin(s);const state=AIPlan.begin(s);
  const plan=state.trace.findLast(e=>e.event==='plan');assert(plan);
  const goals=plan.candidates.map(x=>x.p);strategies.push(plan.candidates.map(x=>[x.p,x.value,x.why]));
  assert(goals.includes(city),'strategy must consider the scenario objective');
  assert(goals.includes(sources[1-s]),'strategy must consider the opposing base');
  assert(goals.every(p=>towns.has(p)));
  const step=AIPlan.next(s);assert(step,'AI must select an action');assert.equal(step.u.s,s);assert(legalAction(step.u,step.a),'AI action must be legal');
 }
 return {city,base:sources[1],width:W,strategies}
}
const original=run(''),translated=run(shift),altered=run(changed),renamed=run(changed,true);
const remap=i=>(Math.floor(i/original.width)+2)*translated.width+i%original.width+2;
assert.equal(translated.city,remap(original.city));assert.equal(translated.base,remap(original.base));
assert.equal(altered.city,original.city);assert.equal(renamed.city,original.city);assert.deepEqual(renamed.strategies,altered.strategies);
console.log('AI generalization checks passed');

const {validate}=require('./ai_suite.cjs');
const summarize=require('./record_ai.cjs');
const first={scenario:'qishan',full:false,split:'train',mapFamily:'qin'};
assert.throws(()=>validate([first,{...first,full:true,scenario:'shu',split:'holdout'}]),/both splits/);
const games=[['v0.2','current'],['current','v0.2']].map((versions,i)=>({case:first,seed:42,deployment:[1,2],versions,winner:i?null:1}));
const report={options:{a:'v0.2',b:'current'},games};
const row=summarize(report,'training','2026-12-20','v0.3','v0.2').rows[0];
assert.deepEqual([row.wins,row.losses,row.unresolved],[1,0,1]);
games[1].seed++;
assert.throws(()=>summarize(report,'training','2026-12-20','v0.3','v0.2'));
