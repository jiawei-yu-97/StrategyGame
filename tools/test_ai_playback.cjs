'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../battle.html'),'utf8');
const between=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i);return html.slice(i,j)};
const follow=between('async function follow(', '// 竖屏抽屉');
const execute=between('async function execute(', '// A2 朱印落款');
const enemy=between('async function enemy(', 'function cityCenter(');
(async()=>{
 const calls=[],timers=[],ctx=vm.createContext({console,Number,Math,Map,Promise,performance:{now:()=>0},cells:Array(100),cameraId:0,aiPlayback:1,side:1,player:0,finished:false,legacy:false,army:[],generals:[],window:{},
  $:id=>id==='hint'?{}:id==='sheet'?{open:false}:(()=>{throw Error('invalid camera path accessed UI')})(),
  tag:()=>'',describe:()=>'',withCrit:(u,a)=>a,animateAction:async()=>{},level:()=>0,act:()=>{},levelUps:async()=>{},check:()=>{},
  living:()=>Array.from({length:48},()=>({used:false})),AIPlan:{begin(){},next(){return null},state:{sides:[{},{}]}},clearSelection(){},captureEnemyPlan(){},advance(){},paint(){},setTimeout(fn,n){timers.push(n);fn()}});
 vm.runInContext(follow,ctx);await vm.runInContext('follow([undefined,null,-1,100])',ctx);
 ctx.follow=async (...args)=>calls.push(args);
 vm.runInContext(execute+'\n'+enemy,ctx);
 await vm.runInContext('execute({id:0,p:5,s:1},{kind:3})',ctx);assert.equal(calls.length,0,'rest should not move camera');
 await vm.runInContext('execute({id:0,p:5,s:1},{kind:2,to:6,label:"attack"})',ctx);assert.equal(calls.length,1,'attack should follow camera');
 ctx.army=[{}];await vm.runInContext('enemy()',ctx);assert.equal(ctx.aiPlayback,.25);assert.equal(timers[0],38);
 ctx.living=()=>Array.from({length:6},()=>({used:false}));timers.length=0;
 await vm.runInContext('enemy()',ctx);assert.equal(ctx.aiPlayback,1);assert.equal(timers[0],150);
 console.log('AI playback: invalid targets ignored, idle camera stationary, combat followed, army-size pacing verified');
})().catch(e=>{console.error(e);process.exitCode=1});
