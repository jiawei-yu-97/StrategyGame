'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const elements={};
const element=id=>elements[id]??={addEventListener(){},close(){}};
let saved=JSON.stringify({version:2,scenarioId:'fixture',campaign:true,player:0,round:3,side:0,held:0,secured:0,continuous:0,
 towns:[[1,{p:1,s:0,pop:100000,cash:5000,budget:[100,200,50],tax:50,draft:5}]],
 army:[{id:0,carriedCash:125}],generals:[],caps:[],transfers:[],historyLog:[],settled:[],
 ai:{version:'0.4',difficulty:1,aggression:1},battleLog:null});
const ctx={URLSearchParams,location:{search:''},$:element,
 localStorage:{getItem(){return saved},setItem(k,v){saved=v}},
 BattleLog:{configure(fn){this.snapshot=fn},export(){return null},restore(){}},
 Grain:{config:{grainTax:15,civilian:.8,civilInitialTurns:10},settle:{}},
 domesticRules:{taxNeutral:15,taxMax:40,draftDefault:5,legacyCashDivisor:50},
 AIPlan:{CONFIG:{version:'0.4'},state:{}},courtForms:{clear(){}},
 scenarioId:'fixture',campaign:true,invasion:false,isAsiaV03:false,
 achieved:[],legacy:false,player:0,round:1,side:0,held:0,secured:0,continuous:0,
 towns:new Map(),army:[],generals:[],caps:[],transfers:[],historyLog:[],
 busy:false,finished:false,deployment:null,lastEnemyPlan:null,campaignSide:0,focusCell:0,innerWidth:1000,
 refresh(){},rulerPosition(){return 1},capital(){return 1},clearSelection(){},size(){},center(){}};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(require.resolve('../campaign-save.js'),'utf8'),ctx);
(async()=>{
 await element('resumeGame').onclick();
 const c=ctx.towns.get(1);
 assert.equal(c.cash,100);assert.deepEqual(Array.from(c.budget),[2,4,1]);
 assert.equal(ctx.army[0].carriedCash,2.5);assert.equal(c.tax,40);assert.equal(c.draft,5);
 assert.equal(c.grainTax,15);assert.equal(c.civilGrain,800000);
 c.civilGrain=12345;c.grainTax=9;
 await element('saveGame').onclick();
 assert.equal(JSON.parse(saved).economyRevision,1);
 ctx.towns=new Map();ctx.army=[];
 await element('resumeGame').onclick();
 const restored=ctx.towns.get(1);
 assert.equal(restored.cash,100);assert.deepEqual(Array.from(restored.budget),[2,4,1]);
 assert.equal(ctx.army[0].carriedCash,2.5);assert.equal(restored.civilGrain,12345);assert.equal(restored.grainTax,9);
 console.log('legacy migration and repeated save/load passed');
})().catch(error=>{console.error(error);process.exitCode=1});
