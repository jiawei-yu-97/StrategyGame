'use strict';
// Compare cached planning against uncached planning on the actual Han map.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const prep=['asia-grid.js','asia-strategic.js','asia-map-crop.js','maps/asia-hanzhong.js'].map(read).join('\n')+'\n;globalThis.HanzhongMap=globalThis.AsiaV03Map;\n'+['officer-history.js','officer-history-sources.js','hanzhong-roster.js','hanzhong-v2.js'].map(read).join('\n');
const core=['officers','grain','battle','domestic','policy','siege','ai-tactics','ai-economy'].map(f=>f==='battle'?require('./battle_source.cjs')(prep):read(f+'.js')).join('\n');
const plan=read('ai-plan.js'),needle='if(!routes.has(key))routes.set(key,marchDistances(u,p));';
assert(plan.includes(needle),'route cache implementation changed');
function run(cached){
 const source=cached?plan:plan.replace(needle,'routes.set(key,marchDistances(u,p));');
 return new Function('location',core+'\n'+source+`\nlet player=0; initField(0,1); campaignSide=null; startRealm(); Grain.init(); refresh(); begin(0); AIPlan.init(1,1); AIPlan.state.logging=false;
 let calls=0;const original=marchDistances;marchDistances=(...args)=>{calls++;return original(...args)};
 const results=[];for(const s of [0,1]){const before=calls;AIPlan.begin(s);const state=AIPlan.state.sides[s];results.push({calls:calls-before,missions:state.missions,objective:state.objective,callups:state.callups})}return results` )({search:'?scenario=hanzhong&full'});
}
const cached=run(true),uncached=run(false);
for(let s=0;s<2;s++){
 assert.deepEqual({...cached[s],calls:0},{...uncached[s],calls:0},'planning results changed for side '+s);
 assert(cached[s].calls<uncached[s].calls,'expected fewer route calculations for side '+s);
 console.log('side',s,'route calculations',uncached[s].calls,'→',cached[s].calls);
}
